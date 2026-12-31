import { z } from "zod"
import { isValidE164Phone, normalizePhoneNumber } from "@/lib/phone"

export { normalizePhoneNumber, isValidE164Phone }

const NO_CONTROL_CHARS = /^[^\u0000-\u001f\u007f]+$/

export const passwordPolicySchema = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .max(72, "Password cannot exceed 72 characters")
  .regex(
    /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/,
    "Password must contain at least one uppercase letter, one lowercase letter, and one number"
  )

export const emailSchema = z
  .string()
  .trim()
  .min(1, "Email address is required")
  .max(254, "Email address is too long")
  .regex(NO_CONTROL_CHARS, "Email contains invalid characters")
  .email("Enter a valid email address")
  .transform((value) => value.toLowerCase())

export const nameSchema = z
  .string()
  .trim()
  .min(2, "Name must be at least 2 characters")
  .max(100, "Name cannot exceed 100 characters")
  .regex(NO_CONTROL_CHARS, "Name contains invalid characters")

export const phoneSchema = z
  .string()
  .trim()
  .min(1, "Mobile number is required")
  .transform((val) => normalizePhoneNumber(val))
  .refine(
    isValidE164Phone,
    "Enter a valid mobile number (e.g. 01712345678 or +8801712345678)"
  )

export const loginSchema = z.object({
  email: emailSchema,
  password: z
    .string()
    .min(1, "Password is required")
    .max(72, "Password cannot exceed 72 characters"),
  clientType: z.enum(["WEB", "MOBILE"]).optional(),
  deviceName: z.string().trim().max(120).optional(),
})

export const registerSchema = z
  .object({
    name: nameSchema,
    email: emailSchema,
    password: passwordPolicySchema,
    confirmPassword: z.string().min(1, "Please confirm your password"),
  })
  .refine((values) => values.password === values.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  })

/** Backend registration payload (confirmPassword optional for direct REST API clients) */
export const registerApiSchema = z.object({
  name: nameSchema.optional().or(z.literal("")),
  email: emailSchema,
  phone: phoneSchema.optional(),
  password: passwordPolicySchema,
  referralCode: z.string().trim().max(24).optional(),
})

export const forgotPasswordSchema = z.object({
  email: emailSchema,
})

export const resetPasswordSchema = z
  .object({
    token: z
      .string()
      .trim()
      .min(1, "Reset token is required")
      .max(256, "Invalid reset token"),
    password: passwordPolicySchema,
    confirmPassword: z.string().min(1, "Please confirm your password"),
  })
  .refine((values) => values.password === values.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  })

/** Backend reset payload (confirmPassword optional for direct REST API clients) */
export const resetPasswordApiSchema = z.object({
  token: z
    .string()
    .trim()
    .min(1, "Reset token is required")
    .max(256, "Invalid reset token"),
  password: passwordPolicySchema,
})

export const mobileOtpRequestSchema = z.object({
  phone: phoneSchema,
  purpose: z.enum(["AUTH", "REGISTER", "LINK_PHONE", "RECOVERY"]).optional(),
})

export const mobileOtpVerifySchema = z.object({
  phone: phoneSchema,
  otp: z.string().trim().regex(/^\d{6}$/, "OTP must be exactly 6 digits"),
  name: nameSchema.optional().or(z.literal("")),
  targetTrack: z
    .enum(["BCS", "NTRCA", "BANK", "PRIMARY", "GENERAL"])
    .optional(),
  clientType: z.enum(["WEB", "MOBILE"]).optional(),
  deviceName: z.string().trim().max(120).optional(),
})

export const mobileOnboardingSchema = z.object({
  name: nameSchema,
  targetTrack: z
    .enum(["BCS", "NTRCA", "BANK", "PRIMARY", "GENERAL"])
    .optional(),
  categoryId: z.string().trim().min(2).max(60).nullable().optional(),
  email: emailSchema.optional().or(z.literal("")),
  password: passwordPolicySchema.optional().or(z.literal("")),
})

