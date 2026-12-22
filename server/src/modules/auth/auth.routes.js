import { Router } from "express";
import rateLimit from "express-rate-limit";
import { env } from "../../config/env.js";
import { prisma as defaultPrisma } from "../../config/prisma.js";
import { createRequireAuth } from "../../middlewares/auth.js";
import { validate } from "../../middlewares/validate.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { loginSchema, registerSchema } from "./auth.schemas.js";
import { getUserProfile, loginUser, registerUser } from "./auth.service.js";

export function createAuthRouter(db = defaultPrisma) {
  const router = Router();
  const requireAuth = createRequireAuth(db);

  // Stricter rate limit on credential endpoints to mitigate brute-force attacks
  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: env.NODE_ENV === "test" ? 1000 : 25,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      error: {
        code: "rate_limit_exceeded",
        message: "Too many authentication attempts, please try again later.",
      },
    },
  });

  router.post(
    "/register",
    authLimiter,
    validate({ body: registerSchema }),
    asyncHandler(async (req, res) => {
      const result = await registerUser(req.body, db);
      res.status(201).json(result);
    })
  );

  router.post(
    "/login",
    authLimiter,
    validate({ body: loginSchema }),
    asyncHandler(async (req, res) => {
      const result = await loginUser(req.body, db);
      res.status(200).json(result);
    })
  );

  router.post("/logout", (_req, res) => {
    // Stateless JWT logout: client discards token.
    // (In Phase 17 hardening, we can add a Redis token blocklist if instant revocation is needed.)
    res.status(200).json({ message: "Logged out successfully." });
  });

  router.get(
    "/me",
    requireAuth,
    asyncHandler(async (req, res) => {
      const profile = await getUserProfile(req.user.id, db);
      res.status(200).json(profile);
    })
  );

  return router;
}
