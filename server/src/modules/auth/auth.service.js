import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { ConflictError, NotFoundError, UnauthorizedError } from "../../utils/errors.js";
import { signAccessToken } from "../../utils/jwt.js";

const BCRYPT_ROUNDS = 12;

function slugify(name) {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 100);
  return base || "workspace";
}

function toSafeUser(user) {
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    isActive: user.isActive,
    avatarUrl: user.avatarUrl ?? null,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

export async function registerUser({ email, password, fullName, workspaceName }, db) {
  const existing = await db.user.findUnique({ where: { email }, select: { id: true } });
  if (existing) {
    throw new ConflictError(
      "An account with this email already exists.",
      "email_already_registered"
    );
  }

  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  const defaultWorkspaceName = workspaceName || `${fullName}'s Workspace`.slice(0, 120);
  const baseSlug = slugify(defaultWorkspaceName);
  const slug = `${baseSlug}-${crypto.randomBytes(3).toString("hex")}`;

  // Atomic transaction: either BOTH user and default workspace exist, or neither does.
  const { user, workspace } = await db.$transaction(async (tx) => {
    const createdUser = await tx.user.create({
      data: {
        email,
        fullName,
        passwordHash,
        isActive: true,
      },
    });

    const createdWorkspace = await tx.workspace.create({
      data: {
        name: defaultWorkspaceName,
        slug,
        createdById: createdUser.id,
        members: {
          create: {
            userId: createdUser.id,
            role: "OWNER",
          },
        },
      },
    });

    return { user: createdUser, workspace: createdWorkspace };
  });

  const token = signAccessToken(user.id);
  return {
    user: toSafeUser(user),
    defaultWorkspace: {
      id: workspace.id,
      name: workspace.name,
      slug: workspace.slug,
      role: "OWNER",
    },
    token,
  };
}

export async function loginUser({ email, password }, db) {
  const user = await db.user.findUnique({ where: { email } });

  // Use identical error message for missing user vs. wrong password to prevent email enumeration.
  if (!user) {
    throw new UnauthorizedError("Invalid email or password.", "invalid_credentials");
  }

  const passwordMatches = await bcrypt.compare(password, user.passwordHash);
  if (!passwordMatches) {
    throw new UnauthorizedError("Invalid email or password.", "invalid_credentials");
  }

  if (!user.isActive) {
    throw new UnauthorizedError("User account is inactive.", "inactive_user");
  }

  const memberships = await db.workspaceMember.findMany({
    where: { userId: user.id },
    include: { workspace: true },
    orderBy: { createdAt: "asc" },
  });

  const token = signAccessToken(user.id);
  return {
    user: toSafeUser(user),
    workspaces: memberships.map((m) => ({
      id: m.workspace.id,
      name: m.workspace.name,
      slug: m.workspace.slug,
      role: m.role,
    })),
    token,
  };
}

export async function getUserProfile(userId, db) {
  const user = await db.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      email: true,
      fullName: true,
      isActive: true,
      avatarUrl: true,
      createdAt: true,
      updatedAt: true,
      memberships: {
        include: { workspace: true },
        orderBy: { createdAt: "asc" },
      },
    },
  });

  if (!user) {
    throw new NotFoundError("User not found.", "user_not_found");
  }

  return {
    user: toSafeUser(user),
    workspaces: user.memberships.map((m) => ({
      id: m.workspace.id,
      name: m.workspace.name,
      slug: m.workspace.slug,
      role: m.role,
    })),
  };
}
