import dotenv from "dotenv";
import { z } from "zod";

dotenv.config();

const DEFAULT_JWT_SECRET = "change-me-to-a-64-char-random-secret-string";
const DEFAULT_ENCRYPTION_KEY = "0".repeat(64);

const envSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    PORT: z.coerce.number().int().min(1).max(65535).default(5000),
    CLIENT_ORIGIN: z.string().default("http://localhost:5173"),
    LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),

    DATABASE_URL: z
      .string()
      .min(1)
      .default("postgresql://postgres:postgres@localhost:5432/socialpilot_ai"),

    JWT_SECRET: z.string().min(16).default(DEFAULT_JWT_SECRET),
    JWT_EXPIRES_IN: z.string().default("1d"),
    TOKEN_ENCRYPTION_KEY: z
      .string()
      .regex(/^[0-9a-fA-F]{64}$/, "TOKEN_ENCRYPTION_KEY must be 64 hex chars (32 bytes)")
      .default(DEFAULT_ENCRYPTION_KEY),

    REDIS_URL: z.string().default("redis://localhost:6379"),
    CHECK_REDIS_READY: z
      .enum(["true", "false"])
      .optional()
      .transform((val) => val === "true"),

    AI_SERVICE_URL: z.string().url().default("http://localhost:8001"),
    INTERNAL_API_KEY: z.string().min(8).default("change-me-internal-shared-secret"),

    PUBLISHING_MODE: z.enum(["mock", "live"]).default("mock"),
  })
  .superRefine((data, ctx) => {
    if (data.NODE_ENV === "production") {
      if (data.JWT_SECRET === DEFAULT_JWT_SECRET) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["JWT_SECRET"],
          message: "JWT_SECRET must be changed in production.",
        });
      }
      if (data.TOKEN_ENCRYPTION_KEY === DEFAULT_ENCRYPTION_KEY) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["TOKEN_ENCRYPTION_KEY"],
          message: "TOKEN_ENCRYPTION_KEY must be changed in production.",
        });
      }
    }
  });

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error("Invalid environment configuration:", parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = Object.freeze(parsed.data);
export const isProduction = env.NODE_ENV === "production";
