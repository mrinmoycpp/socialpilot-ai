import { ConflictError, ForbiddenError, NotFoundError } from "../../utils/errors.js";

const EDITABLE_STATUSES = new Set([
  "DRAFT",
  "PENDING_APPROVAL",
  "CHANGES_REQUESTED",
  "REJECTED",
  "FAILED",
]);

const WRITE_ROLES = new Set(["OWNER", "ADMIN", "EDITOR"]);

async function assertMembership(db, workspaceId, userId, { requireWrite = false } = {}) {
  const membership = await db.workspaceMember.findUnique({
    where: { workspaceId_userId: { workspaceId, userId } },
  });
  if (!membership) {
    throw new NotFoundError("Workspace not found.", "workspace_not_found");
  }
  if (requireWrite && !WRITE_ROLES.has(membership.role)) {
    throw new ForbiddenError(
      "You do not have permission to modify content in this workspace.",
      "insufficient_role"
    );
  }
  return membership;
}

export async function listContentPosts(db, userId, { workspaceId, status, platform, limit, offset }) {
  await assertMembership(db, workspaceId, userId);

  const where = {
    workspaceId,
    ...(status ? { status } : {}),
    ...(platform ? { platform } : {}),
  };

  const [items, total] = await Promise.all([
    db.contentPost.findMany({
      where,
      orderBy: { updatedAt: "desc" },
      take: limit,
      skip: offset,
    }),
    db.contentPost.count({ where }),
  ]);

  return { items, total, limit, offset };
}

export async function getContentPost(db, userId, postId) {
  const post = await db.contentPost.findUnique({
    where: { id: postId },
    include: {
      versions: { orderBy: { versionNumber: "desc" } },
      approvalHistory: { orderBy: { createdAt: "desc" } },
    },
  });

  if (!post) {
    throw new NotFoundError("Content post not found.", "post_not_found");
  }

  await assertMembership(db, post.workspaceId, userId);
  return post;
}

export async function createContentPost(db, userId, payload) {
  await assertMembership(db, payload.workspaceId, userId, { requireWrite: true });

  return db.$transaction(async (tx) => {
    const post = await tx.contentPost.create({
      data: {
        workspaceId: payload.workspaceId,
        brandId: payload.brandId ?? null,
        createdById: userId,
        platform: payload.platform,
        status: "DRAFT",
        topic: payload.topic,
        objective: payload.objective ?? null,
        tone: payload.tone ?? null,
        targetAudience: payload.targetAudience ?? null,
        keywords: payload.keywords,
        caption: payload.caption,
        hashtags: payload.hashtags,
        callToAction: payload.callToAction ?? null,
        alternativeCaptions: payload.alternativeCaptions,
        mediaUrls: payload.mediaUrls,
        currentVersion: 1,
        versions: {
          create: {
            versionNumber: 1,
            caption: payload.caption,
            hashtags: payload.hashtags,
            callToAction: payload.callToAction ?? null,
            source: "HUMAN_EDIT",
            createdById: userId,
          },
        },
      },
      include: {
        versions: { orderBy: { versionNumber: "desc" } },
        approvalHistory: { orderBy: { createdAt: "desc" } },
      },
    });
    return post;
  });
}

export async function updateContentPost(db, userId, postId, payload) {
  const existing = await db.contentPost.findUnique({ where: { id: postId } });
  if (!existing) {
    throw new NotFoundError("Content post not found.", "post_not_found");
  }

  await assertMembership(db, existing.workspaceId, userId, { requireWrite: true });

  if (!EDITABLE_STATUSES.has(existing.status)) {
    throw new ConflictError(
      `Posts in '${existing.status}' status cannot be edited.`,
      "post_not_editable"
    );
  }

  const nextVersion = existing.currentVersion + 1;
  const nextCaption = payload.caption ?? existing.caption;
  const nextHashtags = payload.hashtags ?? existing.hashtags;
  const nextCta = payload.callToAction !== undefined ? payload.callToAction : existing.callToAction;

  return db.$transaction(async (tx) => {
    const updated = await tx.contentPost.update({
      where: { id: postId },
      data: {
        ...payload,
        currentVersion: nextVersion,
        versions: {
          create: {
            versionNumber: nextVersion,
            caption: nextCaption,
            hashtags: nextHashtags,
            callToAction: nextCta,
            source: "HUMAN_EDIT",
            createdById: userId,
          },
        },
        approvalHistory: {
          create: {
            actorId: userId,
            action: "EDITED",
            feedback: `Edited to version ${nextVersion}.`,
          },
        },
      },
      include: {
        versions: { orderBy: { versionNumber: "desc" } },
        approvalHistory: { orderBy: { createdAt: "desc" } },
      },
    });
    return updated;
  });
}

