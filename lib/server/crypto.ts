import {
  randomBytes,
  randomInt,
  scrypt as scryptCallback,
  timingSafeEqual,
  createHash,
} from "node:crypto"
import { promisify } from "node:util"

const scrypt = promisify(scryptCallback)
const KEY_LENGTH = 64

/**
 * Precomputed dummy scrypt hash used when a user email is not found during login,
 * ensuring constant-time execution to prevent timing-based email enumeration.
 */
export const DUMMY_PASSWORD_HASH =
  "0123456789abcdef0123456789abcdef:" +
  "a".repeat(KEY_LENGTH * 2)

/**
 * Hashes a plaintext password using Node's native scrypt with a random 16-byte salt.
 * Output format: `<saltHex>:<derivedKeyHex>`
 */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString("hex")
  const derivedKey = (await scrypt(password, salt, KEY_LENGTH)) as Buffer
  return `${salt}:${derivedKey.toString("hex")}`
}

/**
 * Verifies a plaintext password against a stored `<saltHex>:<derivedKeyHex>` hash
 * using constant-time comparison to prevent timing attacks.
 */
export async function verifyPassword(
  password: string,
  storedHash: string
): Promise<boolean> {
  const parts = storedHash.split(":")
  if (parts.length !== 2) return false

  const [salt, keyHex] = parts
  if (!salt || !keyHex) return false

  try {
    const storedKey = Buffer.from(keyHex, "hex")
    const derivedKey = (await scrypt(password, salt, KEY_LENGTH)) as Buffer
    if (storedKey.length !== derivedKey.length) return false
    return timingSafeEqual(storedKey, derivedKey)
  } catch {
    return false
  }
}

/** Constant-time string comparison for hex hashes (OTP/token verification). */
export function safeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  try {
    return timingSafeEqual(Buffer.from(a, "hex"), Buffer.from(b, "hex"))
  } catch {
    return false
  }
}

/** Generates a cryptographically secure URL-safe random token. */
export function generateSecureToken(bytes = 32): string {
  return randomBytes(bytes).toString("base64url")
}

/** Generates a cryptographically secure 6-digit numeric OTP. */
export function generateOtp(): string {
  return String(randomInt(100000, 1000000))
}

/** Computes a deterministic SHA-256 hex digest for storing tokens/OTPs safely at rest. */
export function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex")
}
