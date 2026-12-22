import { z } from "zod";

export const analyticsQuerySchema = z.object({
  workspaceId: z.string().uuid("workspaceId must be a valid UUID."),
});