export async function generateAndCreateContent(db, aiClient, userId, payload, requestId) {
  await assertMembership(db, payload.workspaceId, userId, { requireWrite: true });

  const aiRequestPayload = {
    topic: payload.topic,
    brand_name: payload.brandName,
    target_audience: payload.targetAudience,
    platform: payload.platform,
    tone: payload.tone,
    objective: payload.objective,
    keywords: payload.keywords,
  };

  // Prefer the full LangGraph multi-agent workflow (research -> strategy -> generate -> review -> interrupt).
  let generated;
  let workflowMeta = null;
  if (aiClient?.startWorkflow) {
    const wfState = await aiClient.startWorkflow(aiRequestPayload, requestId);
    generated = wfState.generated_content;
    workflowMeta = wfState;
  } else {
    generated = await aiClient.generateContent(aiRequestPayload, requestId);
  }

  // Human-in-the-loop rule: AI-generated content always enters PENDING_APPROVAL, never auto-published.
  const post = await db.$transaction(async (tx) => {
    const createdPost = await tx.contentPost.create({
      data: {
        workspaceId: payload.workspaceId,
        brandId: payload.brandId ?? null,
        createdById: userId,
        platform: payload.platform,
        status: "PENDING_APPROVAL",
        topic: payload.topic,
        objective: payload.objective,
        tone: payload.tone,
        targetAudience: payload.targetAudience,
        keywords: payload.keywords,
        caption: generated.caption,
        hashtags: generated.hashtags || [],
        callToAction: generated.call_to_action || null,
        alternativeCaptions: generated.alternative_captions || [],
        mediaUrls: [],
        currentVersion: 1,
        versions: {
          create: {
            versionNumber: 1,
            caption: generated.caption,
            hashtags: generated.hashtags || [],
            callToAction: generated.call_to_action || null,
            source: "AI",
            createdById: userId,
          },
        },
        approvalHistory: {
          create: {
            actorId: userId,
            action: "SUBMITTED",
            feedback: `Generated by AI (${generated.provider}${generated.is_mock ? " - mock" : ""}).`,
          },
        },
      },
      include: {
        versions: { orderBy: { versionNumber: "desc" } },
        approvalHistory: { orderBy: { createdAt: "desc" } },
      },
    });

    if (workflowMeta?.thread_id && tx.agentExecution) {
      await tx.agentExecution.create({
        data: {
          workspaceId: payload.workspaceId,
          postId: createdPost.id,
          threadId: workflowMeta.thread_id,
          workflowName: "content_pipeline",
          currentNode: workflowMeta.current_node || "human_approval",
          status: workflowMeta.waiting_for_human ? "WAITING_APPROVAL" : "COMPLETED",
          revisionCount: workflowMeta.revision_count ?? 0,
          llmProvider: generated.provider,
          inputPayload: aiRequestPayload,
          outputPayload: generated,
        },
      });
    }

    return createdPost;
  });

  return {
    post,
    contentSuggestions: generated.content_suggestions || [],
    provider: generated.provider,
    isMock: Boolean(generated.is_mock),
    workflowThreadId: workflowMeta?.thread_id ?? null,
  };
}

const APPROVABLE_STATUSES = new Set(["DRAFT", "PENDING_APPROVAL", "CHANGES_REQUESTED", "REJECTED"]);
const REJECTABLE_STATUSES = new Set(["DRAFT", "PENDING_APPROVAL", "CHANGES_REQUESTED", "APPROVED"]);

export async function approveContentPost(db, aiClient, userId, postId, feedback, requestId) {
  const existing = await db.contentPost.findUnique({ where: { id: postId } });
  if (!existing) {
    throw new NotFoundError("Content post not found.", "post_not_found");
  }
  await assertMembership(db, existing.workspaceId, userId, { requireWrite: true });

  if (!APPROVABLE_STATUSES.has(existing.status)) {
    throw new ConflictError(
      `Posts in '${existing.status}' status cannot be approved.`,
      "invalid_status_transition"
    );
  }

  // If a paused LangGraph execution exists for this post, resume it with human approval.
  const waitingExec = db.agentExecution
    ? await db.agentExecution.findFirst({
        where: { postId, status: "WAITING_APPROVAL" },
        orderBy: { startedAt: "desc" },
      })
    : null;

  if (waitingExec && aiClient?.resumeWorkflow) {
    await aiClient.resumeWorkflow(
      waitingExec.threadId,
      { decision: "approved", feedback: feedback ?? null },
      requestId
    );
  }

  return db.$transaction(async (tx) => {
    if (waitingExec && tx.agentExecution) {
      await tx.agentExecution.update({
        where: { id: waitingExec.id },
        data: { status: "COMPLETED", currentNode: "publish", completedAt: new Date() },
      });
    }

    return tx.contentPost.update({
      where: { id: postId },
      data: {
        status: "APPROVED",
        approvalHistory: {
          create: {
            actorId: userId,
            action: "APPROVED",
            feedback: feedback || "Approved by human reviewer.",
          },
        },
      },
      include: {
        versions: { orderBy: { versionNumber: "desc" } },
        approvalHistory: { orderBy: { createdAt: "desc" } },
      },
    });
  });
}

