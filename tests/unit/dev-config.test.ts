import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { resolve } from "node:path"
import dotenv from "dotenv"
import { initializeDevEnvironment } from "../../scripts/dev-config.mjs"

let root: string
beforeEach(() => {
  root = mkdtempSync(resolve(tmpdir(), "vittimul-dev-test-"))
  writeFileSync(resolve(root, ".env.example"), readFileSync(".env.example"))
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

describe("local development configuration", () => {
  it("generates matching app and Docker credentials on an isolated port", () => {
    const { databaseUrl } = initializeDevEnvironment(root)
    const database = dotenv.parse(
      readFileSync(resolve(root, ".env.development-db"))
    )
    const app = dotenv.parse(readFileSync(resolve(root, ".env.local")))
    const url = new URL(databaseUrl)
    expect(url.port).toBe("3307")
    expect(url.hostname).toBe("127.0.0.1")
    expect(url.username).toBe(database.MYSQL_USER)
    expect(url.password).toBe(database.MYSQL_PASSWORD)
    expect(database.MYSQL_PASSWORD).not.toBe(database.MYSQL_ROOT_PASSWORD)
    expect(app.DATABASE_URL).toBe(databaseUrl)
    expect(app.AUTH_SECRET.length).toBeGreaterThanOrEqual(32)
    expect(app.AUTH_SECRET).not.toBe(app.AUTH_REFRESH_SECRET)
    expect(app.TRUST_PROXY).toBe("false")
    expect(app.SMS_PROVIDER).toBe("mock")
  })

  it("preserves credentials and custom settings across repeated setup", () => {
    initializeDevEnvironment(root)
    const database = readFileSync(resolve(root, ".env.development-db"), "utf8")
    const localFile = resolve(root, ".env.local")
    const app = readFileSync(localFile, "utf8") + "CUSTOM_SETTING=preserve-me\n"
    writeFileSync(localFile, app)
    initializeDevEnvironment(root)
    expect(readFileSync(localFile, "utf8")).toBe(app)
    expect(readFileSync(resolve(root, ".env.development-db"), "utf8")).toBe(
      database
    )
  })

  it("does not overwrite an existing environment targeting another database", () => {
    const localFile = resolve(root, ".env.local")
    const app =
      "DATABASE_URL=mysql://existing:existing@localhost:3306/existing\n"
    writeFileSync(localFile, app)
    expect(() => initializeDevEnvironment(root)).toThrow(
      "already targets another database"
    )
    expect(readFileSync(localFile, "utf8")).toBe(app)
  })
})
