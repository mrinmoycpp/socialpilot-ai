import { UnrecoverableError, Worker } from "bullmq";
import { env } from "../config/env.js";
import { logger } from "../config/logger.js";
import { disconnectDatabase } from "../config/prisma.js";
import { createRedisConnection } from "../config/redis.js";
import { PUBLISH_QUEUE_NAME } from "../queues/publishQueue.js";
import { processPublishJob } from "./publishProcessor.js";

const connection = createRedisConnection(env.REDIS_URL);

const worker = new Worker(
  PUBLISH_QUEUE_NAME,
  async (job) => {
    const result = await processPublishJob(job);
    if (result?.status === "FAILED" && result?.retryable === false) {
      throw new UnrecoverableError(result.error);
    }
    return result;
  },
  {
    connection,
    concurrency: 5,
  }
);

worker.on("completed", (job, result) => {
  logger.info({ jobId: job.id, result }, "Publish job finished");
});

worker.on("failed", (job, err) => {
  logger.error({ jobId: job?.id, err }, "Publish job failed");
});

async function shutdown(signal) {
  logger.info({ signal }, "Shutting down BullMQ publish worker");
  await worker.close();
  await connection.quit();
  await disconnectDatabase();
  process.exit(0);
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

logger.info({ queue: PUBLISH_QUEUE_NAME, publishingMode: env.PUBLISHING_MODE }, "Publish worker started");
