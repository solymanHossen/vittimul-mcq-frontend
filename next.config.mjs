import { networkInterfaces } from "node:os"
import { dirname } from "node:path"
import { fileURLToPath } from "node:url"
import { APP_CSP, getBaseSecurityHeaders } from "./lib/security-headers.mjs"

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
  // Cap Next.js in-memory cache to 16 MB for 2 GB RAM shared hosting safety (default is 50 MB)
  cacheMaxMemorySize: 16 * 1024 * 1024,
  reactCompiler: true,
  cacheComponents: true,
  partialPrefetching: true,
  images: {
    unoptimized: true,
  },
  // Strip unused native image binaries & dev/test files from standalone deploy bundle (saves ~20 MB disk)
  outputFileTracingExcludes: {
    "*": [
      "node_modules/sharp/**/*",
      "node_modules/@img/**/*",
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
    return [
      {
        source: "/(.*)",
        headers: [
          ...getBaseSecurityHeaders(process.env.NODE_ENV === "production"),
          { key: "Content-Security-Policy", value: APP_CSP },
        ],
      },
    ]
  },
}

export default nextConfig
