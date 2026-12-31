import "server-only"
import { randomUUID } from "node:crypto"
import type { SafeUser, SessionClientType, UserRole } from "@/types/auth"
import type { Prisma } from "@/lib/generated/prisma/client"
import type { SmsOtpPurpose } from "./sms-service"
import { prisma } from "./prisma"
import { hashPassword } from "./crypto"
import {
  buildSyntheticMobileEmail,
  isSyntheticMobileEmail,
  normalizePhoneNumber,
} from "@/lib/phone"

export type AuditSeverity = "INFO" | "WARN" | "CRITICAL"

export type AuditAction =
  | "AUTH_REGISTER"
  | "AUTH_LOGIN_SUCCESS"
  | "AUTH_LOGIN_FAILED"
  | "AUTH_LOGIN_LOCKED"
  | "AUTH_LOGOUT"
  | "AUTH_LOGOUT_ALL"
  | "AUTH_REFRESH_SUCCESS"
  | "AUTH_REFRESH_REUSE_DETECTED"
  | "AUTH_EMAIL_VERIFIED"
  | "AUTH_EMAIL_VERIFY_FAILED"
  | "AUTH_OTP_RESENT"
  | "AUTH_MOBILE_OTP_REQUESTED"
  | "AUTH_MOBILE_OTP_SUCCESS"
  | "AUTH_MOBILE_OTP_FAILED"
  | "AUTH_MOBILE_SIGNUP"
  | "AUTH_ONBOARDING_COMPLETED"
  | "AUTH_PHONE_LINK_REQUESTED"
  | "AUTH_PHONE_LINKED"
  | "AUTH_SESSION_REVOKED"
  | "AUTH_PASSWORD_RESET_REQUESTED"
  | "AUTH_PASSWORD_RESET_SUCCESS"
  | "AUTH_PASSWORD_RESET_FAILED"
  | "AUTH_PASSWORD_CHANGED"
  | "AUTH_PASSWORD_CHANGE_FAILED"
  | "AUTH_PROFILE_UPDATED"
  | "AUTH_UNAUTHORIZED_ACCESS"
  | "AUTH_FORBIDDEN_ACCESS"
  | "AUTH_RATE_LIMITED"
  | "ADMIN_CATEGORY_CREATED"
  | "ADMIN_CATEGORY_UPDATED"
  | "ADMIN_CATEGORY_DELETED"
  | "ADMIN_SUBJECT_CREATED"
  | "ADMIN_TOPIC_CREATED"
  | "ADMIN_VIDEO_CREATED"
  | "ADMIN_QUESTION_DRAFT_CREATED"
  | "ADMIN_QUESTION_PUBLISHED"
  | "ADMIN_QUESTION_ARCHIVED"
  | "ADMIN_QB_FOLDER_CREATED"
  | "ADMIN_QB_PAPER_CREATED"
  | "ADMIN_EXAM_CREATED"
  | "ADMIN_EXAM_VIDEO_UPDATED"
  | "ADMIN_EXAM_ARCHIVED"
  | "ADMIN_EXAM_RESTORED"
  | "ADMIN_EXAM_BULK_ARCHIVED"
  | "ADMIN_EXAM_AUTO_ARCHIVED"
  | "ADMIN_USER_UPDATED"
  | "BILLING_ORDER_CREATED"
  | "BILLING_PLAN_ACTIVATED"
  | "BILLING_SUBSCRIPTION_CANCELLED"
  | "BILLING_WEBHOOK_PROCESSED"
  | "BILLING_WEBHOOK_REJECTED"
  | "ADMIN_PLAN_CREATED"
  | "ADMIN_PLAN_UPDATED"
  | "ADMIN_COUPON_CREATED"
  | "ADMIN_COUPON_UPDATED"
  | "ADMIN_PAYMENT_APPROVED"
  | "ADMIN_PAYMENT_REJECTED"
  | "ADMIN_PAYMENT_REFUNDED"
  | "ADMIN_SUBSCRIPTION_GRANTED"
  | (string & {})

export interface StoredAuditLog {
  id: string
  timestamp: string
  action: AuditAction
  severity: AuditSeverity
  actorUserId: string | null
  actorEmail: string | null
  ip: string
  userAgent: string
  metadata: Record<string, unknown>
}

export interface StoredUser {
  id: string
  email: string
  phone?: string | null
  phoneVerifiedAt?: string | null
  hasPassword: boolean
  onboardingCompleted: boolean
  profileCompletedAt?: string | null
  targetTrack: "BCS" | "NTRCA" | "BANK" | "PRIMARY" | "GENERAL"
  categoryId?: string | null
  studentCode?: string | null
  referralCode?: string | null
  name: string | null
  passwordHash: string
  role: UserRole
  isActive: boolean
  emailVerified: boolean
  tokenVersion: number
  failedLoginAttempts: number
  lockedUntil: string | null
  createdAt: string
  updatedAt: string
}

export interface StoredRefreshToken {
  id: string
  jti: string
  familyId: string
  userId: string
  clientType: SessionClientType
  deviceName: string | null
  userAgent: string | null
  ipHash: string | null
  replacedByJti: string | null
  lastUsedAt: string | null
  expiresAt: string
  revokedAt: string | null
  createdAt: string
}

export interface StoredPhoneOtpChallenge {
  id: string
  phone: string
  purpose: SmsOtpPurpose
  otpHash: string
  otpSalt: string
  failedAttempts: number
  maxAttempts: number
  ipHash: string | null
  resendAvailableAt: string
  expiresAt: string
  consumedAt: string | null
  userId: string | null
  createdAt: string
}

export interface StoredVerificationOtp {
  id: string
  email: string
  otpHash: string
  expiresAt: string
  usedAt: string | null
  attempts: number
  createdAt: string
}

export interface StoredPasswordResetToken {
  id: string
  userId: string
  tokenHash: string
  expiresAt: string
  usedAt: string | null
  createdAt: string
}

export interface StoredMobileLoginOtp {
  id: string
  userId: string
  otpHash: string
  expiresAt: string
  consumedAt: string | null
  failedAttempts: number
  createdAt: string
}

interface MemoryState {
  users: StoredUser[]
  refreshTokens: StoredRefreshToken[]
  verificationOtps: StoredVerificationOtp[]
  mobileLoginOtps: StoredMobileLoginOtp[]
  phoneOtpChallenges: StoredPhoneOtpChallenge[]
  passwordResetTokens: StoredPasswordResetToken[]
  auditLogs: StoredAuditLog[]
}

