import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { UnauthorizedError } from "./errors.js";

const JWT_ISSUER = "socialpilot-ai";

export function signAccessToken(userId) {
  return jwt.sign(
    {
      sub: userId,
      type: "access",
      jti: crypto.randomUUID(),
    },
    env.JWT_SECRET,
    {
      expiresIn: env.JWT_EXPIRES_IN,
      issuer: JWT_ISSUER,
      algorithm: "HS256",
    }
  );
}

export function verifyAccessToken(token) {
  try {
    const payload = jwt.verify(token, env.JWT_SECRET, {
      issuer: JWT_ISSUER,
      algorithms: ["HS256"],
    });
    if (payload.type !== "access" || typeof payload.sub !== "string") {
      throw new UnauthorizedError("Invalid authentication token.", "invalid_token");
    }
    return payload;
  } catch (err) {
    if (err instanceof UnauthorizedError) throw err;
    if (err?.name === "TokenExpiredError") {
      throw new UnauthorizedError("Token has expired.", "token_expired");
    }
    throw new UnauthorizedError("Invalid authentication token.", "invalid_token");
  }
}
