import crypto from "node:crypto";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";

function createContentMockDb() {
  const users = new Map();
  const workspaces = new Map();
  const memberships = new Map();
  const posts = new Map();
  const versions = new Map();
  const approvals = new Map();

  const db = {
    user: {
      async findUnique({ where, select }) {
        let user = where.id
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
          } else if (v) {
            out[k] = user[k];
          }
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
        if (data.members?.create) {
          memberships.set(`${ws.id}:${data.members.create.userId}`, {
            id: crypto.randomUUID(),
            workspaceId: ws.id,
            userId: data.members.create.userId,
            role: data.members.create.role,
            createdAt: now,
          });
        }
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
    contentPost: {
      async findMany({ where, take, skip }) {
        return [...posts.values()]
          .filter(
            (p) =>
              p.workspaceId === where.workspaceId &&
              (!where.status || p.status === where.status) &&
              (!where.platform || p.platform === where.platform)
          )
          .slice(skip || 0, (skip || 0) + (take || 20));
      },
      async count({ where }) {
        return [...posts.values()].filter(
          (p) =>
            p.workspaceId === where.workspaceId &&
            (!where.status || p.status === where.status) &&
            (!where.platform || p.platform === where.platform)
        ).length;
      },
      async findUnique({ where, include }) {
        const p = posts.get(where.id);
        if (!p) return null;
        if (!include) return { ...p };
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
        const vList = [];
        if (vCreate?.create) {
          vList.push({ id: crypto.randomUUID(), postId: post.id, ...vCreate.create, createdAt: now });
        }
        versions.set(post.id, vList);
        const aList = [];
        if (aCreate?.create) {
          aList.push({ id: crypto.randomUUID(), postId: post.id, ...aCreate.create, createdAt: now });
        }
        approvals.set(post.id, aList);
        return {
          ...post,
          versions: vList.slice().reverse(),
          approvalHistory: aList.slice().reverse(),
        };
      },
      async update({ where, data }) {
        const now = new Date();
        const post = posts.get(where.id);
        const { versions: vCreate, approvalHistory: aCreate, ...rest } = data;
        Object.assign(post, rest, { updatedAt: now });
        if (vCreate?.create) {
          versions.get(post.id).push({
            id: crypto.randomUUID(),
            postId: post.id,
            ...vCreate.create,
            createdAt: now,
          });
        }
        if (aCreate?.create) {
          approvals.get(post.id).push({
            id: crypto.randomUUID(),
            postId: post.id,
            ...aCreate.create,
            createdAt: now,
          });
        }
        return {
          ...post,
          versions: versions.get(post.id).slice().reverse(),
          approvalHistory: approvals.get(post.id).slice().reverse(),
        };
      },
      async delete({ where }) {
        posts.delete(where.id);
        versions.delete(where.id);
        approvals.delete(where.id);
      },
    },
    async $transaction(fn) {
      return fn(db);
    },
    _addMember(wsId, userId, role) {
      memberships.set(`${wsId}:${userId}`, {
        id: crypto.randomUUID(),
        workspaceId: wsId,
        userId,
        role,
        createdAt: new Date(),
      });
    },
    _setStatus(postId, status) {
      posts.get(postId).status = status;
    },
  };

  return db;
}

describe("Content Management API", () => {
  it("supports CRUD with automatic versioning, filtering, RBAC, and tenant isolation", async () => {
    const db = createContentMockDb();
    const app = createApp({ db });

    const alice = await request(app).post("/api/auth/register").send({
      email: "alice@example.com",
      password: "StrongPassword123!",
      fullName: "Alice",
    });
    const bob = await request(app).post("/api/auth/register").send({
      email: "bob@example.com",
      password: "StrongPassword123!",
      fullName: "Bob",
    });
    const viewer = await request(app).post("/api/auth/register").send({
      email: "viewer@example.com",
      password: "StrongPassword123!",
      fullName: "Viewer",
    });

    const aliceWs = alice.body.defaultWorkspace.id;
    const aliceToken = alice.body.token;
    const bobToken = bob.body.token;
    const viewerToken = viewer.body.token;
    db._addMember(aliceWs, viewer.body.user.id, "VIEWER");

    // Viewer cannot create
    const denied = await request(app)
      .post("/api/content")
      .set("Authorization", `Bearer ${viewerToken}`)
      .send({
        workspaceId: aliceWs,
        platform: "LINKEDIN",
        topic: "Blocked",
        caption: "Should fail",
      });
    expect(denied.status).toBe(403);

    // Alice creates draft post (version 1)
    const created = await request(app)
      .post("/api/content")
      .set("Authorization", `Bearer ${aliceToken}`)
      .send({
        workspaceId: aliceWs,
        platform: "LINKEDIN",
        topic: "AI automation launch",
        caption: "Version 1 caption",
        hashtags: ["#AI", "#SaaS"],
      });
    expect(created.status).toBe(201);
    expect(created.body.currentVersion).toBe(1);
    expect(created.body.versions).toHaveLength(1);
    const postId = created.body.id;

    // Cross-tenant isolation: Bob cannot read Alice's post
    expect(
      (
        await request(app)
          .get(`/api/content/${postId}`)
          .set("Authorization", `Bearer ${bobToken}`)
      ).status
    ).toBe(404);

    // Viewer CAN read Alice's workspace posts
    const listed = await request(app)
      .get(`/api/content?workspaceId=${aliceWs}&platform=LINKEDIN`)
      .set("Authorization", `Bearer ${viewerToken}`);
    expect(listed.status).toBe(200);
    expect(listed.body.total).toBe(1);

    // Alice updates post -> version 2 + EDITED approval history entry
    const updated = await request(app)
      .put(`/api/content/${postId}`)
      .set("Authorization", `Bearer ${aliceToken}`)
      .send({ caption: "Version 2 improved caption" });
    expect(updated.status).toBe(200);
    expect(updated.body.currentVersion).toBe(2);
    expect(updated.body.versions).toHaveLength(2);
    expect(updated.body.approvalHistory[0].action).toBe("EDITED");

    // Published posts cannot be edited or deleted
    db._setStatus(postId, "PUBLISHED");
    expect(
      (
        await request(app)
          .put(`/api/content/${postId}`)
          .set("Authorization", `Bearer ${aliceToken}`)
          .send({ caption: "Nope" })
      ).status
    ).toBe(409);
    expect(
      (
        await request(app)
          .delete(`/api/content/${postId}`)
          .set("Authorization", `Bearer ${aliceToken}`)
      ).status
    ).toBe(409);

    // Draft post can be deleted
    db._setStatus(postId, "DRAFT");
    expect(
      (
        await request(app)
          .delete(`/api/content/${postId}`)
          .set("Authorization", `Bearer ${aliceToken}`)
      ).status
    ).toBe(204);
  });

  it("generates AI content into PENDING_APPROVAL with AI version & SUBMITTED history", async () => {
    const db = createContentMockDb();
    const fakeAiClient = {
      async generateContent(payload) {
        return {
          platform: payload.platform,
          caption: `AI draft for ${payload.brand_name}: ${payload.topic}`,
          hashtags: ["#AI", "#SocialPilotAI"],
          call_to_action: "Try it free!",
          alternative_captions: ["Alt caption 1"],
          content_suggestions: ["Make a carousel"],
          provider: "mock",
          is_mock: true,
        };
      },
    };
    const app = createApp({ db, aiClient: fakeAiClient });

    const alice = await request(app).post("/api/auth/register").send({
      email: "gen@example.com",
      password: "StrongPassword123!",
      fullName: "Gen Owner",
    });

    const resp = await request(app)
      .post("/api/content/generate")
      .set("Authorization", `Bearer ${alice.body.token}`)
      .send({
        workspaceId: alice.body.defaultWorkspace.id,
        brandName: "Acme AI",
        topic: "Automated content ops",
        targetAudience: "Startup founders",
        platform: "LINKEDIN",
        tone: "Confident",
        objective: "Awareness",
        keywords: ["AI", "SaaS"],
      });

    expect(resp.status).toBe(201);
    expect(resp.body.isMock).toBe(true);
    expect(resp.body.post.status).toBe("PENDING_APPROVAL");
    expect(resp.body.post.versions[0].source).toBe("AI");
    expect(resp.body.post.approvalHistory[0].action).toBe("SUBMITTED");
    expect(resp.body.contentSuggestions).toEqual(["Make a carousel"]);
  });
});
