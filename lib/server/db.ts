import "server-only"
import { randomUUID } from "node:crypto"
import type { SafeUser, UserRole } from "@/types/auth"
import type { Prisma } from "@/lib/generated/prisma/client"
import { prisma } from "./prisma"
import { hashPassword } from "./crypto"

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
  | "ADMIN_QUESTION_DRAFT_CREATED"
  | "ADMIN_QUESTION_PUBLISHED"
  | "ADMIN_QUESTION_ARCHIVED"
  | "ADMIN_QB_FOLDER_CREATED"
  | "ADMIN_QB_PAPER_CREATED"
  | "ADMIN_EXAM_CREATED"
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
  expiresAt: string
  revokedAt: string | null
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
      const user = await prisma.user.findUnique({ where: { email: normalized } })
      return user ? mapPrismaUser(user) : null
    },

    async findByPhone(phone: string): Promise<StoredUser | null> {
      const normalized = phone.trim()
      if (isMemoryTestMode()) {
        const state = await ensureMemory()
        return state.users.find((u) => u.phone === normalized) ?? null
      }
      const user = await prisma.user.findFirst({ where: { phone: normalized } })
      return user ? mapPrismaUser(user) : null
    },

    async findById(id: string): Promise<StoredUser | null> {
      if (isMemoryTestMode()) {
        const state = await ensureMemory()
        return state.users.find((u) => u.id === id) ?? null
      }
      const user = await prisma.user.findUnique({ where: { id } })
      return user ? mapPrismaUser(user) : null
    },

    async create(input: {
      email: string
      phone?: string | null
      name: string | null
      passwordHash: string
      role?: UserRole
      isActive?: boolean
      emailVerified?: boolean
    }): Promise<StoredUser> {
      const normalized = input.email.trim().toLowerCase()
      if (isMemoryTestMode()) {
        const state = await ensureMemory()
        const now = new Date().toISOString()
        const user: StoredUser = {
          id: `usr_${randomUUID()}`,
          email: normalized,
          phone: input.phone ?? null,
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
          phone: input.phone ?? null,
          name: input.name,
          passwordHash: input.passwordHash,
          role: input.role ?? "STUDENT",
          isActive: input.isActive ?? true,
          emailVerified: input.emailVerified ?? false,
        },
      })
      return mapPrismaUser(created)
    },

    async update(
      id: string,
      patch: Partial<
        Pick<
          StoredUser,
          | "name"
          | "passwordHash"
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
            ...(patch.passwordHash !== undefined
              ? { passwordHash: patch.passwordHash }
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
      if (isMemoryTestMode()) {
        const state = await ensureMemory()
        const user = state.users.find((u) => u.id === id)
        if (!user) return { failedAttempts: 0, locked: false }
        user.failedLoginAttempts += 1
        const locked = user.failedLoginAttempts >= maxAttempts
        if (locked) {
          user.lockedUntil = new Date(Date.now() + lockoutMs).toISOString()
        }
        user.updatedAt = new Date().toISOString()
        return { failedAttempts: user.failedLoginAttempts, locked }
      }

      return prisma.$transaction(async (tx) => {
        const incremented = await tx.user.update({
          where: { id },
          data: { failedLoginAttempts: { increment: 1 } },
          select: { failedLoginAttempts: true },
        })
        const locked = incremented.failedLoginAttempts >= maxAttempts
        if (locked) {
          await tx.user.update({
            where: { id },
            data: { lockedUntil: new Date(Date.now() + lockoutMs) },
          })
        }
        return { failedAttempts: incremented.failedLoginAttempts, locked }
      })
    },
  },

  refreshTokens: {
    async create(input: {
      jti: string
      familyId: string
      userId: string
      expiresAt: Date
    }): Promise<StoredRefreshToken> {
      if (isMemoryTestMode()) {
        const state = await ensureMemory()
        const record: StoredRefreshToken = {
          id: `rt_${randomUUID()}`,
          jti: input.jti,
          familyId: input.familyId,
          userId: input.userId,
          expiresAt: input.expiresAt.toISOString(),
          revokedAt: null,
          createdAt: new Date().toISOString(),
        }
        state.refreshTokens.push(record)
        return record
      }

      const created = await prisma.refreshToken.create({
        data: {
          jti: input.jti,
          familyId: input.familyId,
          userId: input.userId,
          expiresAt: input.expiresAt,
        },
      })
      return {
        id: created.id,
        jti: created.jti,
        familyId: created.familyId,
        userId: created.userId,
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

    async claimForRotation(jti: string): Promise<boolean> {
      if (isMemoryTestMode()) {
        const state = await ensureMemory()
        const token = state.refreshTokens.find((t) => t.jti === jti)
        if (!token || token.revokedAt) return false
        token.revokedAt = new Date().toISOString()
        return true
      }

      const result = await prisma.refreshToken.updateMany({
        where: { jti, revokedAt: null },
        data: { revokedAt: new Date() },
      })
      return result.count === 1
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
        record.failedAttempts += 1
        return record.failedAttempts
      }

      const updated = await prisma.authChallenge.update({
        where: { id },
        data: { failedAttempts: { increment: 1 } },
        select: { failedAttempts: true },
      })
      return updated.failedAttempts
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
