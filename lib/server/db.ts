import fs from "node:fs"
import path from "node:path"
import { randomUUID } from "node:crypto"
import type { SafeUser, UserRole } from "@/types/auth"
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
  | "AUTH_PASSWORD_RESET_REQUESTED"
  | "AUTH_PASSWORD_RESET_SUCCESS"
  | "AUTH_PASSWORD_RESET_FAILED"
  | "AUTH_PASSWORD_CHANGED"
  | "AUTH_PASSWORD_CHANGE_FAILED"
  | "AUTH_PROFILE_UPDATED"
  | "AUTH_UNAUTHORIZED_ACCESS"
  | "AUTH_FORBIDDEN_ACCESS"
  | "AUTH_RATE_LIMITED"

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

interface DatabaseState {
  users: StoredUser[]
  refreshTokens: StoredRefreshToken[]
  verificationOtps: StoredVerificationOtp[]
  passwordResetTokens: StoredPasswordResetToken[]
  auditLogs: StoredAuditLog[]
}

const DATA_DIR = path.join(process.cwd(), ".data")
const DB_FILE = path.join(DATA_DIR, "db.json")
const MAX_AUDIT_LOGS = 5000

function isTestEnvironment(): boolean {
  return process.env.NODE_ENV === "test" || Boolean(process.env.VITEST)
}

const globalForDb = globalThis as unknown as {
  __vittimulDbState?: DatabaseState
  __vittimulDbInitialized?: Promise<void>
}

function createEmptyState(): DatabaseState {
  return {
    users: [],
    refreshTokens: [],
    verificationOtps: [],
    passwordResetTokens: [],
    auditLogs: [],
  }
}

function normalizeStoredUser(user: Partial<StoredUser> & Pick<StoredUser, "id" | "email" | "passwordHash">): StoredUser {
  const now = new Date().toISOString()
  return {
    id: user.id,
    email: user.email,
    name: user.name ?? null,
    passwordHash: user.passwordHash,
    role: user.role ?? "STUDENT",
    isActive: user.isActive ?? true,
    emailVerified: user.emailVerified ?? false,
    tokenVersion: typeof user.tokenVersion === "number" ? user.tokenVersion : 0,
    failedLoginAttempts:
      typeof user.failedLoginAttempts === "number"
        ? user.failedLoginAttempts
        : 0,
    lockedUntil: user.lockedUntil ?? null,
    createdAt: user.createdAt ?? now,
    updatedAt: user.updatedAt ?? now,
  }
}

function readFromDisk(): DatabaseState | null {
  if (isTestEnvironment()) return null
  try {
    if (!fs.existsSync(DB_FILE)) return null
    const raw = fs.readFileSync(DB_FILE, "utf8")
    const parsed = JSON.parse(raw) as Partial<DatabaseState>
    return {
      users: Array.isArray(parsed.users)
        ? parsed.users.map((u) => normalizeStoredUser(u))
        : [],
      refreshTokens: Array.isArray(parsed.refreshTokens)
        ? parsed.refreshTokens
        : [],
      verificationOtps: Array.isArray(parsed.verificationOtps)
        ? parsed.verificationOtps
        : [],
      passwordResetTokens: Array.isArray(parsed.passwordResetTokens)
        ? parsed.passwordResetTokens
        : [],
      auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
    }
  } catch {
    return null
  }
}

function persistToDisk(state: DatabaseState): void {
  if (isTestEnvironment()) return
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true })
    }
    const tmpFile = `${DB_FILE}.${process.pid}.tmp`
    fs.writeFileSync(tmpFile, JSON.stringify(state, null, 2), "utf8")
    fs.renameSync(tmpFile, DB_FILE)
  } catch {
    // Non-fatal in read-only or ephemeral environments
  }
}