const MAX_MEMORY_AUDIT_LOGS = 5000

function isMemoryTestMode(): boolean {
  return (
    (process.env.NODE_ENV === "test" || Boolean(process.env.VITEST)) &&
    process.env.USE_PRISMA_IN_TESTS !== "true"
  )
}

const globalForMem = globalThis as unknown as {
  __vittimulMemoryState?: MemoryState
  __vittimulMemoryReady?: Promise<void>
}

function createEmptyMemoryState(): MemoryState {
  return {
    users: [],
    refreshTokens: [],
    verificationOtps: [],
    mobileLoginOtps: [],
    phoneOtpChallenges: [],
    passwordResetTokens: [],
    auditLogs: [],
  }
}

async function seedMemoryUsers(state: MemoryState): Promise<void> {
  if (state.users.length > 0) return
  const now = new Date().toISOString()
  const [studentHash, adminHash] = await Promise.all([
    hashPassword("Student123!"),
    hashPassword("Admin123!"),
  ])

  state.users.push(
    {
      id: "usr_demo_student",
      email: "student@vittimul.com",
      phone: "+8801700000001",
      phoneVerifiedAt: now,
      hasPassword: true,
      onboardingCompleted: true,
      profileCompletedAt: now,
      targetTrack: "BCS",
      categoryId: null,
      name: "Demo Aspirant",
      passwordHash: studentHash,
      role: "STUDENT",
      isActive: true,
      emailVerified: true,
      tokenVersion: 0,
      failedLoginAttempts: 0,
      lockedUntil: null,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "usr_demo_admin",
      email: "admin@vittimul.com",
      phone: "+8801700000002",
      phoneVerifiedAt: now,
      hasPassword: true,
      onboardingCompleted: true,
      profileCompletedAt: now,
      targetTrack: "BCS",
      categoryId: null,
      name: "System Administrator",
      passwordHash: adminHash,
      role: "ADMIN",
      isActive: true,
      emailVerified: true,
      tokenVersion: 0,
      failedLoginAttempts: 0,
      lockedUntil: null,
      createdAt: now,
      updatedAt: now,
    }
  )
}

async function ensureMemory(): Promise<MemoryState> {
  if (!globalForMem.__vittimulMemoryReady) {
    globalForMem.__vittimulMemoryReady = (async () => {
      const state = createEmptyMemoryState()
      await seedMemoryUsers(state)
      globalForMem.__vittimulMemoryState = state
    })()
  }
  await globalForMem.__vittimulMemoryReady
  return globalForMem.__vittimulMemoryState!
}

function mapPrismaUser(u: {
  id: string
  email: string
  phone?: string | null
  phoneVerifiedAt?: Date | null
  hasPassword?: boolean
  onboardingCompleted?: boolean
  profileCompletedAt?: Date | null
  targetTrack?: "BCS" | "NTRCA" | "BANK" | "PRIMARY" | "GENERAL"
  categoryId?: string | null
  studentCode?: string | null
  referralCode?: string | null
  name: string | null
  passwordHash: string
  role: UserRole
  isActive: boolean
  emailVerified: boolean
  tokenVersion: number
  failedLoginAttempts: number
  lockedUntil: Date | null
  createdAt: Date
  updatedAt: Date
}): StoredUser {
  return {
    id: u.id,
    email: u.email,
    phone: u.phone ?? null,
    phoneVerifiedAt: u.phoneVerifiedAt ? u.phoneVerifiedAt.toISOString() : null,
    hasPassword: u.hasPassword ?? true,
    onboardingCompleted: u.onboardingCompleted ?? true,
    profileCompletedAt: u.profileCompletedAt
      ? u.profileCompletedAt.toISOString()
      : null,
    targetTrack: u.targetTrack ?? "BCS",
    categoryId: u.categoryId ?? null,
    studentCode: u.studentCode ?? null,
    referralCode: u.referralCode ?? null,
    name: u.name,
    passwordHash: u.passwordHash,
    role: u.role,
    isActive: u.isActive,
    emailVerified: u.emailVerified,
    tokenVersion: u.tokenVersion,
    failedLoginAttempts: u.failedLoginAttempts,
    lockedUntil: u.lockedUntil ? u.lockedUntil.toISOString() : null,
    createdAt: u.createdAt.toISOString(),
    updatedAt: u.updatedAt.toISOString(),
  }
}

export function toSafeUser(user: StoredUser): SafeUser {
  return {
    id: user.id,
    email: user.email,
    phone: user.phone ?? null,
    phoneVerified: Boolean(user.phoneVerifiedAt),
    phoneVerifiedAt: user.phoneVerifiedAt ?? null,
    hasPassword: user.hasPassword,
    onboardingCompleted: user.onboardingCompleted,
    isSyntheticEmail: isSyntheticMobileEmail(user.email),
    targetTrack: user.targetTrack,
    categoryId: user.categoryId ?? null,
    studentCode: user.studentCode ?? null,
    referralCode: user.referralCode ?? null,
    name: user.name,
    role: user.role,
    isActive: user.isActive,
    emailVerified: user.emailVerified,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  }
}

