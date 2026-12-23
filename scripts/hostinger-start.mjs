/**
 * Hostinger Premium Shared Hosting (Phusion Passenger / Node.js Web App)
 * startup entrypoint for Next.js standalone server (Node.js 24 + pnpm).
 *
 * Works for BOTH deployment methods:
 *   - Method A (GitHub Actions standalone deploy): ./server.js
 *   - Method B (Hostinger hPanel Git build):       ./.next/standalone/server.js
 *
 * Set this file as the Entry / Startup File in Hostinger hPanel:
 *   scripts/hostinger-start.mjs
 *
 * Note: Set NODE_OPTIONS=--max-old-space-size=640 in Hostinger hPanel
 * environment variables (V8 heap limits cannot be changed after boot).
 */
import { existsSync } from "node:fs"
import { dirname, resolve } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"

// Keep libuv thread pool small inside shared hosting process limits
process.env.UV_THREADPOOL_SIZE = process.env.UV_THREADPOOL_SIZE || "2"
process.env.NODE_ENV = process.env.NODE_ENV || "production"

const __dirname = dirname(fileURLToPath(import.meta.url))
const appRoot = resolve(__dirname, "..")

// Match Next.js / prisma.config.ts env precedence:
// - Existing process env vars (from hPanel / Passenger) always win.
// - In production, only load .env so a stray .env.local can never override prod.
const envFiles =
  process.env.NODE_ENV === "production" ? [".env"] : [".env.local", ".env"]
for (const filename of envFiles) {
  const filePath = resolve(appRoot, filename)
  if (existsSync(filePath) && typeof process.loadEnvFile === "function") {
    try {
      process.loadEnvFile(filePath)
    } catch {
      // Ignore malformed optional lines; env validation reports missing required vars
    }
  }
}

process.env.HOSTNAME = process.env.HOSTNAME || "0.0.0.0"
process.env.PORT = process.env.PORT || "3000"

const candidates = [
  resolve(appRoot, "server.js"),
  resolve(appRoot, ".next", "standalone", "server.js"),
]
const serverEntry = candidates.find((candidate) => existsSync(candidate))

if (!serverEntry) {
  console.error(
    `[hostinger-start] Missing standalone server entry. Checked: ${candidates.join(", ")}. Run "pnpm run build:hostinger" or deploy the standalone bundle.`
  )
  process.exit(1)
}

process.on("unhandledRejection", (reason) => {
  console.error("[hostinger-start] unhandledRejection:", reason)
})

console.log(
  `[hostinger-start] Starting Node ${process.version} (${process.env.NODE_ENV}) -> ${serverEntry}`
)

await import(pathToFileURL(serverEntry).href)
