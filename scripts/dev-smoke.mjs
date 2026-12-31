import { existsSync } from "node:fs"
import dotenv from "dotenv"

if (existsSync(".env.local")) dotenv.config({ path: ".env.local", quiet: true })
dotenv.config({ quiet: true })

try {
  const base = new URL(
    process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3006"
  )
  if (
    process.env.NODE_ENV === "production" ||
    !["localhost", "127.0.0.1", "[::1]"].includes(base.hostname)
  ) {
    throw new Error(
      "Development smoke checks must target a local development server."
    )
  }
  async function check(path, body) {
    const response = await fetch(new URL(path, base), {
      method: body ? "POST" : "GET",
      headers: body
        ? { "Content-Type": "application/json", Origin: base.origin }
        : {},
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(60000),
    })
    const result = await response.json()
    if (response.status !== 200 || result.success !== true) {
      throw new Error(
        `${path}: HTTP ${response.status} (${result.code || "unexpected response"}).`
      )
    }
    // Never print auth tokens, session cookies or user records.
    console.log(`OK ${body ? "POST" : "GET"} ${path}`)
  }
  await Promise.all([
    check("/api/v1/health"),
    check("/api/v1/categories"),
    check("/api/v1/exams?type=LIVE_MODEL_TEST"),
  ])
  for (const [email, password] of [
    [
      "student@vittimul.com",
      process.env.SEED_STUDENT_PASSWORD || "Student123!",
    ],
    ["admin@vittimul.com", process.env.SEED_ADMIN_PASSWORD || "Admin123!"],
  ]) {
    await check("/api/v1/auth/login", { email, password })
  }
  console.log("Local database-backed API and demo logins are working.")
} catch (error) {
  console.error(`Development check failed: ${error.message}`)
  process.exitCode = 1
}