export const linkPhoneRequestSchema = z.object({
  phone: phoneSchema,
})

export const linkPhoneVerifySchema = z.object({
  phone: phoneSchema,
  otp: z.string().trim().regex(/^\d{6}$/, "OTP must be exactly 6 digits"),
})

export const refreshTokenRequestSchema = z.object({
  refreshToken: z.string().trim().min(10).max(2048).optional(),
  clientType: z.enum(["WEB", "MOBILE"]).optional(),
  deviceName: z.string().trim().max(120).optional(),
})

export const logoutRequestSchema = z.object({
  refreshToken: z.string().trim().min(10).max(2048).optional(),
})

export const verifyEmailSchema = z.object({
  email: emailSchema,
  otp: z.string().trim().regex(/^\d{6}$/, "OTP must be exactly 6 digits"),
})

export const resendVerificationSchema = z.object({
  email: emailSchema,
})

export const changePasswordSchema = z
  .object({
    currentPassword: z
      .string()
      .min(1, "Current password is required")
      .max(72, "Password cannot exceed 72 characters"),
    newPassword: passwordPolicySchema,
    confirmNewPassword: z.string().min(1, "Please confirm your new password"),
  })
  .refine((values) => values.newPassword === values.confirmNewPassword, {
    message: "New passwords do not match",
    path: ["confirmNewPassword"],
  })
  .refine((values) => values.newPassword !== values.currentPassword, {
    message: "New password must be different from your current password",
    path: ["newPassword"],
  })

export const setInitialPasswordSchema = z
  .object({
    newPassword: passwordPolicySchema,
    confirmNewPassword: z.string().min(1, "Please confirm your new password"),
  })
  .refine((values) => values.newPassword === values.confirmNewPassword, {
    message: "New passwords do not match",
    path: ["confirmNewPassword"],
  })

export const changePasswordApiSchema = z
  .object({
    currentPassword: z
      .string()
      .max(72, "Password cannot exceed 72 characters")
      .optional(),
    newPassword: passwordPolicySchema,
  })
  .refine(
    (values) =>
      !values.currentPassword || values.newPassword !== values.currentPassword,
    {
      message: "New password must be different from your current password",
      path: ["newPassword"],
    }
  )

export const updateProfileSchema = z.object({
  name: nameSchema.optional(),
  email: emailSchema.optional(),
  targetTrack: z
    .enum(["BCS", "NTRCA", "BANK", "PRIMARY", "GENERAL"])
    .optional(),
  categoryId: z.string().trim().min(2).max(60).nullable().optional(),
})

export const auditLogQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  action: z.string().trim().optional(),
  severity: z.enum(["INFO", "WARN", "CRITICAL"]).optional(),
  userId: z.string().trim().optional(),
  email: z.string().trim().toLowerCase().optional(),
})

export type LoginInput = z.infer<typeof loginSchema>
export type MobileOtpRequestInput = z.infer<typeof mobileOtpRequestSchema>
export type MobileOtpVerifyInput = z.infer<typeof mobileOtpVerifySchema>
export type MobileOnboardingInput = z.infer<typeof mobileOnboardingSchema>
export type LinkPhoneRequestInput = z.infer<typeof linkPhoneRequestSchema>
export type LinkPhoneVerifyInput = z.infer<typeof linkPhoneVerifySchema>
export type RegisterInput = z.infer<typeof registerSchema>
export type RegisterApiInput = z.infer<typeof registerApiSchema>
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>
export type ResetPasswordApiInput = z.infer<typeof resetPasswordApiSchema>
export type VerifyEmailInput = z.infer<typeof verifyEmailSchema>
export type ResendVerificationInput = z.infer<typeof resendVerificationSchema>
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>
export type SetInitialPasswordInput = z.infer<typeof setInitialPasswordSchema>
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>
export type AuditLogQueryInput = z.infer<typeof auditLogQuerySchema>
