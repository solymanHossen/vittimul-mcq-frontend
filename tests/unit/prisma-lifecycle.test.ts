import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const state = vi.hoisted(() => ({
  outdated: false,
  disconnect: vi.fn().mockResolvedValue(undefined),
  construct: vi.fn(),
}))

vi.mock("@/lib/env", () => ({
  env: { DATABASE_URL: "mysql://local:local@127.0.0.1:3306/test" },
}))
vi.mock("@prisma/adapter-mariadb", () => ({
  PrismaMariaDb: class {},
}))
vi.mock("@/lib/generated/prisma/client", () => ({
  PrismaClient: class {
    constructor() {
      state.construct()
      return new Proxy(this, {
        get(_target, prop) {
          if (prop === "$disconnect") return state.disconnect
          if (state.outdated && prop === "questRun") return undefined
          return {}
        },
      })
    }
  },
}))

const globals = globalThis as unknown as Record<string, unknown>
function clearClient() {
  delete globals.__vittimulPrisma
  delete globals.__vittimulPrismaRev
}

beforeEach(() => {
  vi.resetModules()
  clearClient()
  state.outdated = false
  state.construct.mockClear()
  state.disconnect.mockClear()
})
afterEach(clearClient)

describe("Prisma client lifecycle", () => {
  it("reuses the client across queries without closing its pool", async () => {
    const { prisma } = await import("@/lib/server/prisma")
    void prisma.exam
    void prisma.user
    expect(state.construct).toHaveBeenCalledTimes(1)
    expect(state.disconnect).not.toHaveBeenCalled()
  })

  it("rejects an outdated generated client before caching it", async () => {
    state.outdated = true
    const { prisma } = await import("@/lib/server/prisma")
    expect(() => prisma.exam).toThrow("Generated Prisma client is outdated")
    expect(globals.__vittimulPrisma).toBeUndefined()
    expect(state.disconnect).toHaveBeenCalledTimes(1)
  })
})
