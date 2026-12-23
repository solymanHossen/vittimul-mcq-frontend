/**
 * Hostinger Premium Shared Hosting (Phusion Passenger / Node.js App Manager)
 * startup entrypoint for Next.js standalone server.
 *
 * Set this file as the "Application Startup File" in Hostinger hPanel:
 *   scripts/hostinger-start.mjs
 */
import { existsSync } from "node:fs"
import { dirname, resolve } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"

// Keep libuv thread pool small inside shared hosting process limits
process.env.UV_THREADPOOL_SIZE = process.env.UV_THREADPOOL_SIZE || "2"
process.env.NODE_ENV = process.env.NODE_ENV || "production"

const __dirname = dirname(fileURLToPath(import.meta.url))
const appRoot = resolve(__dirname, "..")

// Load server-side env file if Passenger did not already inject variables
for (const filename of [".env.local", ".env"]) {
  const filePath = resolve(appRoot, filename)
  if (existsSync(filePath) && typeof process.loadEnvFile === "function") {
    try {
      process.loadEnvFile(filePath)
    } catch {
      // Ignore malformed optional lines; env validation will report missing required vars
    }
  }
}

process.env.HOSTNAME = process.env.HOSTNAME || "0.0.0.0"
process.env.PORT = process.env.PORT || "3000"

const serverEntry = resolve(appRoot, "server.js")
if (!existsSync(serverEntry)) {
  console.error(
    `[hostinger-start] Missing ${serverEntry}. Deploy the standalone bundle first.`
  )
  process.exit(1)
}

await import(pathToFileURL(serverEntry).href)