export const db = {
  /** Verifies live database connectivity (SELECT 1 in Prisma MySQL mode). */
  async ping(): Promise<boolean> {
    if (isMemoryTestMode()) return true
    try {
      await prisma.$queryRaw`SELECT 1`
      return true
    } catch {
      return false
    }
  },

  /** Resets the in-memory test store (used in automated Vitest runs). */
  async reset(options?: { seed?: boolean }): Promise<void> {
    const state = createEmptyMemoryState()
    if (options?.seed !== false) {
      await seedMemoryUsers(state)
    }
    globalForMem.__vittimulMemoryState = state
    globalForMem.__vittimulMemoryReady = Promise.resolve()
  },

  users: {
    async findByEmail(email: string): Promise<StoredUser | null> {
      const normalized = email.trim().toLowerCase()
      if (isMemoryTestMode()) {
        const state = await ensureMemory()
        return state.users.find((u) => u.email === normalized) ?? null
      }
      const user = await prisma.user.findFirst({
        where: { email: normalized, deletedAt: null },
      })
      return user ? mapPrismaUser(user) : null
    },

    async findByPhone(phone: string): Promise<StoredUser | null> {
      const normalized = normalizePhoneNumber(phone)
      if (!normalized) return null
      if (isMemoryTestMode()) {
        const state = await ensureMemory()
        return state.users.find((u) => u.phone === normalized) ?? null
      }
      const user = await prisma.user.findFirst({
        where: { phone: normalized, deletedAt: null },
      })
      return user ? mapPrismaUser(user) : null
    },

    async findById(id: string): Promise<StoredUser | null> {
      if (isMemoryTestMode()) {
        const state = await ensureMemory()
        return state.users.find((u) => u.id === id) ?? null
      }
      const user = await prisma.user.findFirst({
        where: { id, deletedAt: null },
      })
      return user ? mapPrismaUser(user) : null
    },

    async create(input: {
      email: string
      phone?: string | null
      phoneVerifiedAt?: Date | null
      hasPassword?: boolean
      onboardingCompleted?: boolean
      profileCompletedAt?: Date | null
      targetTrack?: StoredUser["targetTrack"]
      categoryId?: string | null
      name: string | null
      passwordHash: string
      role?: UserRole
      isActive?: boolean
      emailVerified?: boolean
      referredById?: string | null
    }): Promise<StoredUser> {
      const normalized = input.email.trim().toLowerCase()
      const normalizedPhone = input.phone
        ? normalizePhoneNumber(input.phone)
        : null
      if (isMemoryTestMode()) {
        const state = await ensureMemory()
        const now = new Date().toISOString()
        const user: StoredUser = {
          id: `usr_${randomUUID()}`,
          email: normalized,
          phone: normalizedPhone,
          phoneVerifiedAt: input.phoneVerifiedAt
            ? input.phoneVerifiedAt.toISOString()
            : null,
          hasPassword: input.hasPassword ?? true,
          onboardingCompleted: input.onboardingCompleted ?? true,
          profileCompletedAt: input.profileCompletedAt
            ? input.profileCompletedAt.toISOString()
            : null,
          targetTrack: input.targetTrack ?? "BCS",
          categoryId: input.categoryId ?? null,
          name: input.name,
          passwordHash: input.passwordHash,
          role: input.role ?? "STUDENT",
          isActive: input.isActive ?? true,
          emailVerified: input.emailVerified ?? false,
          tokenVersion: 0,
          failedLoginAttempts: 0,
          lockedUntil: null,
          createdAt: now,
          updatedAt: now,
        }
        state.users.push(user)
        return user
      }

      const created = await prisma.user.create({
        data: {
          email: normalized,
          phone: normalizedPhone,
          phoneVerifiedAt: input.phoneVerifiedAt ?? null,
          hasPassword: input.hasPassword ?? true,
          onboardingCompleted: input.onboardingCompleted ?? true,
          profileCompletedAt: input.profileCompletedAt ?? null,
          targetTrack: input.targetTrack ?? "BCS",
          categoryId: input.categoryId ?? null,
          name: input.name,
          passwordHash: input.passwordHash,
          role: input.role ?? "STUDENT",
          isActive: input.isActive ?? true,
          emailVerified: input.emailVerified ?? false,
          ...(input.referredById ? { referredById: input.referredById } : {}),
        },
      })
      return mapPrismaUser(created)
    },

    async findIdByReferralCode(code: string): Promise<string | null> {
      const normalized = code.trim().toUpperCase()
      if (!normalized) return null
      if (isMemoryTestMode()) {
        const state = await ensureMemory()
        const match = state.users.find(
          (u) =>
            u.id.slice(-8).toUpperCase() ===
            normalized.replace(/^REF-/, "")
        )
        return match?.id ?? null
      }
      const row = await prisma.user.findUnique({
        where: { referralCode: normalized },
        select: { id: true },
      })
      return row?.id ?? null
    },

    async createOrFindByPhone(input: {
      phone: string
      passwordHash: string
      name?: string | null
      targetTrack?: StoredUser["targetTrack"]
    }): Promise<{ user: StoredUser; created: boolean }> {
      const normalizedPhone = normalizePhoneNumber(input.phone)
      const existing = await this.findByPhone(normalizedPhone)
      if (existing) {
        if (!existing.phoneVerifiedAt) {
          const verified = await this.update(existing.id, {
            phoneVerifiedAt: new Date().toISOString(),
          })
          return { user: verified ?? existing, created: false }
        }
        return { user: existing, created: false }
      }

      const providedName = input.name?.trim() || null
      const digits = normalizedPhone.replace(/\D/g, "")
      const syntheticEmail = buildSyntheticMobileEmail(normalizedPhone)
      const now = new Date()

      try {
        const user = await this.create({
          email: syntheticEmail,
          phone: normalizedPhone,
          phoneVerifiedAt: now,
          hasPassword: false,
          onboardingCompleted: Boolean(providedName),
          profileCompletedAt: providedName ? now : null,
          targetTrack: input.targetTrack ?? "BCS",
          name: providedName ?? `Aspirant ${digits.slice(-4)}`,
          passwordHash: input.passwordHash,
          role: "STUDENT",
          isActive: true,
          emailVerified: true,
        })
        return { user, created: true }
      } catch (err) {
        const prismaErr = err as { code?: string }
        if (prismaErr?.code === "P2002") {
          const raced = await this.findByPhone(normalizedPhone)
          if (raced) return { user: raced, created: false }
        }
        throw err
      }
    },

    async update(
      id: string,
      patch: Partial<
        Pick<
          StoredUser,
          | "name"
          | "email"
          | "phone"
          | "phoneVerifiedAt"
          | "passwordHash"
          | "hasPassword"
          | "onboardingCompleted"
          | "profileCompletedAt"
          | "targetTrack"
          | "categoryId"
          | "role"
          | "isActive"
          | "emailVerified"
          | "tokenVersion"
          | "failedLoginAttempts"
          | "lockedUntil"
        >
      >
    ): Promise<StoredUser | null> {
      if (isMemoryTestMode()) {
        const state = await ensureMemory()
        const user = state.users.find((u) => u.id === id)
        if (!user) return null
        Object.assign(user, patch, { updatedAt: new Date().toISOString() })
        return user
      }

      try {
        const updated = await prisma.user.update({
          where: { id },
          data: {
            ...(patch.name !== undefined ? { name: patch.name } : {}),
            ...(patch.email !== undefined
              ? { email: patch.email.trim().toLowerCase() }
              : {}),
            ...(patch.phone !== undefined
              ? {
                  phone: patch.phone ? normalizePhoneNumber(patch.phone) : null,
                }
              : {}),
            ...(patch.phoneVerifiedAt !== undefined
              ? {
                  phoneVerifiedAt: patch.phoneVerifiedAt
                    ? new Date(patch.phoneVerifiedAt)
                    : null,
                }
              : {}),
            ...(patch.passwordHash !== undefined
              ? { passwordHash: patch.passwordHash }
              : {}),
            ...(patch.hasPassword !== undefined
              ? { hasPassword: patch.hasPassword }
              : {}),
            ...(patch.onboardingCompleted !== undefined
              ? { onboardingCompleted: patch.onboardingCompleted }
              : {}),
            ...(patch.profileCompletedAt !== undefined
              ? {
                  profileCompletedAt: patch.profileCompletedAt
                    ? new Date(patch.profileCompletedAt)
                    : null,
                }
              : {}),
            ...(patch.targetTrack !== undefined
              ? { targetTrack: patch.targetTrack }
              : {}),
            ...(patch.categoryId !== undefined
              ? { categoryId: patch.categoryId }
              : {}),
            ...(patch.role !== undefined ? { role: patch.role } : {}),
            ...(patch.isActive !== undefined ? { isActive: patch.isActive } : {}),
            ...(patch.emailVerified !== undefined
              ? { emailVerified: patch.emailVerified }
              : {}),
            ...(patch.tokenVersion !== undefined
              ? { tokenVersion: patch.tokenVersion }
              : {}),
            ...(patch.failedLoginAttempts !== undefined
              ? { failedLoginAttempts: patch.failedLoginAttempts }
              : {}),
            ...(patch.lockedUntil !== undefined
              ? {
                  lockedUntil: patch.lockedUntil
                    ? new Date(patch.lockedUntil)
                    : null,
                }
              : {}),
          },
        })
        return mapPrismaUser(updated)
      } catch {
        return null
      }
    },

    async incrementTokenVersion(id: string): Promise<number> {
      if (isMemoryTestMode()) {
        const state = await ensureMemory()
        const user = state.users.find((u) => u.id === id)
        if (!user) return 0
        user.tokenVersion += 1
        user.updatedAt = new Date().toISOString()
        return user.tokenVersion
      }

      const updated = await prisma.user.update({
        where: { id },
        data: { tokenVersion: { increment: 1 } },
        select: { tokenVersion: true },
      })
      return updated.tokenVersion
    },

    async recordFailedLogin(
      id: string,
      maxAttempts: number,
      lockoutMs: number
    ): Promise<{ failedAttempts: number; locked: boolean }> {
      const nowMs = Date.now()
      if (isMemoryTestMode()) {
        const state = await ensureMemory()
        const user = state.users.find((u) => u.id === id)
        if (!user) return { failedAttempts: 0, locked: false }
        // Reset counter if an old lockout window has already expired
        if (user.lockedUntil && new Date(user.lockedUntil).getTime() <= nowMs) {
          user.failedLoginAttempts = 0
          user.lockedUntil = null
        }
        user.failedLoginAttempts += 1
        const locked = user.failedLoginAttempts >= maxAttempts
        if (locked) {
          user.lockedUntil = new Date(nowMs + lockoutMs).toISOString()
        }
        user.updatedAt = new Date().toISOString()
        return { failedAttempts: user.failedLoginAttempts, locked }
      }

      return prisma.$transaction(async (tx) => {
        const rows = await tx.$queryRaw<
          Array<{ failedLoginAttempts: number; lockedUntil: Date | null }>
        >`SELECT failedLoginAttempts, lockedUntil FROM users WHERE id = ${id} FOR UPDATE`
        const current = rows[0]
        if (!current) return { failedAttempts: 0, locked: false }

        const expiredLock =
          current.lockedUntil && current.lockedUntil.getTime() <= nowMs
        const nextAttempts = expiredLock
          ? 1
          : current.failedLoginAttempts + 1
        const locked = nextAttempts >= maxAttempts

        await tx.user.update({
          where: { id },
          data: {
            failedLoginAttempts: nextAttempts,
            lockedUntil: locked ? new Date(nowMs + lockoutMs) : null,
          },
        })
        return { failedAttempts: nextAttempts, locked }
      })
    },
  },

  refreshTokens: {
    async hasActiveFamily(userId: string, familyId: string): Promise<boolean> {
      const now = new Date()
      if (isMemoryTestMode()) {
        const state = await ensureMemory()
        return state.refreshTokens.some(
          (token) =>
            token.userId === userId &&
            token.familyId === familyId &&
            !token.revokedAt &&
            new Date(token.expiresAt) > now
        )
      }
      return Boolean(
        await prisma.refreshToken.findFirst({
          where: { userId, familyId, revokedAt: null, expiresAt: { gt: now } },
          select: { id: true },
        })
      )
    },
    async create(input: {
      jti: string
      familyId: string
      userId: string
      expiresAt: Date
      clientType?: SessionClientType
      deviceName?: string | null
      userAgent?: string | null
      ipHash?: string | null
    }): Promise<StoredRefreshToken> {
      const now = new Date()
      const clientType: SessionClientType = input.clientType ?? "WEB"
      if (isMemoryTestMode()) {
        const state = await ensureMemory()
        const record: StoredRefreshToken = {
          id: `rt_${randomUUID()}`,
          jti: input.jti,
          familyId: input.familyId,
          userId: input.userId,
          clientType,
          deviceName: input.deviceName ?? null,
          userAgent: input.userAgent ?? null,
          ipHash: input.ipHash ?? null,
          replacedByJti: null,
          lastUsedAt: now.toISOString(),
          expiresAt: input.expiresAt.toISOString(),
          revokedAt: null,
          createdAt: now.toISOString(),
        }
        state.refreshTokens.push(record)
        return record
      }

      const created = await prisma.refreshToken.create({
        data: {
          jti: input.jti,
          familyId: input.familyId,
          userId: input.userId,
          clientType,
          deviceName: input.deviceName ?? null,
          userAgent: input.userAgent ?? null,
          ipHash: input.ipHash ?? null,
          lastUsedAt: now,
          expiresAt: input.expiresAt,
        },
      })
      return {
        id: created.id,
        jti: created.jti,
        familyId: created.familyId,
        userId: created.userId,
        clientType: (created.clientType === "MOBILE" ? "MOBILE" : "WEB"),
        deviceName: created.deviceName,
        userAgent: created.userAgent,
        ipHash: created.ipHash,
        replacedByJti: created.replacedByJti,
        lastUsedAt: created.lastUsedAt ? created.lastUsedAt.toISOString() : null,
        expiresAt: created.expiresAt.toISOString(),
        revokedAt: created.revokedAt ? created.revokedAt.toISOString() : null,
        createdAt: created.createdAt.toISOString(),
      }
    },

    async findByJti(jti: string): Promise<StoredRefreshToken | null> {
      if (isMemoryTestMode()) {
        const state = await ensureMemory()
        return state.refreshTokens.find((t) => t.jti === jti) ?? null
      }

      const found = await prisma.refreshToken.findUnique({ where: { jti } })
      if (!found) return null
      return {
        id: found.id,
        jti: found.jti,
        familyId: found.familyId,
        userId: found.userId,
        clientType: (found.clientType === "MOBILE" ? "MOBILE" : "WEB"),
        deviceName: found.deviceName,
        userAgent: found.userAgent,
        ipHash: found.ipHash,
        replacedByJti: found.replacedByJti,
        lastUsedAt: found.lastUsedAt ? found.lastUsedAt.toISOString() : null,
        expiresAt: found.expiresAt.toISOString(),
        revokedAt: found.revokedAt ? found.revokedAt.toISOString() : null,
        createdAt: found.createdAt.toISOString(),
      }
    },

    async revokeByJti(jti: string): Promise<void> {
      if (isMemoryTestMode()) {
        const state = await ensureMemory()
        const token = state.refreshTokens.find((t) => t.jti === jti)
        if (token && !token.revokedAt) {
          token.revokedAt = new Date().toISOString()
        }
        return
      }

      await prisma.refreshToken.updateMany({
        where: { jti, revokedAt: null },
        data: { revokedAt: new Date() },
      })
    },

    async claimForRotation(jti: string, replacedByJti?: string): Promise<boolean> {
      const now = new Date()
      if (isMemoryTestMode()) {
        const state = await ensureMemory()
        const token = state.refreshTokens.find((t) => t.jti === jti)
        if (!token || token.revokedAt) return false
        token.revokedAt = now.toISOString()
        token.lastUsedAt = now.toISOString()
        if (replacedByJti) token.replacedByJti = replacedByJti
        return true
      }

      const result = await prisma.refreshToken.updateMany({
        where: { jti, revokedAt: null },
        data: {
          revokedAt: now,
          lastUsedAt: now,
          ...(replacedByJti ? { replacedByJti } : {}),
        },
      })
      return result.count === 1
    },

    async listActiveForUser(userId: string): Promise<StoredRefreshToken[]> {
      const now = new Date()
      if (isMemoryTestMode()) {
        const state = await ensureMemory()
        return state.refreshTokens
          .filter(
            (t) =>
              t.userId === userId &&
              !t.revokedAt &&
              new Date(t.expiresAt).getTime() > now.getTime()
          )
          .sort(
            (a, b) =>
              new Date(b.lastUsedAt ?? b.createdAt).getTime() -
              new Date(a.lastUsedAt ?? a.createdAt).getTime()
          )
      }

      const rows = await prisma.refreshToken.findMany({
        where: {
          userId,
          revokedAt: null,
          expiresAt: { gt: now },
        },
        orderBy: [{ lastUsedAt: "desc" }, { createdAt: "desc" }],
        take: 30,
      })

      return rows.map((r) => ({
        id: r.id,
        jti: r.jti,
        familyId: r.familyId,
        userId: r.userId,
        clientType: r.clientType === "MOBILE" ? "MOBILE" : "WEB",
        deviceName: r.deviceName,
        userAgent: r.userAgent,
        ipHash: r.ipHash,
        replacedByJti: r.replacedByJti,
        lastUsedAt: r.lastUsedAt ? r.lastUsedAt.toISOString() : null,
        expiresAt: r.expiresAt.toISOString(),
        revokedAt: r.revokedAt ? r.revokedAt.toISOString() : null,
        createdAt: r.createdAt.toISOString(),
      }))
    },

    async revokeSessionForUser(
      userId: string,
      sessionId: string
    ): Promise<boolean> {
      const now = new Date()
      if (isMemoryTestMode()) {
        const state = await ensureMemory()
        const target = state.refreshTokens.find(
          (t) =>
            t.userId === userId &&
            (t.id === sessionId || t.familyId === sessionId) &&
            !t.revokedAt
        )
        if (!target) return false
        for (const t of state.refreshTokens) {
          if (t.familyId === target.familyId && !t.revokedAt) {
            t.revokedAt = now.toISOString()
          }
        }
        return true
      }

      const target = await prisma.refreshToken.findFirst({
        where: {
          userId,
          revokedAt: null,
          OR: [{ id: sessionId }, { familyId: sessionId }],
        },
        select: { familyId: true },
      })
      if (!target) return false

      await prisma.refreshToken.updateMany({
        where: { userId, familyId: target.familyId, revokedAt: null },
        data: { revokedAt: now },
      })
      return true
    },

    async revokeFamily(familyId: string): Promise<void> {
      if (isMemoryTestMode()) {
        const state = await ensureMemory()
        const now = new Date().toISOString()
        for (const token of state.refreshTokens) {
          if (token.familyId === familyId && !token.revokedAt) {
            token.revokedAt = now
          }
        }
        return
      }

      await prisma.refreshToken.updateMany({
        where: { familyId, revokedAt: null },
        data: { revokedAt: new Date() },
      })
    },

    async revokeAllForUser(userId: string): Promise<void> {
      if (isMemoryTestMode()) {
        const state = await ensureMemory()
        const now = new Date().toISOString()
        for (const token of state.refreshTokens) {
          if (token.userId === userId && !token.revokedAt) {
            token.revokedAt = now
          }
        }
        return
      }

      await prisma.refreshToken.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() },
      })
    },
  },

  verificationOtps: {
    async create(input: {
      email: string
      otpHash: string
      expiresAt: Date
    }): Promise<StoredVerificationOtp> {
      const normalized = input.email.trim().toLowerCase()
      if (isMemoryTestMode()) {
        const state = await ensureMemory()
        const now = new Date().toISOString()
        for (const otp of state.verificationOtps) {
          if (otp.email === normalized && !otp.usedAt) {
            otp.usedAt = now
          }
        }
        const record: StoredVerificationOtp = {
          id: `otp_${randomUUID()}`,
          email: normalized,
          otpHash: input.otpHash,
          expiresAt: input.expiresAt.toISOString(),
          usedAt: null,
          attempts: 0,
          createdAt: now,
        }
        state.verificationOtps.push(record)
        return record
      }

      await prisma.verificationOtp.updateMany({
        where: { email: normalized, usedAt: null },
        data: { usedAt: new Date() },
      })

      const created = await prisma.verificationOtp.create({
        data: {
          email: normalized,
          otpHash: input.otpHash,
          expiresAt: input.expiresAt,
        },
      })
      return {
        id: created.id,
        email: created.email,
        otpHash: created.otpHash,
        expiresAt: created.expiresAt.toISOString(),
        usedAt: created.usedAt ? created.usedAt.toISOString() : null,
        attempts: created.attempts,
        createdAt: created.createdAt.toISOString(),
      }
    },

    async findLatestActive(email: string): Promise<StoredVerificationOtp | null> {
      const normalized = email.trim().toLowerCase()
      if (isMemoryTestMode()) {
        const state = await ensureMemory()
        const matches = state.verificationOtps.filter(
          (o) => o.email === normalized && !o.usedAt
        )
        return matches[matches.length - 1] ?? null
      }

      const found = await prisma.verificationOtp.findFirst({
        where: { email: normalized, usedAt: null },
        orderBy: { createdAt: "desc" },
      })
      if (!found) return null
      return {
        id: found.id,
        email: found.email,
        otpHash: found.otpHash,
        expiresAt: found.expiresAt.toISOString(),
        usedAt: found.usedAt ? found.usedAt.toISOString() : null,
        attempts: found.attempts,
        createdAt: found.createdAt.toISOString(),
      }
    },

    async incrementAttempts(id: string): Promise<number> {
      if (isMemoryTestMode()) {
        const state = await ensureMemory()
        const record = state.verificationOtps.find((o) => o.id === id)
        if (!record) return 0
        record.attempts += 1
        return record.attempts
      }

      const updated = await prisma.verificationOtp.update({
        where: { id },
        data: { attempts: { increment: 1 } },
        select: { attempts: true },
      })
      return updated.attempts
    },

    async markUsed(id: string): Promise<void> {
      if (isMemoryTestMode()) {
        const state = await ensureMemory()
        const record = state.verificationOtps.find((o) => o.id === id)
        if (record && !record.usedAt) {
          record.usedAt = new Date().toISOString()
        }
        return
      }

      await prisma.verificationOtp.updateMany({
        where: { id, usedAt: null },
        data: { usedAt: new Date() },
      })
    },

    async consumeAtomic(id: string, maxAttempts: number): Promise<boolean> {
      if (isMemoryTestMode()) {
        const state = await ensureMemory()
        const record = state.verificationOtps.find((o) => o.id === id)
        if (
          !record ||
          record.usedAt ||
          record.attempts >= maxAttempts ||
          new Date(record.expiresAt).getTime() <= Date.now()
        ) {
          return false
        }
        record.usedAt = new Date().toISOString()
        return true
      }

      const res = await prisma.verificationOtp.updateMany({
        where: {
          id,
          usedAt: null,
          attempts: { lt: maxAttempts },
          expiresAt: { gt: new Date() },
        },
        data: { usedAt: new Date() },
      })
      return res.count === 1
    },
  },

  phoneOtpChallenges: {
    async create(input: {
      phone: string
      purpose: SmsOtpPurpose
      otpHash: string
      otpSalt: string
      ipHash?: string | null
      resendAvailableAt: Date
      expiresAt: Date
      maxAttempts?: number
      userId?: string | null
    }): Promise<StoredPhoneOtpChallenge> {
      const normalized = normalizePhoneNumber(input.phone)
      const now = new Date()
      const purposesToInvalidate: SmsOtpPurpose[] =
        input.purpose === "AUTH" || input.purpose === "REGISTER"
          ? ["AUTH", "REGISTER"]
          : [input.purpose]
      if (isMemoryTestMode()) {
        const state = await ensureMemory()
        for (const item of state.phoneOtpChallenges) {
          if (
            item.phone === normalized &&
            purposesToInvalidate.includes(item.purpose) &&
            !item.consumedAt
          ) {
            item.consumedAt = now.toISOString()
          }
        }
        const record: StoredPhoneOtpChallenge = {
          id: `potp_${randomUUID()}`,
          phone: normalized,
          purpose: input.purpose,
          otpHash: input.otpHash,
          otpSalt: input.otpSalt,
          failedAttempts: 0,
          maxAttempts: input.maxAttempts ?? 5,
          ipHash: input.ipHash ?? null,
          resendAvailableAt: input.resendAvailableAt.toISOString(),
          expiresAt: input.expiresAt.toISOString(),
          consumedAt: null,
          userId: input.userId ?? null,
          createdAt: now.toISOString(),
        }
        state.phoneOtpChallenges.push(record)
        return record
      }

      return prisma.$transaction(async (tx) => {
        await tx.phoneOtpChallenge.updateMany({
          where: {
            phone: normalized,
            purpose: { in: purposesToInvalidate },
            consumedAt: null,
          },
          data: { consumedAt: now },
        })

        const created = await tx.phoneOtpChallenge.create({
          data: {
            phone: normalized,
            purpose: input.purpose,
            otpHash: input.otpHash,
            otpSalt: input.otpSalt,
            maxAttempts: input.maxAttempts ?? 5,
            ipHash: input.ipHash ?? null,
            resendAvailableAt: input.resendAvailableAt,
            expiresAt: input.expiresAt,
            userId: input.userId ?? null,
          },
        })

        return {
          id: created.id,
          phone: created.phone,
          purpose: created.purpose,
          otpHash: created.otpHash,
          otpSalt: created.otpSalt,
          failedAttempts: created.failedAttempts,
          maxAttempts: created.maxAttempts,
          ipHash: created.ipHash,
          resendAvailableAt: created.resendAvailableAt.toISOString(),
          expiresAt: created.expiresAt.toISOString(),
          consumedAt: created.consumedAt
            ? created.consumedAt.toISOString()
            : null,
          userId: created.userId,
          createdAt: created.createdAt.toISOString(),
        }
      })
    },

    async findLatestActive(
      phone: string,
      purpose: SmsOtpPurpose = "AUTH"
    ): Promise<StoredPhoneOtpChallenge | null> {
      const normalized = normalizePhoneNumber(phone)
      if (isMemoryTestMode()) {
        const state = await ensureMemory()
        const matches = state.phoneOtpChallenges.filter(
          (o) =>
            o.phone === normalized && o.purpose === purpose && !o.consumedAt
        )
        return matches[matches.length - 1] ?? null
      }

      const found = await prisma.phoneOtpChallenge.findFirst({
        where: { phone: normalized, purpose, consumedAt: null },
        orderBy: { createdAt: "desc" },
      })
      if (!found) return null
      return {
        id: found.id,
        phone: found.phone,
        purpose: found.purpose,
        otpHash: found.otpHash,
        otpSalt: found.otpSalt,
        failedAttempts: found.failedAttempts,
        maxAttempts: found.maxAttempts,
        ipHash: found.ipHash,
        resendAvailableAt: found.resendAvailableAt.toISOString(),
        expiresAt: found.expiresAt.toISOString(),
        consumedAt: found.consumedAt ? found.consumedAt.toISOString() : null,
        userId: found.userId,
        createdAt: found.createdAt.toISOString(),
      }
    },

    async incrementAttempts(id: string): Promise<number> {
      if (isMemoryTestMode()) {
        const state = await ensureMemory()
        const record = state.phoneOtpChallenges.find((o) => o.id === id)
        if (!record) return 0
        record.failedAttempts = Math.min(127, record.failedAttempts + 1)
        return record.failedAttempts
      }

      // Guard against MySQL signed TINYINT overflow (max 127)
      await prisma.phoneOtpChallenge.updateMany({
        where: { id, failedAttempts: { lt: 127 } },
        data: { failedAttempts: { increment: 1 } },
      })
      const current = await prisma.phoneOtpChallenge.findUnique({
        where: { id },
        select: { failedAttempts: true },
      })
      return current?.failedAttempts ?? 0
    },

    async markUsed(id: string): Promise<void> {
      if (isMemoryTestMode()) {
        const state = await ensureMemory()
        const record = state.phoneOtpChallenges.find((o) => o.id === id)
        if (record && !record.consumedAt) {
          record.consumedAt = new Date().toISOString()
        }
        return
      }

      await prisma.phoneOtpChallenge.updateMany({
        where: { id, consumedAt: null },
        data: { consumedAt: new Date() },
      })
    },

    async consumeAtomic(id: string, maxAttempts: number): Promise<boolean> {
      const now = new Date()
      if (isMemoryTestMode()) {
        const state = await ensureMemory()
        const record = state.phoneOtpChallenges.find((o) => o.id === id)
        if (
          !record ||
          record.consumedAt ||
          record.failedAttempts >= maxAttempts ||
          new Date(record.expiresAt).getTime() <= now.getTime()
        ) {
          return false
        }
        record.consumedAt = now.toISOString()
        return true
      }

      const res = await prisma.phoneOtpChallenge.updateMany({
        where: {
          id,
          consumedAt: null,
          failedAttempts: { lt: maxAttempts },
          expiresAt: { gt: now },
        },
        data: { consumedAt: now },
      })
      return res.count === 1
    },
  },

  mobileLoginOtps: {
    async create(input: {
      userId: string
      otpHash: string
      expiresAt: Date
    }): Promise<StoredMobileLoginOtp> {
      if (isMemoryTestMode()) {
        const state = await ensureMemory()
        const now = new Date().toISOString()
        for (const otp of state.mobileLoginOtps) {
          if (otp.userId === input.userId && !otp.consumedAt) {
            otp.consumedAt = now
          }
        }
        const record: StoredMobileLoginOtp = {
          id: `motp_${randomUUID()}`,
          userId: input.userId,
          otpHash: input.otpHash,
          expiresAt: input.expiresAt.toISOString(),
          consumedAt: null,
          failedAttempts: 0,
          createdAt: now,
        }
        state.mobileLoginOtps.push(record)
        return record
      }

      await prisma.authChallenge.updateMany({
        where: { userId: input.userId, purpose: "LOGIN_OTP", consumedAt: null },
        data: { consumedAt: new Date() },
      })

      const created = await prisma.authChallenge.create({
        data: {
          userId: input.userId,
          purpose: "LOGIN_OTP",
          secretHash: input.otpHash,
          expiresAt: input.expiresAt,
        },
      })

      return {
        id: created.id,
        userId: created.userId,
        otpHash: created.secretHash,
        expiresAt: created.expiresAt.toISOString(),
        consumedAt: created.consumedAt ? created.consumedAt.toISOString() : null,
        failedAttempts: created.failedAttempts,
        createdAt: created.createdAt.toISOString(),
      }
    },

    async findLatestActive(userId: string): Promise<StoredMobileLoginOtp | null> {
      if (isMemoryTestMode()) {
        const state = await ensureMemory()
        const matches = state.mobileLoginOtps.filter(
          (o) => o.userId === userId && !o.consumedAt
        )
        return matches[matches.length - 1] ?? null
      }

      const found = await prisma.authChallenge.findFirst({
        where: { userId, purpose: "LOGIN_OTP", consumedAt: null },
        orderBy: { createdAt: "desc" },
      })
      if (!found) return null
      return {
        id: found.id,
        userId: found.userId,
        otpHash: found.secretHash,
        expiresAt: found.expiresAt.toISOString(),
        consumedAt: found.consumedAt ? found.consumedAt.toISOString() : null,
        failedAttempts: found.failedAttempts,
        createdAt: found.createdAt.toISOString(),
      }
    },

    async incrementAttempts(id: string): Promise<number> {
      if (isMemoryTestMode()) {
        const state = await ensureMemory()
        const record = state.mobileLoginOtps.find((o) => o.id === id)
        if (!record) return 0
        record.failedAttempts = Math.min(127, record.failedAttempts + 1)
        return record.failedAttempts
      }

      // Guard against MySQL signed TINYINT overflow (max 127)
      await prisma.authChallenge.updateMany({
        where: { id, failedAttempts: { lt: 127 } },
        data: { failedAttempts: { increment: 1 } },
      })
      const current = await prisma.authChallenge.findUnique({
        where: { id },
        select: { failedAttempts: true },
      })
      return current?.failedAttempts ?? 0
    },

    async markUsed(id: string): Promise<void> {
      if (isMemoryTestMode()) {
        const state = await ensureMemory()
        const record = state.mobileLoginOtps.find((o) => o.id === id)
        if (record && !record.consumedAt) {
          record.consumedAt = new Date().toISOString()
        }
        return
      }

      await prisma.authChallenge.updateMany({
        where: { id, consumedAt: null },
        data: { consumedAt: new Date() },
      })
    },
  },

  passwordResetTokens: {
    async create(input: {
      userId: string
      tokenHash: string
      expiresAt: Date
    }): Promise<StoredPasswordResetToken> {
      if (isMemoryTestMode()) {
        const state = await ensureMemory()
        const now = new Date().toISOString()
        for (const t of state.passwordResetTokens) {
          if (t.userId === input.userId && !t.usedAt) {
            t.usedAt = now
          }
        }
        const record: StoredPasswordResetToken = {
          id: `rst_${randomUUID()}`,
          userId: input.userId,
          tokenHash: input.tokenHash,
          expiresAt: input.expiresAt.toISOString(),
          usedAt: null,
          createdAt: now,
        }
        state.passwordResetTokens.push(record)
        return record
      }

      await prisma.passwordResetToken.updateMany({
        where: { userId: input.userId, usedAt: null },
        data: { usedAt: new Date() },
      })

      const created = await prisma.passwordResetToken.create({
        data: {
          userId: input.userId,
          tokenHash: input.tokenHash,
          expiresAt: input.expiresAt,
        },
      })
      return {
        id: created.id,
        userId: created.userId,
        tokenHash: created.tokenHash,
        expiresAt: created.expiresAt.toISOString(),
        usedAt: created.usedAt ? created.usedAt.toISOString() : null,
        createdAt: created.createdAt.toISOString(),
      }
    },

    async findByHash(
      tokenHash: string
    ): Promise<StoredPasswordResetToken | null> {
      if (isMemoryTestMode()) {
        const state = await ensureMemory()
        return (
          state.passwordResetTokens.find((t) => t.tokenHash === tokenHash) ??
          null
        )
      }

      const found = await prisma.passwordResetToken.findUnique({
        where: { tokenHash },
      })
      if (!found) return null
      return {
        id: found.id,
        userId: found.userId,
        tokenHash: found.tokenHash,
        expiresAt: found.expiresAt.toISOString(),
        usedAt: found.usedAt ? found.usedAt.toISOString() : null,
        createdAt: found.createdAt.toISOString(),
      }
    },

    async markUsed(id: string): Promise<void> {
      if (isMemoryTestMode()) {
        const state = await ensureMemory()
        const record = state.passwordResetTokens.find((t) => t.id === id)
        if (record && !record.usedAt) {
          record.usedAt = new Date().toISOString()
        }
        return
      }

      await prisma.passwordResetToken.updateMany({
        where: { id, usedAt: null },
        data: { usedAt: new Date() },
      })
    },

    async consumeAtomic(id: string): Promise<boolean> {
      if (isMemoryTestMode()) {
        const state = await ensureMemory()
        const record = state.passwordResetTokens.find((t) => t.id === id)
        if (
          !record ||
          record.usedAt ||
          new Date(record.expiresAt).getTime() <= Date.now()
        ) {
          return false
        }
        record.usedAt = new Date().toISOString()
        return true
      }

      const res = await prisma.passwordResetToken.updateMany({
        where: {
          id,
          usedAt: null,
          expiresAt: { gt: new Date() },
        },
        data: { usedAt: new Date() },
      })
      return res.count === 1
    },
  },

  auditLogs: {
    async append(
      entry: Omit<StoredAuditLog, "id" | "timestamp">
    ): Promise<StoredAuditLog> {
      if (isMemoryTestMode()) {
        const state = await ensureMemory()
        const record: StoredAuditLog = {
          id: `aud_${randomUUID()}`,
          timestamp: new Date().toISOString(),
          ...entry,
        }
        state.auditLogs.push(record)
        if (state.auditLogs.length > MAX_MEMORY_AUDIT_LOGS) {
          state.auditLogs.splice(
            0,
            state.auditLogs.length - MAX_MEMORY_AUDIT_LOGS
          )
        }
        return record
      }

      const created = await prisma.auditLog.create({
        data: {
          action: entry.action,
          severity: entry.severity,
          actorUserId: entry.actorUserId,
          actorEmail: entry.actorEmail,
          ip: entry.ip,
          userAgent: entry.userAgent,
          metadata: entry.metadata as Prisma.InputJsonValue,
        },
      })
      return {
        id: created.id,
        timestamp: created.timestamp.toISOString(),
        action: created.action as AuditAction,
        severity: created.severity,
        actorUserId: created.actorUserId,
        actorEmail: created.actorEmail,
        ip: created.ip,
        userAgent: created.userAgent,
        metadata: (created.metadata ?? {}) as Record<string, unknown>,
      }
    },

    async query(filters?: {
      page?: number
      limit?: number
      action?: string
      severity?: AuditSeverity
      userId?: string
      email?: string
    }): Promise<{
      items: StoredAuditLog[]
      total: number
      page: number
      limit: number
      totalPages: number
    }> {
      const limit = Math.min(Math.max(filters?.limit ?? 25, 1), 100)
      const page = Math.max(filters?.page ?? 1, 1)

      if (isMemoryTestMode()) {
        const state = await ensureMemory()
        let results = [...state.auditLogs].reverse()

        if (filters?.action) {
          results = results.filter((log) => log.action === filters.action)
        }
        if (filters?.severity) {
          results = results.filter((log) => log.severity === filters.severity)
        }
        if (filters?.userId) {
          results = results.filter((log) => log.actorUserId === filters.userId)
        }
        if (filters?.email) {
          const needle = filters.email.toLowerCase()
          results = results.filter(
            (log) => log.actorEmail?.toLowerCase() === needle
          )
        }

        const total = results.length
        const totalPages = Math.max(1, Math.ceil(total / limit))
        const start = (page - 1) * limit
        return {
          items: results.slice(start, start + limit),
          total,
          page,
          limit,
          totalPages,
        }
      }

      const where: Prisma.AuditLogWhereInput = {
        ...(filters?.action ? { action: filters.action } : {}),
        ...(filters?.severity ? { severity: filters.severity } : {}),
        ...(filters?.userId ? { actorUserId: filters.userId } : {}),
        ...(filters?.email
          ? { actorEmail: filters.email.toLowerCase() }
          : {}),
      }

      const [total, rows] = await Promise.all([
        prisma.auditLog.count({ where }),
        prisma.auditLog.findMany({
          where,
          orderBy: { timestamp: "desc" },
          skip: (page - 1) * limit,
          take: limit,
        }),
      ])

      return {
        items: rows.map((row) => ({
          id: row.id,
          timestamp: row.timestamp.toISOString(),
          action: row.action as AuditAction,
          severity: row.severity,
          actorUserId: row.actorUserId,
          actorEmail: row.actorEmail,
          ip: row.ip,
          userAgent: row.userAgent,
          metadata: (row.metadata ?? {}) as Record<string, unknown>,
        })),
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      }
    },
  },
}
