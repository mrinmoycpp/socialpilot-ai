import { PrismaClient } from "@prisma/client";
import { env } from "./env.js";

/**
 * Single shared PrismaClient instance across the Express process.
 * Creating multiple instances can exhaust PostgreSQL connection pools.
 */
export const prisma = new PrismaClient({
  log: env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
});

export async function checkDatabaseConnection() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return { ok: true, error: null };
  } catch (err) {
    return { ok: false, error: err?.name || "DatabaseError" };
  }
}

export async function disconnectDatabase() {
  await prisma.$disconnect();
}
