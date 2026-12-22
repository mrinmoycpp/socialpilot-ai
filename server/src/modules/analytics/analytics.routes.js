import { Router } from "express";
import { prisma as defaultPrisma } from "../../config/prisma.js";
import { createRequireAuth } from "../../middlewares/auth.js";
import { validate } from "../../middlewares/validate.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { analyticsQuerySchema } from "./analytics.schemas.js";
import { getOverviewAnalytics, getPlatformAnalytics } from "./analytics.service.js";

export function createAnalyticsRouter(db = defaultPrisma) {
  const router = Router();
  router.use(createRequireAuth(db));

  router.get(
    "/overview",
    validate({ query: analyticsQuerySchema }),
    asyncHandler(async (req, res) => {
      const data = await getOverviewAnalytics(db, req.user.id, req.query.workspaceId);
      res.status(200).json(data);
    })
  );

  router.get(
    "/platforms",
    validate({ query: analyticsQuerySchema }),
    asyncHandler(async (req, res) => {
      const data = await getPlatformAnalytics(db, req.user.id, req.query.workspaceId);
      res.status(200).json(data);
    })
  );

  return router;
}
