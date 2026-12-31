import { existsSync } from "node:fs"
import dotenv from "dotenv"
import mariadb from "mariadb"

// Keep the same precedence as prisma.config.ts.
if (process.env.NODE_ENV !== "production" && existsSync(".env.local")) {
  dotenv.config({ path: ".env.local", quiet: true })
}
dotenv.config({ quiet: true })

let connection
try {
  const raw = process.env.DATABASE_URL?.trim()
  if (!raw) throw new Error("Set DATABASE_URL in .env before starting the app.")
  let url
  try {
    url = new URL(raw)
  } catch {
    throw new Error(
      "DATABASE_URL must be a valid MySQL URL. URL-encode special characters in credentials."
    )
  }
  if (url.protocol !== "mysql:" || !url.hostname || !url.pathname.slice(1)) {
    throw new Error(
      "DATABASE_URL must use mysql:// and include a host and database name."
    )
  }
  if (decodeURIComponent(url.password) === "YOUR_MYSQL_PASSWORD") {
    throw new Error(
      "Replace YOUR_MYSQL_PASSWORD in .env with your actual MySQL password (URL-encoded)."
    )
  }
  const sslMode = (
    url.searchParams.get("ssl") ??
    url.searchParams.get("ssl-mode") ??
    url.searchParams.get("sslaccept") ??
    ""
  )
    .trim()
    .toLowerCase()
  const ssl = [
    "true",
    "1",
    "required",
    "strict",
    "verify_ca",
    "verify_identity",
  ].includes(sslMode)
    ? { rejectUnauthorized: true }
    : sslMode === "accept_invalid_certs"
      ? { rejectUnauthorized: process.env.NODE_ENV === "production" }
      : undefined
  const local = ["localhost", "127.0.0.1", "::1"].includes(url.hostname)
  connection = await mariadb.createConnection({
    host: url.hostname,
    port: Number(url.port) || 3306,
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database: url.pathname.slice(1),
    connectTimeout: 5000,
    allowPublicKeyRetrieval: url.searchParams.has("allowPublicKeyRetrieval")
      ? url.searchParams.get("allowPublicKeyRetrieval") === "true"
      : local || process.env.NODE_ENV !== "production",
    ...(ssl ? { ssl } : {}),
  })
  await connection.query("SELECT 1")
  console.log("Database connection OK.")
} catch (error) {
  const hints = {
    ER_ACCESS_DENIED_ERROR:
      "MySQL rejected the credentials. Correct the username/password in DATABASE_URL.",
    ER_BAD_DB_ERROR:
      "The database does not exist. Run pnpm run db:deploy to create it and apply migrations.",
    ECONNREFUSED:
      "MySQL is not listening at the configured host/port. Start your local database service.",
    ENOTFOUND:
      "The database hostname could not be resolved. Check DATABASE_URL.",
    ETIMEDOUT:
      "The database connection timed out. Check the host, port and database service.",
    EPERM:
      "This environment does not permit connecting to the database. Run this check from your local terminal.",
  }
  // Driver messages may contain credentials; print only known codes and our own errors.
  console.error(
    `Database check failed: ${hints[error.code] ?? (error.code ? `Connection error ${error.code}. Check your MySQL configuration.` : error.message)}`
  )
  process.exitCode = 1
} finally {
  if (connection) await connection.end()
}
