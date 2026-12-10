import { describe, it, expect } from "vitest"
import {
  loginSchema,
  registerSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  verifyEmailSchema,
  changePasswordSchema,
  updateProfileSchema,
} from "@/lib/validators"

describe("Auth Zod Validators", () => {
  it("validates and normalizes login input", () => {
    const res = loginSchema.safeParse({
      email: "  Student@Vittimul.COM ",
      password: "Password123",
    })
    expect(res.success).toBe(true)
    if (res.success) {
      expect(res.data.email).toBe("student@vittimul.com")
    }
  })

  it("rejects invalid login email or empty password", () => {
    expect(
      loginSchema.safeParse({ email: "not-an-email", password: "" }).success
    ).toBe(false)
  })

  it("enforces strong password policy and matching confirmation on register", () => {
    expect(
      registerSchema.safeParse({
        name: "Solyman Hossen",
        email: "solyman@example.com",
        password: "weak",
        confirmPassword: "weak",
      }).success
    ).toBe(false)

    expect(
      registerSchema.safeParse({
        name: "Solyman Hossen",
        email: "solyman@example.com",
        password: "StrongPassword1",
        confirmPassword: "DifferentPassword1",
      }).success
    ).toBe(false)

    expect(
      registerSchema.safeParse({
        name: "Solyman Hossen",
        email: "solyman@example.com",
        password: "StrongPassword1",
        confirmPassword: "StrongPassword1",
      }).success
    ).toBe(true)
  })

  it("validates forgot-password and reset-password schemas", () => {
    expect(
      forgotPasswordSchema.safeParse({ email: "user@example.com" }).success
    ).toBe(true)

    expect(
      resetPasswordSchema.safeParse({
        token: "abc123",
        password: "NewPassword1",
        confirmPassword: "NewPassword1",
      }).success
    ).toBe(true)

    expect(
      resetPasswordSchema.safeParse({
        token: "",
        password: "NewPassword1",
        confirmPassword: "NewPassword1",
      }).success
    ).toBe(false)
  })

  it("validates 6-digit OTP verification", () => {
    expect(
      verifyEmailSchema.safeParse({
        email: "user@example.com",
        otp: "123456",
      }).success
    ).toBe(true)

    expect(
      verifyEmailSchema.safeParse({
        email: "user@example.com",
        otp: "12345",
      }).success
    ).toBe(false)
  })

  it("validates change-password and profile update schemas", () => {
    expect(
      changePasswordSchema.safeParse({
        currentPassword: "OldPassword1",
        newPassword: "NewPassword1",
        confirmNewPassword: "NewPassword1",
      }).success
    ).toBe(true)

    expect(updateProfileSchema.safeParse({ name: "A" }).success).toBe(false)
    expect(
      updateProfileSchema.safeParse({ name: "Solyman Hossen" }).success
    ).toBe(true)
  })
})
