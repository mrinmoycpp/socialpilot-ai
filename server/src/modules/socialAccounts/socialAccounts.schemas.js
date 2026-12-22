import { z } from "zod";
import { platformEnum } from "../content/content.schemas.js";

export const socialAccountIdParamsSchema = z.object({
  id: z.string().uuid("Social account id must be a valid UUID."),
});

export const listSocialAccountsQuerySchema = z.object({
  workspaceId: z.string().uuid("workspaceId must be a valid UUID."),
});

export const connectSocialAccountSchema = z.object({
  workspaceId: z.string().uuid("workspaceId must be a valid UUID."),
  platform: platformEnum,
  accountHandle: z.string().trim().min(1, "Account handle is required.").max(120),
  displayName: z.string().trim().min(1, "Display name is required.").max(150),
  externalAccountId: z.string().trim().min(1, "External account ID is required.").max(255),
  accessToken: z.string().min(1, "Access token is required.").max(4096),
  refreshToken: z.string().min(1).max(4096).optional().nullable(),
  scopes: z.array(z.string().trim().min(1)).max(30).default([]),
  isMock: z.boolean().default(true),
});
