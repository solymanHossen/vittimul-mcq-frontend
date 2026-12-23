/**
 * Prepares .next/standalone/ for Hostinger hPanel direct Git builds (Method B)
 * and CI/CD standalone bundles (Method A).
 *
 * - Copies .next/static/ and public/ into .next/standalone/
 * - Strips .env*, *.map, .DS_Store, and any pnpm-traced sharp/@img/jsdom leftovers
 */
import { cpSync, existsSync, readdirSync, rmSync, statSync } from "node:fs"
import { resolve } from "node:path"

const root = process.cwd()
const standaloneDir = resolve(root, ".next", "standalone")
const staticSrc = resolve(root, ".next", "static")
const staticDest = resolve(standaloneDir, ".next", "static")
const publicSrc = resolve(root, "public")
const publicDest = resolve(standaloneDir, "public")

if (!existsSync(resolve(standaloneDir, "server.js"))) {
  console.error(
    `[prepare-standalone] Missing ${resolve(standaloneDir, "server.js")}. Run "pnpm run build" first.`
  )
  process.exit(1)
}

// 1. Copy hashed client assets and public files
if (existsSync(staticSrc)) {
  rmSync(staticDest, { recursive: true, force: true })
  cpSync(staticSrc, staticDest, { recursive: true })
}
if (existsSync(publicSrc)) {
  rmSync(publicDest, { recursive: true, force: true })
  cpSync(publicSrc, publicDest, { recursive: true })
}

// 2. Remove any .env* files accidentally copied into standalone output
for (const entry of readdirSync(standaloneDir)) {
  if (entry === ".env" || entry.startsWith(".env.")) {
    rmSync(resolve(standaloneDir, entry), { force: true })
  }
}

// 3. Recursively strip *.map and .DS_Store files
function stripJunk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = resolve(dir, entry.name)
    if (entry.isSymbolicLink()) continue
    if (entry.isDirectory()) {
      stripJunk(full)
    } else if (entry.name.endsWith(".map") || entry.name === ".DS_Store") {
      rmSync(full, { force: true })
    }
  }
}
stripJunk(standaloneDir)

// 4. Defensively remove any pnpm-traced sharp / @img / jsdom / isomorphic-dompurify folders
const pnpmDir = resolve(standaloneDir, "node_modules", ".pnpm")
if (existsSync(pnpmDir)) {
  for (const entry of readdirSync(pnpmDir)) {
    if (
      entry.startsWith("sharp@") ||
      entry.startsWith("@img+") ||
      entry.startsWith("jsdom@") ||
      entry.startsWith("isomorphic-dompurify@")
    ) {
      rmSync(resolve(pnpmDir, entry), { recursive: true, force: true })
    }
  }
}

// 5. Print final standalone size
function dirSizeBytes(dir) {
  let total = 0
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = resolve(dir, entry.name)
    if (entry.isSymbolicLink()) continue
    if (entry.isDirectory()) {
      total += dirSizeBytes(full)
    } else {
      try {
        total += statSync(full).size
      } catch {
        // ignore transient file
      }
    }
  }
  return total
}

const sizeMb = (dirSizeBytes(standaloneDir) / (1024 * 1024)).toFixed(1)
console.log(
  `[prepare-standalone] Ready: ${standaloneDir} (${sizeMb} MB, static+public copied, maps/.env stripped)`
)
