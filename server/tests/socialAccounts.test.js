import crypto from "node:crypto";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { getPlatformAdapter } from "../src/modules/socialAccounts/adapters/index.js";
import { decryptToken, encryptToken } from "../src/utils/crypto.js";

function createSocialMockDb() {
  const users = new Map();
  const workspaces = new Map();
  const memberships = new Map();
  const accounts = new Map();

  const pick = (obj, select) => {
    if (!select) return { ...obj };
    const out = {};
    for (const [k, v] of Object.entries(select)) if (v) out[k] = obj[k];
    return out;
  };

  const db = {
    user: {
      async findUnique({ where, select }) {
        const user = where.id
          ? users.get(where.id)
          : [...users.values()].find((u) => u.email === where.email);
        return user ? pick(user, select) : null;
      },
      async create({ data }) {
        const user = { id: crypto.randomUUID(), ...data, createdAt: new Date(), updatedAt: new Date() };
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
        });
        return { ...ws };
      },
    },
    workspaceMember: {
      async findUnique({ where }) {
        return memberships.get(`${where.workspaceId_userId.workspaceId}:${where.workspaceId_userId.userId}`) ?? null;
      },
    },
    socialAccount: {
      async findMany({ where, select }) {
        return [...accounts.values()]
          .filter((a) => a.workspaceId === where.workspaceId)
          .map((a) => pick(a, select));
      },
      async findUnique({ where, select }) {
        let acc = null;
        if (where.id) acc = accounts.get(where.id);
        if (where.workspaceId_platform_externalAccountId) {
          const { workspaceId, platform, externalAccountId } =
            where.workspaceId_platform_externalAccountId;
          acc = [...accounts.values()].find(
            (a) =>
              a.workspaceId === workspaceId &&
              a.platform === platform &&
              a.externalAccountId === externalAccountId
          );
        }
        return acc ? pick(acc, select) : null;
      },
      async create({ data, select }) {
        const now = new Date();
        const acc = { id: crypto.randomUUID(), ...data, tokenExpiresAt: null, lastError: null, createdAt: now, updatedAt: now };
        accounts.set(acc.id, acc);
        return pick(acc, select);
      },
      async delete({ where }) {
        accounts.delete(where.id);
      },
    },
    async $transaction(fn) {
      return fn(db);
    },
    _allAccounts() {
      return [...accounts.values()];
    },
  };

  return db;
}

describe("OAuth encryption, adapters & Social Accounts API", () => {
  it("encrypts and decrypts tokens with AES-256-GCM and rejects tampering", () => {
    const key = crypto.randomBytes(32).toString("hex");
    const enc = encryptToken("secret-oauth-token", key);
    expect(enc).not.toContain("secret-oauth-token");
    expect(decryptToken(enc, key)).toBe("secret-oauth-token");
    expect(() => decryptToken(`${enc.slice(0, -2)}00`, key)).toThrow(/decrypt/i);
  });

  it("refuses to fake success on live adapters without real credentials", async () => {
    const live = getPlatformAdapter("LINKEDIN", { isMock: false, publishingMode: "live" });
    await expect(live.publish({ caption: "hi", idempotencyKey: "k1" })).rejects.toThrow(
      /official API credentials/i
    );

    const mock = getPlatformAdapter("LINKEDIN", { isMock: true, publishingMode: "mock" });
    const res = await mock.publish({ caption: "Hello!", idempotencyKey: "k1" });
    expect(res.source).toBe("MOCK");
    expect(res.externalPostId).toMatch(/^mock_linkedin_/);
  });

  it("stores encrypted tokens, hides them from responses, and disconnects cleanly", async () => {
    const db = createSocialMockDb();
    const app = createApp({ db });
    const owner = await request(app).post("/api/auth/register").send({
      email: "oauth@example.com",
      password: "StrongPassword123!",
      fullName: "OAuth Owner",
    });
    const token = owner.body.token;
    const wsId = owner.body.defaultWorkspace.id;

    const created = await request(app)
      .post("/api/social-accounts/connect")
      .set("Authorization", `Bearer ${token}`)
      .send({
        workspaceId: wsId,
        platform: "INSTAGRAM",
        accountHandle: "acme.official",
        displayName: "Acme Official (Mock)",
        externalAccountId: "ig-123",
        accessToken: "super-sensitive-oauth-token",
        scopes: ["instagram_content_publish"],
        isMock: true,
      });

    expect(created.status).toBe(201);
    expect(JSON.stringify(created.body)).not.toContain("super-sensitive-oauth-token");
    expect(created.body.accessTokenEncrypted).toBeUndefined();

    const stored = db._allAccounts()[0];
    expect(stored.accessTokenEncrypted).not.toBe("super-sensitive-oauth-token");
    expect(decryptToken(stored.accessTokenEncrypted)).toBe("super-sensitive-oauth-token");

    const listed = await request(app)
      .get(`/api/social-accounts?workspaceId=${wsId}`)
      .set("Authorization", `Bearer ${token}`);
    expect(listed.status).toBe(200);
    expect(listed.body.items).toHaveLength(1);

    expect(
      (
        await request(app)
          .delete(`/api/social-accounts/${created.body.id}`)
          .set("Authorization", `Bearer ${token}`)
      ).status
    ).toBe(204);
  });
});
