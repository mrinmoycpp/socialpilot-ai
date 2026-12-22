import { Router } from "express";
import { aiServiceClient as defaultAiClient } from "../../clients/aiServiceClient.js";
import { prisma as defaultPrisma } from "../../config/prisma.js";
import { createRequireAuth } from "../../middlewares/auth.js";
import { validate } from "../../middlewares/validate.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import {
  approvalFeedbackSchema,
  createContentSchema,
  generateContentSchema,
  listContentQuerySchema,
  postIdParamsSchema,
  regenerateSchema,
  updateContentSchema,
} from "./content.schemas.js";
import {
  approveContentPost,
  createContentPost,
  deleteContentPost,
  generateAndCreateContent,
  getContentPost,
  listContentPosts,
  regenerateContentPost,
  rejectContentPost,
  updateContentPost,
} from "./content.service.js";

export function createContentRouter(db = defaultPrisma, aiClient = defaultAiClient) {
  const router = Router();
  const requireAuth = createRequireAuth(db);

  router.use(requireAuth);

  router.get(
    "/",
    validate({ query: listContentQuerySchema }),
    asyncHandler(async (req, res) => {
      const result = await listContentPosts(db, req.user.id, req.query);
      res.status(200).json(result);
    })
  );

  router.post(
    "/generate",
    validate({ body: generateContentSchema }),
    asyncHandler(async (req, res) => {
      const result = await generateAndCreateContent(
        db,
        aiClient,
        req.user.id,
        req.body,
        req.requestId
      );
      res.status(201).json(result);
    })
  );

  router.post(
    "/",
    validate({ body: createContentSchema }),
    asyncHandler(async (req, res) => {
      const post = await createContentPost(db, req.user.id, req.body);
      res.status(201).json(post);
    })
  );

  router.get(
    "/:id",
    validate({ params: postIdParamsSchema }),
    asyncHandler(async (req, res) => {
      const post = await getContentPost(db, req.user.id, req.params.id);
      res.status(200).json(post);
    })
  );

  router.put(
    "/:id",
    validate({ params: postIdParamsSchema, body: updateContentSchema }),
    asyncHandler(async (req, res) => {
      const post = await updateContentPost(db, req.user.id, req.params.id, req.body);
      res.status(200).json(post);
    })
  );

  router.post(
    "/:id/approve",
    validate({ params: postIdParamsSchema, body: approvalFeedbackSchema }),
    asyncHandler(async (req, res) => {
      const post = await approveContentPost(
        db,
        aiClient,
        req.user.id,
        req.params.id,
        req.body.feedback,
        req.requestId
      );
      res.status(200).json(post);
    })
  );

  router.post(
    "/:id/reject",
    validate({ params: postIdParamsSchema, body: approvalFeedbackSchema }),
    asyncHandler(async (req, res) => {
      const post = await rejectContentPost(db, req.user.id, req.params.id, req.body.feedback);
      res.status(200).json(post);
    })
  );

  router.post(
    "/:id/regenerate",
    validate({ params: postIdParamsSchema, body: regenerateSchema }),
    asyncHandler(async (req, res) => {
      const post = await regenerateContentPost(
        db,
        aiClient,
        req.user.id,
        req.params.id,
        req.body,
        req.requestId
      );
      res.status(200).json(post);
    })
  );

  router.delete(
    "/:id",
    validate({ params: postIdParamsSchema }),
    asyncHandler(async (req, res) => {
      await deleteContentPost(db, req.user.id, req.params.id);
      res.status(204).send();
    })
  );

  return router;
}
