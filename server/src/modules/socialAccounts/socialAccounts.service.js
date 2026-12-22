import { encryptToken } from "../../utils/crypto.js";
import { ConflictError, ForbiddenError, NotFoundError } from "../../utils/errors.js";

const ADMIN_ROLES = new Set(["OWNER", "ADMIN"]);

const SAFE_ACCOUNT_SELECT = {
  id: true,
  workspaceId: true,
  platform: true,
  accountHandle: true,
  displayName: true,
  externalAccountId: true,
  status: true,
  scopes: true,
  isMock: true,
  tokenExpiresAt: true,
  lastError: true,
  createdAt: true,
  updatedAt: true,
};

async function assertMembership(db, workspaceId, userId, { requireAdmin = false } = {}) {
  const membership = await db.workspaceMember.findUnique({
    where: { workspaceId_userId: { workspaceId, userId } },
  });
  if (!membership) {
    throw new NotFoundError("Workspace not found.", "workspace_not_found");
  }
  if (requireAdmin && !ADMIN_ROLES.has(membership.role)) {
    throw new ForbiddenError(
      "Only workspace owners and admins can manage connected social accounts.",
      "insufficient_role"
    );
  }
}

export async function listSocialAccounts(db, userId, workspaceId) {
  await assertMembership(db, workspaceId, userId);
  const items = await db.socialAccount.findMany({
    where: { workspaceId },
    select: SAFE_ACCOUNT_SELECT,
    orderBy: { createdAt: "asc" },
  });
  return { items };
}

export async function connectSocialAccount(db, userId, payload) {
  await assertMembership(db, payload.workspaceId, userId, { requireAdmin: true });

  const existing = await db.socialAccount.findUnique({
    where: {
      workspaceId_platform_externalAccountId: {
        workspaceId: payload.workspaceId,
        platform: payload.platform,
        externalAccountId: payload.externalAccountId,
      },
    },
    select: { id: true },
  });

  if (existing) {
    throw new ConflictError(
      "This social account is already connected to the workspace.",
      "social_account_already_connected"
    );
  }

  return db.socialAccount.create({
    data: {
      workspaceId: payload.workspaceId,
      platform: payload.platform,
      accountHandle: payload.accountHandle,
      displayName: payload.displayName,
      externalAccountId: payload.externalAccountId,
      status: "ACTIVE",
      accessTokenEncrypted: encryptToken(payload.accessToken),
      refreshTokenEncrypted: payload.refreshToken ? encryptToken(payload.refreshToken) : null,
      scopes: payload.scopes,
      isMock: payload.isMock,
    },
    select: SAFE_ACCOUNT_SELECT,
  });
}

export async function disconnectSocialAccount(db, userId, accountId) {
  const existing = await db.socialAccount.findUnique({
    where: { id: accountId },
    select: { id: true, workspaceId: true },
  });
  if (!existing) {
    throw new NotFoundError("Social account not found.", "social_account_not_found");
  }
  await assertMembership(db, existing.workspaceId, userId, { requireAdmin: true });
  await db.socialAccount.delete({ where: { id: accountId } });
}