async function seedDefaultUsers(state: DatabaseState): Promise<void> {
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

async function ensureState(): Promise<DatabaseState> {
  if (!globalForDb.__vittimulDbInitialized) {
    globalForDb.__vittimulDbInitialized = (async () => {
      const fromDisk = readFromDisk()
      const state = fromDisk ?? createEmptyState()
      await seedDefaultUsers(state)
      globalForDb.__vittimulDbState = state
      persistToDisk(state)
    })()
  }

  await globalForDb.__vittimulDbInitialized
  if (!globalForDb.__vittimulDbState) {
    globalForDb.__vittimulDbState = createEmptyState()
  }
  return globalForDb.__vittimulDbState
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
  /** Resets the in-memory store (used in automated tests). */
  async reset(options?: { seed?: boolean }): Promise<void> {
    const state = createEmptyState()
    if (options?.seed !== false) {
      await seedDefaultUsers(state)
    }
    globalForDb.__vittimulDbState = state
    globalForDb.__vittimulDbInitialized = Promise.resolve()
  },

  users: {
    async findByEmail(email: string): Promise<StoredUser | null> {
      const state = await ensureState()
      const normalized = email.trim().toLowerCase()
      return state.users.find((u) => u.email === normalized) ?? null
    },

    async findById(id: string): Promise<StoredUser | null> {
      const state = await ensureState()
      return state.users.find((u) => u.id === id) ?? null
    },

    async create(input: {
      email: string
      name: string | null
      passwordHash: string
      role?: UserRole
      isActive?: boolean
      emailVerified?: boolean
    }): Promise<StoredUser> {
      const state = await ensureState()
      const now = new Date().toISOString()
      const user: StoredUser = {
        id: `usr_${randomUUID()}`,
        email: input.email.trim().toLowerCase(),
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
      persistToDisk(state)
      return user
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
      const state = await ensureState()
      const user = state.users.find((u) => u.id === id)
      if (!user) return null
      Object.assign(user, patch, { updatedAt: new Date().toISOString() })
      persistToDisk(state)
      return user
    },

    async incrementTokenVersion(id: string): Promise<number> {
      const state = await ensureState()
      const user = state.users.find((u) => u.id === id)
      if (!user) return 0
      user.tokenVersion += 1
      user.updatedAt = new Date().toISOString()
      persistToDisk(state)
      return user.tokenVersion
    },
  },

  refreshTokens: {
    async create(input: {
      jti: string
      familyId: string
      userId: string
      expiresAt: Date
    }): Promise<StoredRefreshToken> {
      const state = await ensureState()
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
      persistToDisk(state)
      return record
    },

    async findByJti(jti: string): Promise<StoredRefreshToken | null> {
      const state = await ensureState()
      return state.refreshTokens.find((t) => t.jti === jti) ?? null
    },

    async revokeByJti(jti: string): Promise<void> {
      const state = await ensureState()
      const token = state.refreshTokens.find((t) => t.jti === jti)
      if (token && !token.revokedAt) {
        token.revokedAt = new Date().toISOString()
        persistToDisk(state)
      }
    },

    async revokeFamily(familyId: string): Promise<void> {
      const state = await ensureState()
      const now = new Date().toISOString()
      let changed = false
      for (const token of state.refreshTokens) {
        if (token.familyId === familyId && !token.revokedAt) {
          token.revokedAt = now
          changed = true
        }
      }
      if (changed) persistToDisk(state)
    },

    async revokeAllForUser(userId: string): Promise<void> {
      const state = await ensureState()
      const now = new Date().toISOString()
      let changed = false
      for (const token of state.refreshTokens) {
        if (token.userId === userId && !token.revokedAt) {
          token.revokedAt = now
          changed = true
        }
      }
      if (changed) persistToDisk(state)
    },
  },

  verificationOtps: {
    async create(input: {
      email: string
      otpHash: string
      expiresAt: Date
    }): Promise<StoredVerificationOtp> {
      const state = await ensureState()
      const normalized = input.email.trim().toLowerCase()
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
      persistToDisk(state)
      return record
    },

    async findLatestActive(email: string): Promise<StoredVerificationOtp | null> {
      const state = await ensureState()
      const normalized = email.trim().toLowerCase()
      const matches = state.verificationOtps.filter(
        (o) => o.email === normalized && !o.usedAt
      )
      return matches[matches.length - 1] ?? null
    },

    async incrementAttempts(id: string): Promise<number> {
      const state = await ensureState()
      const record = state.verificationOtps.find((o) => o.id === id)
      if (!record) return 0
      record.attempts += 1
      persistToDisk(state)
      return record.attempts
    },

    async markUsed(id: string): Promise<void> {
      const state = await ensureState()
      const record = state.verificationOtps.find((o) => o.id === id)
      if (record && !record.usedAt) {
        record.usedAt = new Date().toISOString()
        persistToDisk(state)
      }
    },
  },

  passwordResetTokens: {
    async create(input: {
      userId: string
      tokenHash: string
      expiresAt: Date
    }): Promise<StoredPasswordResetToken> {
      const state = await ensureState()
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
      persistToDisk(state)
      return record
    },

    async findByHash(tokenHash: string): Promise<StoredPasswordResetToken | null> {
      const state = await ensureState()
      return (
        state.passwordResetTokens.find((t) => t.tokenHash === tokenHash) ?? null
      )
    },

    async markUsed(id: string): Promise<void> {
      const state = await ensureState()
      const record = state.passwordResetTokens.find((t) => t.id === id)
      if (record && !record.usedAt) {
        record.usedAt = new Date().toISOString()
        persistToDisk(state)
      }
    },
  },

  auditLogs: {
    async append(
      entry: Omit<StoredAuditLog, "id" | "timestamp">
    ): Promise<StoredAuditLog> {
      const state = await ensureState()
      const record: StoredAuditLog = {
        id: `aud_${randomUUID()}`,
        timestamp: new Date().toISOString(),
        ...entry,
      }
      state.auditLogs.push(record)
      if (state.auditLogs.length > MAX_AUDIT_LOGS) {
        state.auditLogs.splice(0, state.auditLogs.length - MAX_AUDIT_LOGS)
      }
      persistToDisk(state)
      return record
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
      const state = await ensureState()
      let results = [...state.auditLogs].reverse() // newest first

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
      const limit = Math.min(Math.max(filters?.limit ?? 25, 1), 100)
      const page = Math.max(filters?.page ?? 1, 1)
      const totalPages = Math.max(1, Math.ceil(total / limit))
      const start = (page - 1) * limit
      const items = results.slice(start, start + limit)

      return { items, total, page, limit, totalPages }
    },
  },
}
