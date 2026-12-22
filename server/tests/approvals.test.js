import crypto from "node:crypto";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";

function createApprovalMockDb() {
  const users = new Map();
  const workspaces = new Map();
  const memberships = new Map();
  const posts = new Map();
  const versions = new Map();
  const approvals = new Map();
  const executions = new Map();

  const db = {
    user: {
      async findUnique({ where, select }) {
        const user = where.id
          ? users.get(where.id)
          : [...users.values()].find((u) => u.email === where.email);
        if (!user) return null;
        if (!select) return { ...user };
        const out = {};
        for (const [k, v] of Object.entries(select)) {
          if (k === "memberships") {
            out.memberships = [...memberships.values()]
              .filter((m) => m.userId === user.id)
              .map((m) => ({ ...m, workspace: workspaces.get(m.workspaceId) }));
          } else if (v) out[k] = user[k];
        }
        return out;
      },
      async create({ data }) {
        const now = new Date();
        const user = { id: crypto.randomUUID(), avatarUrl: null, ...data, createdAt: now, updatedAt: now };
        users.set(user.id, user);
        return { ...user };
      },
    },
    workspace: {
      async create({ data }) {
        const now = new Date();
        const ws = { id: crypto.randomUUID(), name: data.name, slug: data.slug, createdAt: now, updatedAt: now };
        workspaces.set(ws.id, ws);
        memberships.set(`${ws.id}:${data.members.create.userId}`, {
          id: crypto.randomUUID(),
          workspaceId: ws.id,
          userId: data.members.create.userId,
          role: data.members.create.role,
          createdAt: now,
        });
        return { ...ws };
      },
    },
    workspaceMember: {
      async findMany({ where }) {
        return [...memberships.values()]
          .filter((m) => m.userId === where.userId)
          .map((m) => ({ ...m, workspace: workspaces.get(m.workspaceId) }));
      },
      async findUnique({ where }) {
        const { workspaceId, userId } = where.workspaceId_userId;
        const m = memberships.get(`${workspaceId}:${userId}`);
        return m ? { ...m, workspace: workspaces.get(workspaceId) } : null;
      },
    },
    agentExecution: {
      async findFirst({ where }) {
        return (
          [...executions.values()].find(
            (e) => e.postId === where.postId && e.status === where.status
          ) ?? null
        );
      },
      async update({ where, data }) {
        const exec = executions.get(where.id);
        if (data.status) exec.status = data.status;
        if (data.currentNode) exec.currentNode = data.currentNode;
        if (data.completedAt) exec.completedAt = data.completedAt;
        if (data.revisionCount?.increment) exec.revisionCount += data.revisionCount.increment;
        return { ...exec };
      },
    },
    contentPost: {
      async findUnique({ where }) {
        const p = posts.get(where.id);
        if (!p) return null;
        return {
          ...p,
          versions: (versions.get(p.id) || []).slice().reverse(),
          approvalHistory: (approvals.get(p.id) || []).slice().reverse(),
        };
      },
      async create({ data }) {
        const now = new Date();
        const { versions: vCreate, approvalHistory: aCreate, ...rest } = data;
        const post = { id: crypto.randomUUID(), ...rest, createdAt: now, updatedAt: now };
        posts.set(post.id, post);
        versions.set(post.id, [{ id: crypto.randomUUID(), postId: post.id, ...vCreate.create, createdAt: now }]);
        approvals.set(post.id, aCreate?.create ? [{ id: crypto.randomUUID(), postId: post.id, ...aCreate.create, createdAt: now }] : []);
        return {
          ...post,
          versions: versions.get(post.id).slice().reverse(),
          approvalHistory: approvals.get(post.id).slice().reverse(),
        };
      },
      async update({ where, data }) {
        const now = new Date();
        const post = posts.get(where.id);
        const { versions: vCreate, approvalHistory: aCreate, ...rest } = data;
        Object.assign(post, rest, { updatedAt: now });
        if (vCreate?.create) {
          versions.get(post.id).push({ id: crypto.randomUUID(), postId: post.id, ...vCreate.create, createdAt: now });
        }
        if (aCreate?.create) {
          approvals.get(post.id).push({ id: crypto.randomUUID(), postId: post.id, ...aCreate.create, createdAt: now });
        }
        return {
          ...post,
          versions: versions.get(post.id).slice().reverse(),
          approvalHistory: approvals.get(post.id).slice().reverse(),
        };
      },
    },
    async $transaction(fn) {
      return fn(db);
    },
    _seedExecution(postId, threadId) {
      const exec = {
        id: crypto.randomUUID(),
        postId,
        threadId,
        status: "WAITING_APPROVAL",
        revisionCount: 0,
        startedAt: new Date(),
      };
      executions.set(exec.id, exec);
      return exec;
    },
    _getExecution(id) {
      return executions.get(id);
    },
    _setStatus(postId, status) {
      posts.get(postId).status = status;
    },
  };

  return db;
}

