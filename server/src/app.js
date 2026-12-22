import cors from "cors";
import express from "express";
import rateLimit from "express-rate-limit";
import helmet from "helmet";
import pinoHttp from "pino-http";
import { env, isProduction } from "./config/env.js";
import { logger } from "./config/logger.js";
import { errorHandler, notFoundHandler } from "./middlewares/errorHandler.js";
import { requestIdMiddleware } from "./middlewares/requestId.js";
import { createAnalyticsRouter } from "./modules/analytics/analytics.routes.js";
import { createAuthRouter } from "./modules/auth/auth.routes.js";
import { createContentRouter } from "./modules/content/content.routes.js";
import { createHealthRouter } from "./modules/health/health.routes.js";
import { createSchedulingRouter } from "./modules/scheduling/scheduling.routes.js";
import { createSocialAccountsRouter } from "./modules/socialAccounts/socialAccounts.routes.js";

export function createApp({ dbCheck, redisCheck, db, aiClient, publishQueue } = {}) {
  const app = express();

  // Behind reverse proxies (Render, Railway, Nginx, Caddy), trust first proxy hop
  // so express-rate-limit and logs reflect real client IPs instead of the proxy IP.
  if (isProduction) {
    app.set("trust proxy", 1);
  }

  // Security headers & CORS allowlist
  const allowedOrigins = env.CLIENT_ORIGIN.split(",").map((origin) => origin.trim());
  app.use(helmet());
  app.use(
    cors({
      origin(origin, callback) {
        // Allow server-to-server / curl requests (no Origin header) and allowlisted origins
        if (!origin || allowedOrigins.includes(origin)) {
          return callback(null, true);
        }
        return callback(null, false);
      },
      credentials: true,
    })
  );

  // Request correlation ID & structured HTTP logging
  app.use(requestIdMiddleware);
  app.use(
    pinoHttp({
      logger,
      genReqId: (req) => req.requestId,
      autoLogging: env.NODE_ENV !== "test",
    })
  );

  // Body parsing with strict size limit to prevent abuse
  app.use(express.json({ limit: "1mb" }));
  app.use(express.urlencoded({ extended: false, limit: "1mb" }));

  // Basic global rate limit for API routes
  const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 300,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      error: {
        code: "rate_limit_exceeded",
        message: "Too many requests, please try again later.",
      },
    },
  });
  app.use("/api", apiLimiter);

  // Root info endpoint
  app.get("/", (_req, res) => {
    res.json({
      service: "SocialPilot AI API",
      status: "running",
      version: "0.1.0",
    });
  });

  // API Routes
  app.use("/api/health", createHealthRouter(dbCheck, redisCheck));
  app.use("/api/auth", (_req, res, next) => {
    res.setHeader("Cache-Control", "no-store");
    next();
  }, createAuthRouter(db));
  app.use("/api/content", createContentRouter(db, aiClient));
  app.use("/api/schedule", createSchedulingRouter(db, publishQueue));
  app.use("/api/social-accounts", createSocialAccountsRouter(db));
  app.use("/api/analytics", createAnalyticsRouter(db));

  // 404 & centralized error handling (must be registered last)
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

export const app = createApp();
