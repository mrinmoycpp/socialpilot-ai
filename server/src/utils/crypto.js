import crypto from "node:crypto";
import { env } from "../config/env.js";
import { AppError } from "./errors.js";

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 12;

function getKeyBuffer(hexKey = env.TOKEN_ENCRYPTION_KEY) {
  const key = Buffer.from(hexKey, "hex");
  if (key.length !== 32) {
    throw new AppError("Invalid TOKEN_ENCRYPTION_KEY length.", 500, "encryption_config_error");
  }
  return key;
}

/**
 * Encrypts sensitive OAuth tokens using authenticated AES-256-GCM.
 * Stored format: "<iv_hex>:<authTag_hex>:<ciphertext_hex>"
 */
export function encryptToken(plaintext, hexKey = env.TOKEN_ENCRYPTION_KEY) {
  const key = getKeyBuffer(hexKey);
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString("hex")}:${authTag.toString("hex")}:${encrypted.toString("hex")}`;
}

export function decryptToken(payload, hexKey = env.TOKEN_ENCRYPTION_KEY) {
  try {
    const [ivHex, authTagHex, dataHex] = payload.split(":");
    if (!ivHex || !authTagHex || !dataHex) {
      throw new Error("Malformed ciphertext");
    }
    const key = getKeyBuffer(hexKey);
    const decipher = crypto.createDecipheriv(ALGORITHM, key, Buffer.from(ivHex, "hex"));
    decipher.setAuthTag(Buffer.from(authTagHex, "hex"));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(dataHex, "hex")),
      decipher.final(),
    ]);
    return decrypted.toString("utf8");
  } catch {
    throw new AppError("Unable to decrypt stored credential.", 500, "decryption_failed");
  }
}
