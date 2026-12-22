import { Router } from "express";
import { env } from "../../config/env.js";
import { checkDatabaseConnection } from "../../config/prisma.js";
import { checkRedisConnection } from "../../config/redis.js";

export function createHealthRouter(dbCheck = checkDatabaseConnection, redisCheck = undefined) {
  const router = Router();

  router.get("/live", (_req, res) => {
    res.status(200).json({
      status: "ok",
      service: "socialpilot-server",
      timestamp: new Date().toISOString(),
    });
  });

  router.get("/ready", async (_req, res) => {
    const db = await dbCheck();
    const shouldCheckRedis = Boolean(redisCheck) || Boolean(env.CHECK_REDIS_READY);
    const redis = shouldCheckRedis
      ? await (redisCheck ? redisCheck() : checkRedisConnection())
      : { ok: true, skipped: true, error: null };

    const isHealthy = db.ok && redis.ok;

    res.status(isHealthy ? 200 : 503).json({
      status: isHealthy ? "ok" : "degraded",
      checks: {
        database: {
          status: db.ok ? "ok" : "error",
          ...(db.error ? { error: db.error } : {}),
        },
        redis: redis.skipped
          ? { status: "skipped" }
          : {
              status: redis.ok ? "ok" : "error",
              ...(redis.error ? { error: redis.error } : {}),
            },
      },
    });
  });

  return router;
}
