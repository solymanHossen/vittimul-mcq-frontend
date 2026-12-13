import "server-only"
import {
  createHash,
  randomBytes,
  randomInt,
  scrypt as scryptCallback,
  timingSafeEqual,
} from "node:crypto"
import { promisify } from "node:util"
import bcrypt from "bcryptjs"

const scrypt = promisify(scryptCallback)
const BCRYPT_COST = 10
const LEGACY_KEY_LENGTH = 64

/**
 * Valid bcryptjs dummy hash used when a user email is not found during login,
 * ensuring constant-time execution to prevent timing-based email enumeration.
 */
export const DUMMY_PASSWORD_HASH =
  "$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy"

/**
 * Hashes a plaintext password using pure-JS bcryptjs (CloudLinux compatible).
 */
export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, BCRYPT_COST)
}

/**
 * Verifies a plaintext password against either a bcryptjs (`$2a$`/`$2b$`/`$2y$`) hash
 * or a legacy `<saltHex>:<derivedKeyHex>` scrypt hash using constant-time checks.
 */
export async function verifyPassword(
  password: string,
  storedHash: string
): Promise<boolean> {
  if (!storedHash) return false

  if (
    storedHash.startsWith("$2a$") ||
    storedHash.startsWith("$2b$") ||
    storedHash.startsWith("$2y$")
  ) {
    try {
      return await bcrypt.compare(password, storedHash)
    } catch {
      return false
    }
  }

  const parts = storedHash.split(":")
  if (parts.length !== 2) return false
  const [salt, keyHex] = parts
  if (!salt || !keyHex) return false

  try {
    const storedKey = Buffer.from(keyHex, "hex")
    const derivedKey = (await scrypt(
      password,
      salt,
      LEGACY_KEY_LENGTH
    )) as Buffer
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
