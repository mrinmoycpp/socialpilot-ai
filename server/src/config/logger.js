import pino from "pino";
import { env } from "./env.js";

export const logger = pino({
  level: env.NODE_ENV === "test" ? "silent" : env.LOG_LEVEL,
  base: { service: "socialpilot-server", env: env.NODE_ENV },
  redact: {
    paths: [
      "req.headers.authorization",
      "req.headers['x-internal-api-key']",
      "body.password",
      "body.accessToken",
      "body.refreshToken",
    ],
    censor: "[REDACTED]",
  },
});