export async function rejectContentPost(db, userId, postId, feedback) {
  const existing = await db.contentPost.findUnique({ where: { id: postId } });
  if (!existing) {
    throw new NotFoundError("Content post not found.", "post_not_found");
  }
  await assertMembership(db, existing.workspaceId, userId, { requireWrite: true });

  if (!REJECTABLE_STATUSES.has(existing.status)) {
    throw new ConflictError(
      `Posts in '${existing.status}' status cannot be rejected.`,
      "invalid_status_transition"
    );
  }

  return db.$transaction(async (tx) => {
    return tx.contentPost.update({
      where: { id: postId },
      data: {
        status: "REJECTED",
        approvalHistory: {
          create: {
            actorId: userId,
            action: "REJECTED",
            feedback: feedback || "Rejected by human reviewer.",
          },
        },
      },
      include: {
        versions: { orderBy: { versionNumber: "desc" } },
        approvalHistory: { orderBy: { createdAt: "desc" } },
      },
    });
  });
}

export async function regenerateContentPost(
  db,
  aiClient,
  userId,
  postId,
  { feedback, brandName } = {},
  requestId
) {
  const existing = await db.contentPost.findUnique({ where: { id: postId } });
  if (!existing) {
    throw new NotFoundError("Content post not found.", "post_not_found");
  }
  await assertMembership(db, existing.workspaceId, userId, { requireWrite: true });

  if (!EDITABLE_STATUSES.has(existing.status)) {
    throw new ConflictError(
      `Posts in '${existing.status}' status cannot be regenerated.`,
      "invalid_status_transition"
    );
  }

  const waitingExec = db.agentExecution
    ? await db.agentExecution.findFirst({
        where: { postId, status: "WAITING_APPROVAL" },
        orderBy: { startedAt: "desc" },
      })
    : null;

  let generated;
  if (waitingExec && aiClient?.resumeWorkflow) {
    const wfState = await aiClient.resumeWorkflow(
      waitingExec.threadId,
      { decision: "regenerate", feedback: feedback ?? null },
      requestId
    );
    generated = wfState.generated_content;
  } else {
    generated = await aiClient.generateContent(
      {
        topic: existing.topic,
        brand_name: brandName || "SocialPilot Brand",
        target_audience: existing.targetAudience || "Target audience",
        platform: existing.platform,
        tone: existing.tone || "Helpful and engaging",
        objective: existing.objective || "Engagement",
        keywords: existing.keywords || [],
        feedback: feedback || "Please produce a sharper alternative draft.",
      },
      requestId
    );
  }

  const nextVersion = existing.currentVersion + 1;
  return db.$transaction(async (tx) => {
    if (waitingExec && tx.agentExecution) {
      await tx.agentExecution.update({
        where: { id: waitingExec.id },
        data: { revisionCount: { increment: 1 }, currentNode: "human_approval" },
      });
    }

    return tx.contentPost.update({
      where: { id: postId },
      data: {
        caption: generated.caption,
        hashtags: generated.hashtags || existing.hashtags,
        callToAction: generated.call_to_action ?? existing.callToAction,
        alternativeCaptions: generated.alternative_captions || existing.alternativeCaptions,
        status: "PENDING_APPROVAL",
        currentVersion: nextVersion,
        versions: {
          create: {
            versionNumber: nextVersion,
            caption: generated.caption,
            hashtags: generated.hashtags || existing.hashtags,
            callToAction: generated.call_to_action ?? existing.callToAction,
            source: "REGENERATED",
            createdById: userId,
          },
        },
        approvalHistory: {
          create: {
            actorId: userId,
            action: "REGENERATION_REQUESTED",
            feedback: feedback || "Requested AI regeneration.",
          },
        },
      },
      include: {
        versions: { orderBy: { versionNumber: "desc" } },
        approvalHistory: { orderBy: { createdAt: "desc" } },
      },
    });
  });
}

export async function deleteContentPost(db, userId, postId) {
  const existing = await db.contentPost.findUnique({ where: { id: postId } });
  if (!existing) {
    throw new NotFoundError("Content post not found.", "post_not_found");
  }

  await assertMembership(db, existing.workspaceId, userId, { requireWrite: true });

  if (existing.status === "PUBLISHING" || existing.status === "PUBLISHED") {
    throw new ConflictError(
      `Posts in '${existing.status}' status cannot be deleted.`,
      "post_not_deletable"
    );
  }

  await db.contentPost.delete({ where: { id: postId } });
}
