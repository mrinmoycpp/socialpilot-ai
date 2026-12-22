import { z } from "zod";

export const platformEnum = z.enum(["INSTAGRAM", "FACEBOOK", "LINKEDIN", "X"]);

export const postStatusEnum = z.enum([
  "DRAFT",
  "PENDING_APPROVAL",
  "CHANGES_REQUESTED",
  "APPROVED",
  "REJECTED",
  "SCHEDULED",
  "PUBLISHING",
  "PUBLISHED",
  "FAILED",
  "CANCELLED",
]);

export const listContentQuerySchema = z.object({
  workspaceId: z.string().uuid("workspaceId must be a valid UUID."),
  status: postStatusEnum.optional(),
  platform: platformEnum.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  offset: z.coerce.number().int().min(0).default(0),
});

export const postIdParamsSchema = z.object({
  id: z.string().uuid("Post id must be a valid UUID."),
});

export const createContentSchema = z.object({
  workspaceId: z.string().uuid("workspaceId must be a valid UUID."),
  brandId: z.string().uuid().optional().nullable(),
  platform: platformEnum,
  topic: z.string().trim().min(1, "Topic is required.").max(255),
  objective: z.string().trim().max(150).optional().nullable(),
  tone: z.string().trim().max(80).optional().nullable(),
  targetAudience: z.string().trim().max(255).optional().nullable(),
  keywords: z.array(z.string().trim().min(1).max(60)).max(20).default([]),
  caption: z.string().trim().min(1, "Caption is required.").max(5000),
  hashtags: z.array(z.string().trim().min(1).max(80)).max(30).default([]),
  callToAction: z.string().trim().max(255).optional().nullable(),
  alternativeCaptions: z.array(z.string().trim().min(1).max(5000)).max(5).default([]),
  mediaUrls: z.array(z.string().url("Media URL must be valid.")).max(10).default([]),
});

export const generateContentSchema = z.object({
  workspaceId: z.string().uuid("workspaceId must be a valid UUID."),
  brandId: z.string().uuid().optional().nullable(),
  brandName: z.string().trim().min(1, "Brand name is required.").max(120),
  topic: z.string().trim().min(3, "Topic must be at least 3 characters.").max(255),
  targetAudience: z.string().trim().min(2, "Target audience is required.").max(255),
  platform: platformEnum,
  tone: z.string().trim().min(2, "Tone is required.").max(80),
  objective: z.string().trim().min(2, "Objective is required.").max(150),
  keywords: z.array(z.string().trim().min(1).max(60)).max(20).default([]),
});

export const approvalFeedbackSchema = z.object({
  feedback: z.string().trim().max(1000).optional().nullable(),
});

export const regenerateSchema = z.object({
  feedback: z.string().trim().max(1000).optional().nullable(),
  brandName: z.string().trim().min(1).max(120).optional(),
});

export const updateContentSchema = z.object({
  platform: platformEnum.optional(),
  topic: z.string().trim().min(1).max(255).optional(),
  objective: z.string().trim().max(150).optional().nullable(),
  tone: z.string().trim().max(80).optional().nullable(),
  targetAudience: z.string().trim().max(255).optional().nullable(),
  keywords: z.array(z.string().trim().min(1).max(60)).max(20).optional(),
  caption: z.string().trim().min(1).max(5000).optional(),
  hashtags: z.array(z.string().trim().min(1).max(80)).max(30).optional(),
  callToAction: z.string().trim().max(255).optional().nullable(),
  alternativeCaptions: z.array(z.string().trim().min(1).max(5000)).max(5).optional(),
  mediaUrls: z.array(z.string().url("Media URL must be valid.")).max(10).optional(),
});
