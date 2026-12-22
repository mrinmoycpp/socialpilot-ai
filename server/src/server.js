import { app } from "./app.js";
import { env } from "./config/env.js";
import { logger } from "./config/logger.js";
import { disconnectDatabase } from "./config/prisma.js";

const server = app.listen(env.PORT, () => {
  logger.info(
    { port: env.PORT, env: env.NODE_ENV, publishingMode: env.PUBLISHING_MODE },
    `SocialPilot AI server listening on http://localhost:${env.PORT}`
  );
});

async function shutdown(signal) {
  logger.info({ signal }, "Graceful shutdown initiated");
  server.close(async (closeErr) => {
    if (closeErr) {
      logger.error({ err: closeErr }, "Error while closing HTTP server");
    }
    try {
      await disconnectDatabase();
      logger.info("Database disconnected cleanly");
      process.exit(closeErr ? 1 : 0);
    } catch (dbErr) {
      logger.error({ err: dbErr }, "Error disconnecting database");
      process.exit(1);
    }
  });

  // Force exit if connections hang longer than 10 seconds
  setTimeout(() => {
    logger.error("Forced shutdown after timeout");
    process.exit(1);
  }, 10_000).unref();
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
