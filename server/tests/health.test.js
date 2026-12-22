import request from "supertest";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { createApp } from "../src/app.js";
import { errorHandler } from "../src/middlewares/errorHandler.js";
import { validate } from "../src/middlewares/validate.js";
import { NotFoundError } from "../src/utils/errors.js";

describe("Express backend foundation", () => {
  it("returns service info on GET / with X-Request-ID header", async () => {
    const app = createApp();
    const res = await request(app).get("/").set("X-Request-ID", "test-req-123");

    expect(res.status).toBe(200);
    expect(res.body.status).toBe("running");
    expect(res.headers["x-request-id"]).toBe("test-req-123");
  });

  it("replaces unsafe X-Request-ID header values", async () => {
    const app = createApp();
    const res = await request(app).get("/api/health/live").set("X-Request-ID", "bad value!");

    expect(res.status).toBe(200);
    expect(res.headers["x-request-id"]).not.toBe("bad value!");
    expect(res.headers["x-request-id"]).toHaveLength(36);
  });

  it("returns 200 on /api/health/ready when database check passes", async () => {
    const app = createApp({ dbCheck: async () => ({ ok: true, error: null }) });
    const res = await request(app).get("/api/health/ready");

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      status: "ok",
      checks: { database: { status: "ok" }, redis: { status: "skipped" } },
    });
  });

  it("returns 503 on /api/health/ready when database check fails", async () => {
    const app = createApp({ dbCheck: async () => ({ ok: false, error: "ConnectionRefused" }) });
    const res = await request(app).get("/api/health/ready");

    expect(res.status).toBe(503);
    expect(res.body.status).toBe("degraded");
    expect(res.body.checks.database).toEqual({ status: "error", error: "ConnectionRefused" });
  });

  it("returns 503 on /api/health/ready when redis check fails", async () => {
    const app = createApp({
      dbCheck: async () => ({ ok: true, error: null }),
      redisCheck: async () => ({ ok: false, error: "ECONNREFUSED" }),
    });
    const res = await request(app).get("/api/health/ready");

    expect(res.status).toBe(503);
    expect(res.body.status).toBe("degraded");
    expect(res.body.checks.database).toEqual({ status: "ok" });
    expect(res.body.checks.redis).toEqual({ status: "error", error: "ECONNREFUSED" });
  });

  it("returns standardized 404 error envelope for unknown routes", async () => {
    const app = createApp();
    const res = await request(app).get("/api/does-not-exist");

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe("not_found");
    expect(res.body.request_id).toBe(res.headers["x-request-id"]);
  });

  it("validates request bodies with Zod and hides unexpected error details", async () => {
    const express = (await import("express")).default;
    const testApp = express();
    testApp.use(express.json());
    testApp.use((req, _res, next) => {
      req.requestId = "req-unit";
      next();
    });

    testApp.post(
      "/check",
      validate({ body: z.object({ count: z.number().int().positive() }) }),
      (req, res) => res.json(req.body)
    );
    testApp.get("/not-found", (_req, _res, next) => next(new NotFoundError("Missing item.")));
    testApp.get("/boom", () => {
      throw new Error("secret database password leaked");
    });
    testApp.use(errorHandler);

    const bad = await request(testApp).post("/check").send({ count: -5 });
    expect(bad.status).toBe(422);
    expect(bad.body.error.code).toBe("validation_error");
    expect(bad.body.error.details[0].field).toBe("count");

    const nf = await request(testApp).get("/not-found");
    expect(nf.status).toBe(404);
    expect(nf.body.error.message).toBe("Missing item.");

    const boom = await request(testApp).get("/boom");
    expect(boom.status).toBe(500);
    expect(boom.body.error.code).toBe("internal_error");
    expect(JSON.stringify(boom.body)).not.toContain("secret database password");
  });
});
