import { createCipheriv, createDecipheriv, createHash, randomBytes } from "crypto";

const ALGO = "aes-256-gcm";

function getKey(): Buffer {
  const secret = process.env.JWT_SECRET || "dev-fallback-secret-please-set-jwt-secret";
  // Derive a 32-byte key deterministically from the JWT secret.
  return createHash("sha256").update(secret).digest();
}

/**
 * Encrypt a UTF-8 string. Output is `iv.tag.ciphertext`, all base64.
 */
export function encryptString(plaintext: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv(ALGO, getKey(), iv);
  const enc = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("base64")}.${tag.toString("base64")}.${enc.toString("base64")}`;
}

/**
 * Reverse of `encryptString`. Returns plaintext UTF-8 string.
 */
export function decryptString(payload: string): string {
  const [ivB64, tagB64, ctB64] = payload.split(".");
  if (!ivB64 || !tagB64 || !ctB64) {
    throw new Error("Invalid encrypted payload format");
  }
  const iv = Buffer.from(ivB64, "base64");
  const tag = Buffer.from(tagB64, "base64");
  const ct = Buffer.from(ctB64, "base64");
  const decipher = createDecipheriv(ALGO, getKey(), iv);
  decipher.setAuthTag(tag);
  const dec = Buffer.concat([decipher.update(ct), decipher.final()]);
  return dec.toString("utf8");
}

/**
 * Returns the last `n` characters of a key — used for UI hints.
 */
export function lastChars(value: string, n = 4): string {
  if (!value) return "";
  return value.slice(-n);
}
