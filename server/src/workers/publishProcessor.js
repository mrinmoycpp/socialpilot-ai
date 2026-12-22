import { env } from "../config/env.js";
import { logger } from "../config/logger.js";
import { prisma as defaultPrisma } from "../config/prisma.js";
import { getPlatformAdapter } from "../modules/socialAccounts/adapters/index.js";
import { decryptToken } from "../utils/crypto.js";

/**
 * Pure, testable job processor implementing idempotent, human-approval-enforced
 * social media publishing with transient vs. permanent failure classification.
 */
export async function processPublishJob(
  job,
  {
    db = defaultPrisma,
    adapterFactory = getPlatformAdapter,
    publishingMode = env.PUBLISHING_MODE,
    decrypt = decryptToken,
  } = {}
) {
  const { scheduledPostId, postId } = job.data;
  const maxAttempts = job.opts?.attempts ?? 3;
  const attemptNumber = (job.attemptsMade ?? 0) + 1;

  // Layer 2 idempotency: atomically claim the schedule only if it is still runnable.
  const claim = await db.scheduledPost.updateMany({
    where: {
      id: scheduledPostId,
      status: { in: ["QUEUED", "PENDING"] },
    },
    data: {
      status: "PROCESSING",
      attempts: { increment: 1 },
    },
  });

  if (claim.count === 0) {
    logger.info({ scheduledPostId, postId }, "Skipping duplicate or cancelled publish job");
    return { skipped: true, reason: "already_claimed_or_cancelled" };
  }

  const schedule = await db.scheduledPost.findUnique({
    where: { id: scheduledPostId },
    include: { post: true, socialAccount: true },
  });

  if (!schedule || !schedule.post || !schedule.socialAccount) {
    return { skipped: true, reason: "missing_records" };
  }

  // Hard safety rule: refuse to publish anything not explicitly in SCHEDULED state (came from APPROVED)
  if (schedule.post.status !== "SCHEDULED") {
    await db.scheduledPost.update({
      where: { id: scheduledPostId },
      data: { status: "CANCELLED", lastError: `Blocked post in status ${schedule.post.status}` },
    });
    return { skipped: true, reason: "post_not_scheduled" };
  }

  const idempotencyKey = `${scheduledPostId}:attempt-${attemptNumber}`;
  const isMockAccount = Boolean(schedule.socialAccount.isMock);

  try {
    await db.contentPost.update({
      where: { id: postId },
      data: { status: "PUBLISHING" },
    });

    const accessToken = isMockAccount
      ? "mock-token"
      : decrypt(schedule.socialAccount.accessTokenEncrypted);

    const adapter = adapterFactory(schedule.post.platform, {
      isMock: isMockAccount,
      publishingMode,
    });

    const result = await adapter.publish({
      caption: schedule.post.caption,
      hashtags: schedule.post.hashtags,
      mediaUrls: schedule.post.mediaUrls,
      accessToken,
      idempotencyKey,
    });

    await db.$transaction(async (tx) => {
      await tx.scheduledPost.update({
        where: { id: scheduledPostId },
        data: { status: "COMPLETED", lastError: null },
      });
      await tx.contentPost.update({
        where: { id: postId },
        data: {
          status: "PUBLISHED",
          publishedAt: new Date(),
          externalPostId: result.externalPostId,
          externalPostUrl: result.externalPostUrl ?? null,
        },
      });
      await tx.publishingLog.create({
        data: {
          postId,
          scheduledPostId,
          socialAccountId: schedule.socialAccountId,
          platform: schedule.post.platform,
          status: "SUCCESS",
          source: result.source,
          idempotencyKey,
          externalPostId: result.externalPostId,
          attemptNumber,
          responseCode: result.responseCode ?? 200,
        },
      });
    });

    return {
      skipped: false,
      status: "PUBLISHED",
      source: result.source,
      externalPostId: result.externalPostId,
    };
  } catch (err) {
    const isRetryable = Boolean(err?.retryable) && attemptNumber < maxAttempts;
    const errorMessage = err?.message || "Unknown publishing error";
    const source = isMockAccount || publishingMode === "mock" ? "MOCK" : "LIVE_API";

    await db.$transaction(async (tx) => {
      await tx.publishingLog.create({
        data: {
          postId,
          scheduledPostId,
          socialAccountId: schedule.socialAccountId,
          platform: schedule.post.platform,
          status: isRetryable ? "RETRYING" : "FAILED",
          source,
          idempotencyKey,
          attemptNumber,
          responseCode: err?.statusCode ?? null,
          errorMessage,
        },
      });
      await tx.scheduledPost.update({
        where: { id: scheduledPostId },
        data: { status: isRetryable ? "QUEUED" : "FAILED", lastError: errorMessage },
      });
      await tx.contentPost.update({
        where: { id: postId },
        data: { status: isRetryable ? "SCHEDULED" : "FAILED" },
      });
    });

    if (isRetryable) {
      // Re-throw so BullMQ triggers exponential backoff retry
      throw err;
    }

    return {
      skipped: false,
      status: "FAILED",
      error: errorMessage,
      retryable: false,
    };
  }
}
