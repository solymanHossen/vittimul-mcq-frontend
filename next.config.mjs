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
  reactCompiler: true,
  cacheComponents: true,
  partialPrefetching: true,
  images: {
    unoptimized: true,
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
