import { describe, it, expect } from "vitest"
import {
  hashPassword,
  verifyPassword,
  generateSecureToken,
  generateOtp,
  sha256,
} from "@/lib/server/crypto"

describe("Server Crypto Utilities", () => {
  it("hashes passwords with unique salts and verifies correctly", async () => {
    const hash1 = await hashPassword("SuperSecret123")
    const hash2 = await hashPassword("SuperSecret123")

    expect(hash1).not.toBe(hash2)
    expect(await verifyPassword("SuperSecret123", hash1)).toBe(true)
    expect(await verifyPassword("WrongPassword1", hash1)).toBe(false)
    expect(await verifyPassword("SuperSecret123", "malformed-hash")).toBe(false)
  })

  it("generates cryptographically random tokens and 6-digit OTPs", () => {
    const token1 = generateSecureToken()
    const token2 = generateSecureToken()
    expect(token1).not.toBe(token2)
    expect(token1.length).toBeGreaterThanOrEqual(40)

    const otp = generateOtp()
    expect(otp).toMatch(/^\d{6}$/)
  })

  it("produces deterministic SHA-256 digests", () => {
    expect(sha256("hello")).toBe(sha256("hello"))
    expect(sha256("hello")).not.toBe(sha256("world"))
    expect(sha256("hello")).toHaveLength(64)
  })
})
