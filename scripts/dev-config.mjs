import { existsSync, readFileSync, writeFileSync, chmodSync } from "node:fs"
import { resolve } from "node:path"
import { randomBytes } from "node:crypto"
import dotenv from "dotenv"

const secret = () => randomBytes(32).toString("hex")

export function initializeDevEnvironment(root) {
  const databaseFile = resolve(root, ".env.development-db")
  const localFile = resolve(root, ".env.local")
  // A setup rerun must retain credentials for the persistent Docker volume.
  if (!existsSync(databaseFile)) {
    writeFileSync(
      databaseFile,
      [
        "# Generated local Docker database credentials; do not commit.",
        `MYSQL_ROOT_PASSWORD=${secret()}`,
        "MYSQL_DATABASE=vittimul_mcq_dev",
        "MYSQL_USER=vittimul_dev",
        `MYSQL_PASSWORD=${secret()}`,
        "",
      ].join("\n"),
      { flag: "wx", mode: 0o600 }
    )
  }
  const database = dotenv.parse(readFileSync(databaseFile))
  for (const key of [
    "MYSQL_ROOT_PASSWORD",
    "MYSQL_DATABASE",
    "MYSQL_USER",
    "MYSQL_PASSWORD",
  ]) {
    if (!database[key])
      throw new Error(`Missing ${key} in .env.development-db.`)
  }
  const databaseUrl = `mysql://${encodeURIComponent(database.MYSQL_USER)}:${encodeURIComponent(database.MYSQL_PASSWORD)}@127.0.0.1:3307/${database.MYSQL_DATABASE}`
  if (existsSync(localFile)) {
    const existing = dotenv.parse(readFileSync(localFile))
    if (existing.DATABASE_URL !== databaseUrl) {
      throw new Error(
        ".env.local already targets another database. Back it up and remove it before using this isolated development setup."
      )
    }
  } else {
    let content = readFileSync(resolve(root, ".env.example"), "utf8")
    const settings = {
      DATABASE_URL: databaseUrl,
      AUTH_SECRET: secret(),
      AUTH_REFRESH_SECRET: secret(),
      TRUST_PROXY: "false",
      ALLOW_MOCK_EMAIL: "true",
      ALLOW_MOCK_SMS: "true",
    }
    for (const [key, value] of Object.entries(settings)) {
      content = content.replace(
        new RegExp(`^${key}=.*$`, "m"),
        `${key}=${value}`
      )
    }
    content += [
      "",
      "# Local demo accounts only; never use these in production.",
      "SEED_ADMIN_PASSWORD=Admin123!",
      "SEED_STUDENT_PASSWORD=Student123!",
      "SEED_PEER_PASSWORD=PeerPass123!",
      "",
    ].join("\n")
    writeFileSync(localFile, content, { flag: "wx", mode: 0o600 })
  }
  chmodSync(databaseFile, 0o600)
  chmodSync(localFile, 0o600)
  return { databaseUrl, localFile }
}
