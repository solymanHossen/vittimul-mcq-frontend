import { networkInterfaces } from "node:os"
import { dirname } from "node:path"
import { fileURLToPath } from "node:url"
import { getAppCsp, getBaseSecurityHeaders } from "./lib/security-headers.mjs"

const __dirname = dirname(fileURLToPath(import.meta.url))

function getLocalDevOrigins() {
  if (process.env.NODE_ENV !== "development") return []
  try {
    return Object.values(networkInterfaces())
      .flat()
      .filter((iface) => iface && !iface.internal && iface.family === "IPv4")
      .map((iface) => iface.address)
  } catch {
    return []
  }
}

/** @type {import('next').NextConfig} */
const nextConfig = {
  output: "standalone",
  compress: false,
  poweredByHeader: false,
  productionBrowserSourceMaps: false,
  typescript: {
    // Full strict `tsc --noEmit` is enforced in GitHub Actions CI before merging to main.
    // Skip duplicate type-checking inside Hostinger shared-hosting builds so the 640 MB heap cap never OOMs.
    ignoreBuildErrors: process.env.SKIP_BUILD_TYPECHECK === "true",
  },
  // Cap Next.js in-memory cache to 16 MB for 2 GB RAM shared hosting safety (default is 50 MB)
  cacheMaxMemorySize: 16 * 1024 * 1024,
  reactCompiler: true,
  images: {
    unoptimized: true,
  },
  // Strip unused native binaries, jsdom/dompurify bloat, and dev/test files from standalone deploy bundle
  outputFileTracingExcludes: {
    "*": [
      "node_modules/sharp/**/*",
      "node_modules/@img/**/*",
      "node_modules/.pnpm/sharp@*/**/*",
      "node_modules/.pnpm/@img+*/**/*",
      "node_modules/isomorphic-dompurify/**/*",
      "node_modules/jsdom/**/*",
      "node_modules/cssstyle/**/*",
      "node_modules/parse5/**/*",
      "node_modules/html-encoding-sniffer/**/*",
      "node_modules/ws/**/*",
      "node_modules/babel-plugin-react-compiler/**/*",
      "node_modules/@babel/**/*",
      "node_modules/caniuse-lite/**/*",
      "node_modules/postcss/**/*",
      "node_modules/source-map-js/**/*",
      "node_modules/.pnpm/babel-plugin-react-compiler@*/**/*",
      "node_modules/.pnpm/@babel+*/**/*",
      "node_modules/.pnpm/caniuse-lite@*/**/*",
      "tests/**/*",
      "docs/**/*",
      "prisma/seed*.ts",
    ],
  },
  allowedDevOrigins: getLocalDevOrigins(),
  turbopack: {
    root: __dirname,
  },
  async headers() {
    const isProduction = process.env.NODE_ENV === "production"
    return [
      {
        source: "/(.*)",
        headers: [
          ...getBaseSecurityHeaders(isProduction),
          { key: "Content-Security-Policy", value: getAppCsp(isProduction) },
        ],
      },
    ]
  },
}

export default nextConfig
