import { NotFoundError } from "../../utils/errors.js";

const PLATFORMS = ["INSTAGRAM", "FACEBOOK", "LINKEDIN", "X"];

async function assertMembership(db, workspaceId, userId) {
  const membership = await db.workspaceMember.findUnique({
    where: { workspaceId_userId: { workspaceId, userId } },
  });
  if (!membership) {
    throw new NotFoundError("Workspace not found.", "workspace_not_found");
  }
}

function summarizeEngagement(rows) {
  return rows.reduce(
    (acc, row) => {
      acc.impressions += row.impressions || 0;
      acc.likes += row.likes || 0;
      acc.comments += row.comments || 0;
      acc.shares += row.shares || 0;
      acc.clicks += row.clicks || 0;
      return acc;
    },
    { impressions: 0, likes: 0, comments: 0, shares: 0, clicks: 0, records: rows.length }
  );
}

export async function getOverviewAnalytics(db, userId, workspaceId) {
  await assertMembership(db, workspaceId, userId);

  const [posts, approvalRows, failedLogsCount, analyticsRows, recentActivities, upcomingScheduled] =
    await Promise.all([
      db.contentPost.findMany({
        where: { workspaceId },
        select: { id: true, status: true, platform: true },
      }),
      db.approvalHistory.findMany({
        where: { post: { workspaceId }, action: { in: ["APPROVED", "REJECTED"] } },
        select: { action: true },
      }),
      db.publishingLog.count({
        where: { post: { workspaceId }, status: "FAILED" },
      }),
      db.analytics.findMany({
        where: { post: { workspaceId } },
        select: {
          source: true,
          impressions: true,
          likes: true,
          comments: true,
          shares: true,
          clicks: true,
        },
      }),
      db.approvalHistory.findMany({
        where: { post: { workspaceId } },
        include: { post: { select: { id: true, topic: true, platform: true } } },
        orderBy: { createdAt: "desc" },
        take: 5,
      }),
      db.scheduledPost.findMany({
        where: { post: { workspaceId }, status: { in: ["PENDING", "QUEUED"] } },
        include: { post: { select: { id: true, topic: true, platform: true } } },
        orderBy: { scheduledFor: "asc" },
        take: 5,
      }),
    ]);

  const counts = {
    totalGenerated: posts.length,
    pendingApprovals: 0,
    scheduledPosts: 0,
    publishedPosts: 0,
    failedPosts: 0,
  };

  for (const post of posts) {
    if (post.status === "PENDING_APPROVAL") counts.pendingApprovals += 1;
    if (post.status === "SCHEDULED") counts.scheduledPosts += 1;
    if (post.status === "PUBLISHED") counts.publishedPosts += 1;
    if (post.status === "FAILED") counts.failedPosts += 1;
  }

  const approvedCount = approvalRows.filter((r) => r.action === "APPROVED").length;
  const rejectedCount = approvalRows.filter((r) => r.action === "REJECTED").length;
  const totalDecisions = approvedCount + rejectedCount;
  const approvalRate =
    totalDecisions > 0 ? Number(((approvedCount / totalDecisions) * 100).toFixed(1)) : null;

  // Never mix synthetic/mock data with real platform API metrics.
  const liveRows = analyticsRows.filter((r) => r.source === "LIVE_API");
  const mockRows = analyticsRows.filter((r) => r.source === "MOCK");

  return {
    counts,
    approvalRate,
    decisions: { approved: approvedCount, rejected: rejectedCount },
    publishingFailures: failedLogsCount,
    engagement: {
      liveApi: summarizeEngagement(liveRows),
      mock: summarizeEngagement(mockRows),
    },
    recentActivities,
    upcomingScheduled,
  };
}

export async function getPlatformAnalytics(db, userId, workspaceId) {
  await assertMembership(db, workspaceId, userId);

  const [posts, analyticsRows] = await Promise.all([
    db.contentPost.findMany({
      where: { workspaceId },
      select: { platform: true, status: true },
    }),
    db.analytics.findMany({
      where: { post: { workspaceId } },
      select: {
        platform: true,
        source: true,
        impressions: true,
        likes: true,
        comments: true,
        shares: true,
        clicks: true,
      },
    }),
  ]);

  const platforms = PLATFORMS.map((platform) => {
    const platformPosts = posts.filter((p) => p.platform === platform);
    const liveRows = analyticsRows.filter((r) => r.platform === platform && r.source === "LIVE_API");
    const mockRows = analyticsRows.filter((r) => r.platform === platform && r.source === "MOCK");

    return {
      platform,
      totalPosts: platformPosts.length,
      publishedPosts: platformPosts.filter((p) => p.status === "PUBLISHED").length,
      failedPosts: platformPosts.filter((p) => p.status === "FAILED").length,
      liveEngagement: summarizeEngagement(liveRows),
      mockEngagement: summarizeEngagement(mockRows),
    };
  });

  return { platforms };
}
