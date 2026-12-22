import crypto from "node:crypto";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";

function createScheduleMockDb() {
  const users = new Map();
  const workspaces = new Map();
  const memberships = new Map();
  const accounts = new Map();
  const posts = new Map();
  const schedules = new Map();

  const db = {
    user: {
      async findUnique({ where, select }) {
        const user = where.id
          ? users.get(where.id)
          : [...users.values()].find((u) => u.email === where.email);
        if (!user) return null;
        if (!select) return { ...user };
        const out = {};
        for (const [k, v] of Object.entries(select)) if (v) out[k] = user[k];
        return out;
      },
      async create({ data }) {
        const now = new Date();
        const user = { id: crypto.randomUUID(), ...data, createdAt: now, updatedAt: now };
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
      async findUnique({ where }) {
        const { workspaceId, userId } = where.workspaceId_userId;
        return memberships.get(`${workspaceId}:${userId}`) ?? null;
      },
    },
    socialAccount: {
      async findUnique({ where }) {
        return accounts.get(where.id) ?? null;
      },
    },
    contentPost: {
      async findUnique({ where }) {
        return posts.get(where.id) ?? null;
      },
      async update({ where, data }) {
        const post = posts.get(where.id);
        Object.assign(post, data);
        return { ...post };
      },
    },
    scheduledPost: {
      async findMany({ where }) {
        return [...schedules.values()]
          .filter((s) => posts.get(s.postId)?.workspaceId === where.post.workspaceId)
          .map((s) => ({
            ...s,
            post: posts.get(s.postId),
            socialAccount: accounts.get(s.socialAccountId),
          }));
      },
      async findUnique({ where }) {
        const s = schedules.get(where.id);
        return s ? { ...s, post: posts.get(s.postId) } : null;
      },
      async create({ data }) {
        const now = new Date();
        const s = { id: crypto.randomUUID(), ...data, bullmqJobId: null, createdAt: now, updatedAt: now };
        schedules.set(s.id, s);
        return { ...s, post: posts.get(s.postId) };
      },
      async update({ where, data }) {
        const s = schedules.get(where.id);
        Object.assign(s, data, { updatedAt: new Date() });
        return { ...s, post: posts.get(s.postId) };
      },
    },
    async $transaction(fn) {
      return fn(db);
    },
    _seedAccount(workspaceId, platform = "LINKEDIN", status = "ACTIVE") {
      const acc = {
        id: crypto.randomUUID(),
        workspaceId,
        platform,
        accountHandle: "acme",
        displayName: "Acme (Mock)",
        status,
        isMock: true,
      };
      accounts.set(acc.id, acc);
      return acc;
    },
    _seedPost(workspaceId, platform = "LINKEDIN", status = "APPROVED") {
      const post = {
        id: crypto.randomUUID(),
        workspaceId,
        platform,
        status,
        topic: "Scheduled launch",
        caption: "Ready to ship!",
      };
      posts.set(post.id, post);
      return post;
    },
  };

  return db;
}

describe("BullMQ Scheduling API", () => {
  it("blocks unapproved posts, schedules approved posts, reschedules, and cancels cleanly", async () => {
    const db = createScheduleMockDb();
    const enqueue = vi.fn(async ({ scheduledPostId }) => `publish-${scheduledPostId}`);
    const remove = vi.fn(async () => undefined);
    const app = createApp({ db, publishQueue: { enqueue, remove } });

    const owner = await request(app).post("/api/auth/register").send({
      email: "sched@example.com",
      password: "StrongPassword123!",
      fullName: "Scheduler",
    });
    const token = owner.body.token;
    const wsId = owner.body.defaultWorkspace.id;

    const account = db._seedAccount(wsId, "LINKEDIN", "ACTIVE");
    const pendingPost = db._seedPost(wsId, "LINKEDIN", "PENDING_APPROVAL");
    const approvedPost = db._seedPost(wsId, "LINKEDIN", "APPROVED");
    const futureIso = new Date(Date.now() + 60 * 60 * 1000).toISOString();
    const pastIso = new Date(Date.now() - 60 * 60 * 1000).toISOString();

    // Unapproved post blocked (409)
    const blocked = await request(app)
      .post("/api/schedule")
      .set("Authorization", `Bearer ${token}`)
      .send({
        postId: pendingPost.id,
        socialAccountId: account.id,
        scheduledFor: futureIso,
        timezone: "Asia/Kolkata",
      });
    expect(blocked.status).toBe(409);
    expect(blocked.body.error.code).toBe("post_not_approved");

    // Past time rejected (400)
    const past = await request(app)
      .post("/api/schedule")
      .set("Authorization", `Bearer ${token}`)
      .send({
        postId: approvedPost.id,
        socialAccountId: account.id,
        scheduledFor: pastIso,
      });
    expect(past.status).toBe(400);

    // Valid schedule succeeds
    const created = await request(app)
      .post("/api/schedule")
      .set("Authorization", `Bearer ${token}`)
      .send({
        postId: approvedPost.id,
        socialAccountId: account.id,
        scheduledFor: futureIso,
        timezone: "Asia/Kolkata",
      });
    expect(created.status).toBe(201);
    expect(created.body.status).toBe("QUEUED");
    expect(created.body.bullmqJobId).toBe(`publish-${created.body.id}`);
    expect(enqueue).toHaveBeenCalledTimes(1);

    // Reschedule replaces BullMQ job
    const laterIso = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();
    const rescheduled = await request(app)
      .put(`/api/schedule/${created.body.id}`)
      .set("Authorization", `Bearer ${token}`)
      .send({ scheduledFor: laterIso });
    expect(rescheduled.status).toBe(200);
    expect(remove).toHaveBeenCalledTimes(1);
    expect(enqueue).toHaveBeenCalledTimes(2);

    // Cancel removes job and restores post to APPROVED
    const cancelled = await request(app)
      .delete(`/api/schedule/${created.body.id}`)
      .set("Authorization", `Bearer ${token}`);
    expect(cancelled.status).toBe(204);
    expect(remove).toHaveBeenCalledTimes(2);
    expect(approvedPost.status).toBe("APPROVED");
  });
});
