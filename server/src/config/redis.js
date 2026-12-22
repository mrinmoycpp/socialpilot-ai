import IORedis from "ioredis";
import { env } from "./env.js";

/**
 * BullMQ requires `maxRetriesPerRequest: null` on blocking Redis connections.
 * Connections are created lazily so unit tests and HTTP health checks work
 * without a live Redis server.
 */
export function createRedisConnection(redisUrl = env.REDIS_URL) {
  return new IORedis(redisUrl, {
    maxRetriesPerRequest: null,
    enableReadyCheck: false,
    lazyConnect: true,
  });
}

export async function checkRedisConnection(redisUrl = env.REDIS_URL, timeoutMs = 2000) {
  const client = new IORedis(redisUrl, {
    maxRetriesPerRequest: 1,
    connectTimeout: timeoutMs,
    commandTimeout: timeoutMs,
    lazyConnect: true,
    retryStrategy: () => null,
  });
  try {
    await client.connect();
    await client.ping();
    return { ok: true, error: null };
  } catch (err) {
    return { ok: false, error: err?.name || "RedisError" };
  } finally {
    client.disconnect();
  }
}
