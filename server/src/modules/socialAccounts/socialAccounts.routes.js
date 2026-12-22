import { Router } from "express";
import { prisma as defaultPrisma } from "../../config/prisma.js";
import { createRequireAuth } from "../../middlewares/auth.js";
import { validate } from "../../middlewares/validate.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import {
  connectSocialAccountSchema,
  listSocialAccountsQuerySchema,
  socialAccountIdParamsSchema,
} from "./socialAccounts.schemas.js";
import {
  connectSocialAccount,
  disconnectSocialAccount,
  listSocialAccounts,
} from "./socialAccounts.service.js";

export function createSocialAccountsRouter(db = defaultPrisma) {
  const router = Router();
  router.use(createRequireAuth(db));

  router.get(
    "/",
    validate({ query: listSocialAccountsQuerySchema }),
    asyncHandler(async (req, res) => {
      const result = await listSocialAccounts(db, req.user.id, req.query.workspaceId);
      res.status(200).json(result);
    })
  );

  router.post(
    "/connect",
    validate({ body: connectSocialAccountSchema }),
    asyncHandler(async (req, res) => {
      const account = await connectSocialAccount(db, req.user.id, req.body);
      res.status(201).json(account);
    })
  );

  router.delete(
    "/:id",
    validate({ params: socialAccountIdParamsSchema }),
    asyncHandler(async (req, res) => {
      await disconnectSocialAccount(db, req.user.id, req.params.id);
      res.status(204).send();
    })
  );

  return router;
}
