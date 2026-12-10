import { describe, it, expect } from "vitest"
import {
  signAccessToken,
  verifyAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} from "@/lib/server/jwt"

describe("JWT Token Service (jose)", () => {
  it("signs and verifies access tokens", async () => {
    const token = await signAccessToken({
      userId: "usr_123",
      email: "student@vittimul.com",
      name: "Student",
      role: "STUDENT",
      isActive: true,
      emailVerified: true,
    })

    const payload = await verifyAccessToken(token)
    expect(payload).not.toBeNull()
    expect(payload?.sub).toBe("usr_123")
    expect(payload?.email).toBe("student@vittimul.com")
    expect(payload?.role).toBe("STUDENT")
    expect(payload?.type).toBe("access")
  })

  it("signs and verifies refresh tokens and rejects cross-token misuse", async () => {
    const refreshToken = await signRefreshToken({
      userId: "usr_123",
      jti: "jti_1",
      familyId: "fam_1",
    })

    const refreshPayload = await verifyRefreshToken(refreshToken)
    expect(refreshPayload).not.toBeNull()
    expect(refreshPayload?.sub).toBe("usr_123")
    expect(refreshPayload?.jti).toBe("jti_1")
    expect(refreshPayload?.familyId).toBe("fam_1")

    // Refresh token must not verify as an access token
    expect(await verifyAccessToken(refreshToken)).toBeNull()
    expect(await verifyAccessToken("invalid.jwt.token")).toBeNull()
  })
})
