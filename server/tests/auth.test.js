import crypto from "node:crypto";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { createRequireAuth, createRequireWorkspaceRole } from "../src/middlewares/auth.js";
import { errorHandler } from "../src/middlewares/errorHandler.js";

/**
 * Lightweight in-memory Prisma double for fast, DB-free unit/integration tests.
 */
function createMockDb() {
  const users = new Map();
  const workspaces = new Map();
  const memberships = new Map();

  const db = {
    user: {
      async findUnique({ where, select }) {
        let user = null;
        if (where.id) user = users.get(where.id) ?? null;
        if (where.email) {
          user = [...users.values()].find((u) => u.email === where.email) ?? null;
        }
        if (!user) return null;
        if (!select) return { ...user };
        const result = {};
        for (const [k, v] of Object.entries(select)) {
          if (k === "memberships") {
            result.memberships = [...memberships.values()]
              .filter((m) => m.userId === user.id)
              .map((m) => ({ ...m, workspace: workspaces.get(m.workspaceId) }));
          } else if (v) {
            result[k] = user[k];
          }
        }
        return result;
      },
      async create({ data }) {
        const now = new Date();
        const user = {
          id: crypto.randomUUID(),
          avatarUrl: null,
          ...data,
          createdAt: now,
          updatedAt: now,
        };
        users.set(user.id, user);
        return { ...user };
      },
    },
    workspace: {
      async create({ data }) {
        const now = new Date();
        const ws = {
          id: crypto.randomUUID(),
          name: data.name,
          slug: data.slug,
          createdById: data.createdById,
          createdAt: now,
          updatedAt: now,
        };
        workspaces.set(ws.id, ws);
        if (data.members?.create) {
          const m = {
            id: crypto.randomUUID(),
            workspaceId: ws.id,
            userId: data.members.create.userId,
            role: data.members.create.role,
            createdAt: now,
          };
          memberships.set(`${ws.id}:${m.userId}`, m);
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
    async $transaction(fn) {
      return fn(db);
    },
    _seedMembership(workspaceId, userId, role) {
      memberships.set(`${workspaceId}:${userId}`, {
        id: crypto.randomUUID(),
        workspaceId,
        userId,
        role,
        createdAt: new Date(),
      });
    },
    _setUserActive(userId, isActive) {
      const user = users.get(userId);
      if (user) user.isActive = isActive;
    },
  };

  return db;
}

describe("Authentication & RBAC", () => {
  it("registers a user with default workspace, logs in, fetches /me, and logs out", async () => {
    const db = createMockDb();
    const app = createApp({ db });

    const reg = await request(app).post("/api/auth/register").send({
      email: "  Founder@Example.com ",
      password: "StrongPassword123!",
      fullName: "Ada Founder",
      workspaceName: "Ada Studio",
    });

    expect(reg.status).toBe(201);
    expect(reg.body.user.email).toBe("founder@example.com");
    expect(reg.body.user.passwordHash).toBeUndefined();
    expect(reg.body.defaultWorkspace.name).toBe("Ada Studio");
    expect(reg.body.defaultWorkspace.role).toBe("OWNER");
    expect(typeof reg.body.token).toBe("string");

    const login = await request(app).post("/api/auth/login").send({
      email: "FOUNDER@example.com",
      password: "StrongPassword123!",
    });
    expect(login.status).toBe(200);
    expect(login.body.workspaces).toHaveLength(1);

    const me = await request(app)
      .get("/api/auth/me")
      .set("Authorization", `Bearer ${login.body.token}`);
    expect(me.status).toBe(200);
    expect(me.body.user.email).toBe("founder@example.com");
    expect(me.body.workspaces[0].role).toBe("OWNER");

    const logout = await request(app).post("/api/auth/logout");
    expect(logout.status).toBe(200);
  });

  it("rejects duplicate registration, bad credentials, weak passwords, and invalid tokens", async () => {
    const db = createMockDb();
    const app = createApp({ db });

    await request(app).post("/api/auth/register").send({
      email: "dup@example.com",
      password: "StrongPassword123!",
      fullName: "First",
    });

    const dup = await request(app).post("/api/auth/register").send({
      email: "DUP@example.com",
      password: "StrongPassword123!",
      fullName: "Second",
    });
    expect(dup.status).toBe(409);
    expect(dup.body.error.code).toBe("email_already_registered");

    const weak = await request(app).post("/api/auth/register").send({
      email: "short@example.com",
      password: "123",
      fullName: "Short",
    });
    expect(weak.status).toBe(422);

    const wrongPw = await request(app).post("/api/auth/login").send({
      email: "dup@example.com",
      password: "WrongPassword!",
    });
    expect(wrongPw.status).toBe(401);
    expect(wrongPw.body.error.code).toBe("invalid_credentials");

    const unknown = await request(app).post("/api/auth/login").send({
      email: "ghost@example.com",
      password: "WrongPassword!",
    });
    expect(unknown.status).toBe(401);
    expect(unknown.body.error.code).toBe("invalid_credentials");

    expect((await request(app).get("/api/auth/me")).status).toBe(401);
    expect(
      (await request(app).get("/api/auth/me").set("Authorization", "Bearer bad.token.here")).status
    ).toBe(401);
  });

  it("blocks inactive users and enforces workspace RBAC roles", async () => {
    const db = createMockDb();
    const app = createApp({ db });

    const owner = await request(app).post("/api/auth/register").send({
      email: "owner@example.com",
      password: "StrongPassword123!",
      fullName: "Owner",
    });
    const viewer = await request(app).post("/api/auth/register").send({
      email: "viewer@example.com",
      password: "StrongPassword123!",
      fullName: "Viewer",
    });
    const outsider = await request(app).post("/api/auth/register").send({
      email: "out@example.com",
      password: "StrongPassword123!",
      fullName: "Outsider",
    });

    const wsId = owner.body.defaultWorkspace.id;
    db._seedMembership(wsId, viewer.body.user.id, "VIEWER");

    const express = (await import("express")).default;
    const rbacApp = express();
    rbacApp.delete(
      "/workspaces/:workspaceId",
      createRequireAuth(db),
      createRequireWorkspaceRole(["OWNER", "ADMIN"], db),
      (_req, res) => res.status(204).send()
    );
    rbacApp.use(errorHandler);

    // Outsider gets 404 (prevents tenant ID enumeration)
    expect(
      (
        await request(rbacApp)
          .delete(`/workspaces/${wsId}`)
          .set("Authorization", `Bearer ${outsider.body.token}`)
      ).status
    ).toBe(404);

    // Viewer gets 403
    expect(
      (
        await request(rbacApp)
          .delete(`/workspaces/${wsId}`)
          .set("Authorization", `Bearer ${viewer.body.token}`)
      ).status
    ).toBe(403);

    // Owner succeeds
    expect(
      (
        await request(rbacApp)
          .delete(`/workspaces/${wsId}`)
          .set("Authorization", `Bearer ${owner.body.token}`)
      ).status
    ).toBe(204);

    // Deactivated user blocked
    db._setUserActive(viewer.body.user.id, false);
    expect(
      (await request(app).get("/api/auth/me").set("Authorization", `Bearer ${viewer.body.token}`))
        .status
    ).toBe(401);
  });
});
