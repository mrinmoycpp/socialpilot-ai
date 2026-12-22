import { prisma as defaultPrisma } from "../config/prisma.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { ForbiddenError, NotFoundError, UnauthorizedError } from "../utils/errors.js";
import { verifyAccessToken } from "../utils/jwt.js";

export function createRequireAuth(db = defaultPrisma) {
  return asyncHandler(async (req, _res, next) => {
    const authHeader = req.get("Authorization");
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      throw new UnauthorizedError(
        "Authentication credentials were not provided.",
        "missing_credentials"
      );
    }

    const token = authHeader.slice("Bearer ".length).trim();
    if (!token) {
      throw new UnauthorizedError(
        "Authentication credentials were not provided.",
        "missing_credentials"
      );
    }

    const claims = verifyAccessToken(token);
    const user = await db.user.findUnique({
      where: { id: claims.sub },
      select: {
        id: true,
        email: true,
        fullName: true,
        isActive: true,
        avatarUrl: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    if (!user || !user.isActive) {
      throw new UnauthorizedError("User account is unavailable.", "invalid_token");
    }

    req.user = user;
    next();
  });
}

/**
 * Ensures req.user belongs to req.params.workspaceId with one of allowedRoles.
 * Returns 404 to non-members to prevent leaking existence of other tenants' IDs.
 */
export function createRequireWorkspaceRole(allowedRoles, db = defaultPrisma) {
  const allowedSet = new Set(allowedRoles);

  return asyncHandler(async (req, _res, next) => {
    const workspaceId = req.params.workspaceId;
    if (!req.user) {
      throw new UnauthorizedError("Authentication required.", "unauthorized");
    }

    const membership = await db.workspaceMember.findUnique({
      where: {
        workspaceId_userId: {
          workspaceId,
          userId: req.user.id,
        },
      },
      include: {
        workspace: true,
      },
    });

    if (!membership) {
      throw new NotFoundError("Workspace not found.", "workspace_not_found");
    }

    if (allowedSet.size > 0 && !allowedSet.has(membership.role)) {
      throw new ForbiddenError(
        "You do not have permission to perform this action in this workspace.",
        "insufficient_role"
      );
    }

    req.membership = membership;
    next();
  });
}

export const requireAuth = createRequireAuth();
export const requireWorkspaceRole = (allowedRoles) => createRequireWorkspaceRole(allowedRoles);
