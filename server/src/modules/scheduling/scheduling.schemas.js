import { z } from "zod";

const isoWithOffset = z
  .string()
  .datetime({ offset: true, message: "scheduledFor must be an ISO-8601 datetime with timezone offset (e.g. Z)." });

export const scheduleIdParamsSchema = z.object({
  id: z.string().uuid("Schedule id must be a valid UUID."),
});

export const listScheduleQuerySchema = z.object({
  workspaceId: z.string().uuid("workspaceId must be a valid UUID."),
  status: z.enum(["PENDING", "QUEUED", "PROCESSING", "COMPLETED", "FAILED", "CANCELLED"]).optional(),
});

export const createScheduleSchema = z.object({
  postId: z.string().uuid("postId must be a valid UUID."),
  socialAccountId: z.string().uuid("socialAccountId must be a valid UUID."),
  scheduledFor: isoWithOffset,
  timezone: z.string().trim().min(1).max(64).default("UTC"),
});

export const updateScheduleSchema = z.object({
  scheduledFor: isoWithOffset,
  timezone: z.string().trim().min(1).max(64).optional(),
});
