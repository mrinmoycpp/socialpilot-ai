import { buildPublishJobId } from "../../queues/publishQueue.js";
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from "../../utils/errors.js";

const WRITE_ROLES = new Set(["OWNER", "ADMIN", "EDITOR"]);
const MUTABLE_SCHEDULE_STATUSES = new Set(["PENDING", "QUEUED", "FAILED"]);

async function assertMembership(db, workspaceId, userId, { requireWrite = false } = {}) {
  const membership = await db.workspaceMember.findUnique({
    where: { workspaceId_userId: { workspaceId, userId } },
  });
  if (!membership) {
    throw new NotFoundError("Workspace not found.", "workspace_not_found");
  }
  if (requireWrite && !WRITE_ROLES.has(membership.role)) {
    throw new ForbiddenError(
      "You do not have permission to schedule posts in this workspace.",
      "insufficient_role"
    );
  }
  return membership;
}

function parseFutureDate(isoString) {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime()) || date.getTime() <= Date.now()) {
    throw new BadRequestError(
      "scheduledFor must be a valid time in the future.",
      "invalid_schedule_time"
    );
  }
  return date;
}

export async function listScheduledPosts(db, userId, { workspaceId, status }) {
  await assertMembership(db, workspaceId, userId);

  const items = await db.scheduledPost.findMany({
    where: {
      post: { workspaceId },
      ...(status ? { status } : {}),
    },
    include: {
      post: true,
      socialAccount: {
        select: {
          id: true,
          platform: true,
          accountHandle: true,
          displayName: true,
          status: true,
          isMock: true,
        },
      },
    },
    orderBy: { scheduledFor: "asc" },
  });

  return { items, total: items.length };
}

export async function createScheduledPost(db, queue, userId, payload) {
  const post = await db.contentPost.findUnique({ where: { id: payload.postId } });
  if (!post) {
    throw new NotFoundError("Content post not found.", "post_not_found");
  }

  await assertMembership(db, post.workspaceId, userId, { requireWrite: true });

  // Hard invariant: never allow scheduling without explicit human approval
  if (post.status !== "APPROVED") {
    throw new ConflictError(
      `Only APPROVED posts can be scheduled (current status: ${post.status}).`,
      "post_not_approved"
    );
  }

  const account = await db.socialAccount.findUnique({ where: { id: payload.socialAccountId } });
  if (!account || account.workspaceId !== post.workspaceId) {
    throw new NotFoundError("Social account not found.", "social_account_not_found");
  }
  if (account.platform !== post.platform) {
    throw new BadRequestError(
      "Post platform must match the selected social account platform.",
      "platform_mismatch"
    );
  }
  if (account.status !== "ACTIVE") {
    throw new BadRequestError(
      "Selected social account is not active.",
      "social_account_inactive"
    );
  }

  const runAt = parseFutureDate(payload.scheduledFor);

  const scheduled = await db.$transaction(async (tx) => {
    const created = await tx.scheduledPost.create({
      data: {
        postId: post.id,
        socialAccountId: account.id,
        scheduledFor: runAt,
        timezone: payload.timezone,
        status: "QUEUED",
      },
      include: { post: true },
    });
    const expectedJobId = buildPublishJobId(created.id);
    const updatedSchedule = await tx.scheduledPost.update({
      where: { id: created.id },
      data: { bullmqJobId: expectedJobId },
      include: { post: true },
    });
    await tx.contentPost.update({
      where: { id: post.id },
      data: { status: "SCHEDULED" },
    });
    return updatedSchedule;
  });

  await queue.enqueue({
    scheduledPostId: scheduled.id,
    postId: post.id,
    runAt,
  });

  return scheduled;
}

export async function reschedulePost(db, queue, userId, scheduleId, payload) {
  const existing = await db.scheduledPost.findUnique({
    where: { id: scheduleId },
    include: { post: true },
  });
  if (!existing) {
    throw new NotFoundError("Scheduled post not found.", "schedule_not_found");
  }

  await assertMembership(db, existing.post.workspaceId, userId, { requireWrite: true });

  if (!MUTABLE_SCHEDULE_STATUSES.has(existing.status)) {
    throw new ConflictError(
      `Scheduled post in '${existing.status}' status cannot be rescheduled.`,
      "schedule_not_mutable"
    );
  }

  const runAt = parseFutureDate(payload.scheduledFor);
  await queue.remove(existing.bullmqJobId);

  const updated = await db.scheduledPost.update({
    where: { id: scheduleId },
    data: {
      scheduledFor: runAt,
      timezone: payload.timezone || existing.timezone,
      status: "QUEUED",
      lastError: null,
    },
    include: { post: true },
  });

  await queue.enqueue({
    scheduledPostId: updated.id,
    postId: updated.postId,
    runAt,
  });

  return updated;
}

export async function cancelScheduledPost(db, queue, userId, scheduleId) {
  const existing = await db.scheduledPost.findUnique({
    where: { id: scheduleId },
    include: { post: true },
  });
  if (!existing) {
    throw new NotFoundError("Scheduled post not found.", "schedule_not_found");
  }

  await assertMembership(db, existing.post.workspaceId, userId, { requireWrite: true });

  if (!MUTABLE_SCHEDULE_STATUSES.has(existing.status)) {
    throw new ConflictError(
      `Scheduled post in '${existing.status}' status cannot be cancelled.`,
      "schedule_not_mutable"
    );
  }

  await queue.remove(existing.bullmqJobId);

  await db.$transaction(async (tx) => {
    await tx.scheduledPost.update({
      where: { id: scheduleId },
      data: { status: "CANCELLED" },
    });
    await tx.contentPost.update({
      where: { id: existing.postId },
      data: { status: "APPROVED" },
    });
  });
}
