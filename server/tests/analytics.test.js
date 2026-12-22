import crypto from "node:crypto";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";

function createAnalyticsMockDb() {
  const users = new Map();
  const memberships = new Map();
  let seededPosts = [];
  let seededApprovals = [];
  let seededAnalytics = [];
  let failedLogs = 0;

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
        const user = { id: crypto.randomUUID(), ...data, createdAt: new Date(), updatedAt: new Date() };
        users.set(user.id, user);
        return { ...user };
      },
    },
    workspace: {
      async create({ data }) {
        const ws = { id: crypto.randomUUID(), name: data.name, slug: data.slug };
        memberships.set(`${ws.id}:${data.members.create.userId}`, {
          workspaceId: ws.id,
          userId: data.members.create.userId,
          role: "OWNER",
        });
        return ws;
      },
    },
    workspaceMember: {
      async findUnique({ where }) {
        return memberships.get(`${where.workspaceId_userId.workspaceId}:${where.workspaceId_userId.userId}`) ?? null;
      },
    },
    contentPost: {
      async findMany({ where }) {
        return seededPosts.filter((p) => p.workspaceId === where.workspaceId);
      },
    },
    approvalHistory: {
      async findMany({ where }) {
        const matching = seededApprovals.filter((a) => a.workspaceId === where.post.workspaceId);
        if (where.action?.in) return matching.filter((a) => where.action.in.includes(a.action));
        return matching;
      },
    },
    publishingLog: {
      async count() {
        return failedLogs;
      },
    },
    analytics: {
      async findMany({ where }) {
        return seededAnalytics.filter((a) => a.workspaceId === where.post.workspaceId);
      },
    },
    scheduledPost: {
      async findMany() {
        return [];
      },
    },
    async $transaction(fn) {
      return fn(db);
    },
    _seed(wsId) {
      seededPosts = [
        { id: "1", workspaceId: wsId, platform: "LINKEDIN", status: "PUBLISHED" },
        { id: "2", workspaceId: wsId, platform: "LINKEDIN", status: "PENDING_APPROVAL" },
        { id: "3", workspaceId: wsId, platform: "X", status: "FAILED" },
      ];
      seededApprovals = [
        { id: "a1", workspaceId: wsId, action: "APPROVED", createdAt: new Date(), post: { topic: "T1", platform: "LINKEDIN" } },
        { id: "a2", workspaceId: wsId, action: "APPROVED", createdAt: new Date(), post: { topic: "T2", platform: "LINKEDIN" } },
        { id: "a3", workspaceId: wsId, action: "REJECTED", createdAt: new Date(), post: { topic: "T3", platform: "X" } },
      ];
      seededAnalytics = [
        { workspaceId: wsId, platform: "LINKEDIN", source: "LIVE_API", impressions: 1000, likes: 50, comments: 10, shares: 5, clicks: 20 },
        { workspaceId: wsId, platform: "LINKEDIN", source: "MOCK", impressions: 9999, likes: 500, comments: 100, shares: 50, clicks: 200 },
      ];
      failedLogs = 2;
    },
  };

  return db;
}

describe("Analytics API", () => {
  it("computes KPIs, approval rate, and keeps LIVE_API strictly separate from MOCK metrics", async () => {
    const db = createAnalyticsMockDb();
    const app = createApp({ db });

    const owner = await request(app).post("/api/auth/register").send({
      email: "stats@example.com",
      password: "StrongPassword123!",
      fullName: "Stats Owner",
    });
    const outsider = await request(app).post("/api/auth/register").send({
      email: "stranger@example.com",
      password: "StrongPassword123!",
      fullName: "Stranger",
    });

    const wsId = owner.body.defaultWorkspace.id;
    db._seed(wsId);

    // Cross-tenant access blocked (404)
    expect(
      (
        await request(app)
          .get(`/api/analytics/overview?workspaceId=${wsId}`)
          .set("Authorization", `Bearer ${outsider.body.token}`)
      ).status
    ).toBe(404);

    const overview = await request(app)
      .get(`/api/analytics/overview?workspaceId=${wsId}`)
      .set("Authorization", `Bearer ${owner.body.token}`);
    expect(overview.status).toBe(200);
    expect(overview.body.counts).toEqual({
      totalGenerated: 3,
      pendingApprovals: 1,
      scheduledPosts: 0,
      publishedPosts: 1,
      failedPosts: 1,
    });
    expect(overview.body.approvalRate).toBe(66.7);
    expect(overview.body.publishingFailures).toBe(2);
    expect(overview.body.engagement.liveApi.impressions).toBe(1000);
    expect(overview.body.engagement.mock.impressions).toBe(9999);

    const platforms = await request(app)
      .get(`/api/analytics/platforms?workspaceId=${wsId}`)
      .set("Authorization", `Bearer ${owner.body.token}`);
    expect(platforms.status).toBe(200);
    const linkedin = platforms.body.platforms.find((p) => p.platform === "LINKEDIN");
    expect(linkedin.totalPosts).toBe(2);
    expect(linkedin.publishedPosts).toBe(1);
    expect(linkedin.liveEngagement.likes).toBe(50);
    expect(linkedin.mockEngagement.likes).toBe(500);
  });
});
