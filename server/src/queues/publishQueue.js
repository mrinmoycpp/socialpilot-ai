import { Queue } from "bullmq";
import { createRedisConnection } from "../config/redis.js";

export const PUBLISH_QUEUE_NAME = "socialpilot-publish";

let queueInstance = null;

export function buildPublishJobId(scheduledPostId) {
  return `publish-${scheduledPostId}`;
}

export function getPublishQueue() {
  if (!queueInstance) {
    queueInstance = new Queue(PUBLISH_QUEUE_NAME, {
      connection: createRedisConnection(),
      defaultJobOptions: {
        attempts: 3,
        backoff: {
          type: "exponential",
          delay: 5000,
        },
        removeOnComplete: 100,
        removeOnFail: 200,
      },
    });
  }
  return queueInstance;
}

export const defaultPublishQueueAdapter = {
  async enqueue({ scheduledPostId, postId, runAt }) {
    const queue = getPublishQueue();
    const jobId = buildPublishJobId(scheduledPostId);
    const delayMs = Math.max(0, new Date(runAt).getTime() - Date.now());
    await queue.add(
      "publish-post",
      { scheduledPostId, postId },
      { jobId, delay: delayMs }
    );
    return jobId;
  },

  async remove(jobId) {
    if (!jobId) return;
    const queue = getPublishQueue();
    const job = await queue.getJob(jobId);
    if (job) {
      await job.remove();
    }
  },
};
