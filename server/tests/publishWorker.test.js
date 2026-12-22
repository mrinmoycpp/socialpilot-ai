import crypto from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { processPublishJob } from "../src/workers/publishProcessor.js";

function createWorkerMockDb({ postStatus = "SCHEDULED", caption = "Launch day!", isMock = true } = {}) {
  const post = {
    id: crypto.randomUUID(),
    platform: "LINKEDIN",
    status: postStatus,
    caption,
    hashtags: ["#Launch"],
    mediaUrls: [],
  };
  const account = {
    id: crypto.randomUUID(),
    platform: "LINKEDIN",
    status: "ACTIVE",
    isMock,
    accessTokenEncrypted: "enc-token",
  };
  const schedule = {
    id: crypto.randomUUID(),
    postId: post.id,
    socialAccountId: account.id,
    status: "QUEUED",
    attempts: 0,
    lastError: null,
  };
  const logs = [];

  const db = {
    scheduledPost: {
      async updateMany({ where, data }) {
        const runnable = where.status.in.includes(schedule.status);
        if (!runnable) return { count: 0 };
        schedule.status = data.status;
        schedule.attempts += data.attempts?.increment || 0;
        return { count: 1 };
      },
      async findUnique() {
        return { ...schedule, post: { ...post }, socialAccount: { ...account } };
      },
      async update({ data }) {
        Object.assign(schedule, data);
        return { ...schedule };
      },
    },
    contentPost: {
      async update({ data }) {
        Object.assign(post, data);
        return { ...post };
      },
    },
    publishingLog: {
      async create({ data }) {
        const log = { id: crypto.randomUUID(), ...data };
        logs.push(log);
        return log;
      },
    },
    async $transaction(fn) {
      return fn(db);
    },
    _state: { post, schedule, logs },
  };

  return db;
}

describe("BullMQ publishProcessor", () => {
  it("publishes atomically and skips duplicate deliveries", async () => {
    const db = createWorkerMockDb();
    const job = {
      data: { scheduledPostId: db._state.schedule.id, postId: db._state.post.id },
      attemptsMade: 0,
      opts: { attempts: 3 },
    };

    const first = await processPublishJob(job, { db, publishingMode: "mock" });
    expect(first.status).toBe("PUBLISHED");
    expect(first.source).toBe("MOCK");
    expect(db._state.post.status).toBe("PUBLISHED");
    expect(db._state.schedule.status).toBe("COMPLETED");
    expect(db._state.logs).toHaveLength(1);
    expect(db._state.logs[0].status).toBe("SUCCESS");

    // Duplicate delivery is safely skipped
    const duplicate = await processPublishJob(job, { db, publishingMode: "mock" });
    expect(duplicate.skipped).toBe(true);
    expect(db._state.logs).toHaveLength(1);
  });

  it("logs RETRYING and rethrows on transient errors so BullMQ retries", async () => {
    const db = createWorkerMockDb({ caption: "Testing [SIMULATE_TRANSIENT_ERROR]" });
    const job = {
      data: { scheduledPostId: db._state.schedule.id, postId: db._state.post.id },
      attemptsMade: 0,
      opts: { attempts: 3 },
    };

    await expect(processPublishJob(job, { db, publishingMode: "mock" })).rejects.toThrow(
      /rate limit/i
    );
    expect(db._state.schedule.status).toBe("QUEUED");
    expect(db._state.post.status).toBe("SCHEDULED");
    expect(db._state.logs[0].status).toBe("RETRYING");
  });

  it("logs FAILED and stops retrying on permanent errors", async () => {
    const db = createWorkerMockDb({ caption: "Testing [SIMULATE_PERMANENT_ERROR]" });
    const job = {
      data: { scheduledPostId: db._state.schedule.id, postId: db._state.post.id },
      attemptsMade: 0,
      opts: { attempts: 3 },
    };

    const res = await processPublishJob(job, { db, publishingMode: "mock" });
    expect(res.status).toBe("FAILED");
    expect(res.retryable).toBe(false);
    expect(db._state.schedule.status).toBe("FAILED");
    expect(db._state.post.status).toBe("FAILED");
    expect(db._state.logs[0].status).toBe("FAILED");
  });

  it("blocks publishing if post is not in SCHEDULED status", async () => {
    const db = createWorkerMockDb({ postStatus: "PENDING_APPROVAL" });
    const adapterFactory = vi.fn();
    const job = {
      data: { scheduledPostId: db._state.schedule.id, postId: db._state.post.id },
      attemptsMade: 0,
      opts: { attempts: 3 },
    };

    const res = await processPublishJob(job, { db, adapterFactory });
    expect(res.skipped).toBe(true);
    expect(res.reason).toBe("post_not_scheduled");
    expect(adapterFactory).not.toHaveBeenCalled();
  });
});