describe("Human-in-the-loop Approval API", () => {
  it("regenerates via LangGraph resume, rejects with feedback, and approves to complete workflow", async () => {
    const db = createApprovalMockDb();
    const resumeWorkflow = vi.fn(async (_threadId, payload) => {
      if (payload.decision === "regenerate") {
        return {
          status: "WAITING_APPROVAL",
          generated_content: {
            caption: `Regenerated: ${payload.feedback}`,
            hashtags: ["#Revised"],
            call_to_action: "Try it!",
            alternative_captions: [],
          },
        };
      }
      return { status: "COMPLETED", publish_status: "READY_FOR_BULLMQ_DISPATCH" };
    });

    const app = createApp({ db, aiClient: { resumeWorkflow } });

    const owner = await request(app).post("/api/auth/register").send({
      email: "approver@example.com",
      password: "StrongPassword123!",
      fullName: "Approver",
    });
    const token = owner.body.token;
    const wsId = owner.body.defaultWorkspace.id;

    const created = await request(app)
      .post("/api/content")
      .set("Authorization", `Bearer ${token}`)
      .send({
        workspaceId: wsId,
        platform: "LINKEDIN",
        topic: "Human approval flow",
        caption: "Initial AI draft",
      });
    const postId = created.body.id;
    const exec = db._seedExecution(postId, "wf-thread-1");

    // Regenerate resumes LangGraph thread and creates v2 REGENERATED
    const regen = await request(app)
      .post(`/api/content/${postId}/regenerate`)
      .set("Authorization", `Bearer ${token}`)
      .send({ feedback: "Make hook stronger" });
    expect(regen.status).toBe(200);
    expect(regen.body.status).toBe("PENDING_APPROVAL");
    expect(regen.body.currentVersion).toBe(2);
    expect(regen.body.caption).toBe("Regenerated: Make hook stronger");
    expect(regen.body.versions[0].source).toBe("REGENERATED");
    expect(resumeWorkflow).toHaveBeenCalledWith(
      "wf-thread-1",
      { decision: "regenerate", feedback: "Make hook stronger" },
      expect.any(String)
    );

    // Reject records feedback
    const rejected = await request(app)
      .post(`/api/content/${postId}/reject`)
      .set("Authorization", `Bearer ${token}`)
      .send({ feedback: "Off-brand phrasing" });
    expect(rejected.status).toBe(200);
    expect(rejected.body.status).toBe("REJECTED");
    expect(rejected.body.approvalHistory[0].action).toBe("REJECTED");

    // Approve resumes LangGraph and completes execution
    const approved = await request(app)
      .post(`/api/content/${postId}/approve`)
      .set("Authorization", `Bearer ${token}`)
      .send({ feedback: "Looks great!" });
    expect(approved.status).toBe(200);
    expect(approved.body.status).toBe("APPROVED");
    expect(db._getExecution(exec.id).status).toBe("COMPLETED");

    // Cannot approve an already published post
    db._setStatus(postId, "PUBLISHED");
    expect(
      (
        await request(app)
          .post(`/api/content/${postId}/approve`)
          .set("Authorization", `Bearer ${token}`)
          .send({})
      ).status
    ).toBe(409);
  });
});
