import { Router } from "express";
import { prisma as defaultPrisma } from "../../config/prisma.js";
import { createRequireAuth } from "../../middlewares/auth.js";
import { validate } from "../../middlewares/validate.js";
import { defaultPublishQueueAdapter } from "../../queues/publishQueue.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import {
  createScheduleSchema,
  listScheduleQuerySchema,
  scheduleIdParamsSchema,
  updateScheduleSchema,
} from "./scheduling.schemas.js";
import {
  cancelScheduledPost,
  createScheduledPost,
  listScheduledPosts,
  reschedulePost,
} from "./scheduling.service.js";

export function createSchedulingRouter(
  db = defaultPrisma,
  publishQueue = defaultPublishQueueAdapter
) {
  const router = Router();
  router.use(createRequireAuth(db));

  router.get(
    "/",
    validate({ query: listScheduleQuerySchema }),
    asyncHandler(async (req, res) => {
      const result = await listScheduledPosts(db, req.user.id, req.query);
      res.status(200).json(result);
    })
  );

  router.post(
    "/",
    validate({ body: createScheduleSchema }),
    asyncHandler(async (req, res) => {
      const created = await createScheduledPost(db, publishQueue, req.user.id, req.body);
      res.status(201).json(created);
    })
  );

  router.put(
    "/:id",
    validate({ params: scheduleIdParamsSchema, body: updateScheduleSchema }),
    asyncHandler(async (req, res) => {
      const updated = await reschedulePost(db, publishQueue, req.user.id, req.params.id, req.body);
      res.status(200).json(updated);
    })
  );

  router.delete(
    "/:id",
    validate({ params: scheduleIdParamsSchema }),
    asyncHandler(async (req, res) => {
      await cancelScheduledPost(db, publishQueue, req.user.id, req.params.id);
      res.status(204).send();
    })
  );

  return router;
}
