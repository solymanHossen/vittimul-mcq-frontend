import "server-only"
import { Redis } from "@upstash/redis"
import { env } from "@/lib/env"

interface MemoryCacheEntry {
  value: string
  bytes: number
  expiresAt: number
}

const MAX_MEMORY_ENTRIES = 200
const MAX_MEMORY_BYTES = 8 * 1024 * 1024 // 8 MB hard RAM ceiling for 2GB shared servers
const MAX_SINGLE_ENTRY_BYTES = 512 * 1024 // Skip caching oversized payloads (> 512 KB)
const memoryCache = new Map<string, MemoryCacheEntry>()
let currentMemoryBytes = 0
let cachedRedis: Redis | null = null
let cachedSignature: string | null = null

function getRedisClient(): Redis | null {
  const url = env.UPSTASH_REDIS_REST_URL
  const token = env.UPSTASH_REDIS_REST_TOKEN
  if (!url || !token) return null

  const signature = `${url}:${token}`
  if (cachedRedis && cachedSignature === signature) return cachedRedis

  cachedRedis = new Redis({ url, token })
  cachedSignature = signature
  return cachedRedis
}

function deleteMemoryEntry(key: string): void {
  const existing = memoryCache.get(key)
  if (!existing) return
  currentMemoryBytes = Math.max(0, currentMemoryBytes - existing.bytes)
  memoryCache.delete(key)
}

function pruneMemoryCache(now: number): void {
  if (
    memoryCache.size <= MAX_MEMORY_ENTRIES &&
    currentMemoryBytes <= MAX_MEMORY_BYTES
  ) {
    return
  }
  for (const [k, entry] of memoryCache.entries()) {
    if (entry.expiresAt <= now) {
      deleteMemoryEntry(k)
    }
  }
  while (
    memoryCache.size > MAX_MEMORY_ENTRIES ||
    currentMemoryBytes > MAX_MEMORY_BYTES
  ) {
    const firstKey = memoryCache.keys().next().value
    if (!firstKey) break
    deleteMemoryEntry(firstKey)
  }
}

/**
 * Shared read-through JSON cache powered by Upstash Redis when configured,
 * with a bounded in-memory TTL fallback (capped at 250 entries for 2GB RAM safety).
 */
export async function getOrSetCache<T>(
  key: string,
  ttlSeconds: number,
  loader: () => Promise<T>,
  options?: { bypass?: boolean }
): Promise<T> {
  if (options?.bypass || ttlSeconds <= 0) {
    return loader()
  }

  const namespacedKey = `vittimul:cache:${key}`
  const redis = getRedisClient()
  if (redis) {
    try {
      const hit = await redis.get<T>(namespacedKey)
      if (hit !== null && hit !== undefined) {
        return hit
      }
      const fresh = await loader()
      await redis.set(namespacedKey, fresh, { ex: ttlSeconds }).catch(() => {})
      return fresh
    } catch {
      // Fall through cleanly to local bounded cache / direct loader
    }
  }

  const now = Date.now()
  const memHit = memoryCache.get(namespacedKey)
  if (memHit && memHit.expiresAt > now) {
    try {
      return JSON.parse(memHit.value) as T
    } catch {
      deleteMemoryEntry(namespacedKey)
    }
  }

  const fresh = await loader()
  try {
    const serialized = JSON.stringify(fresh)
    const bytes = Buffer.byteLength(serialized, "utf8")
    if (bytes <= MAX_SINGLE_ENTRY_BYTES) {
      deleteMemoryEntry(namespacedKey)
      memoryCache.set(namespacedKey, {
        value: serialized,
        bytes,
        expiresAt: now + ttlSeconds * 1000,
      })
      currentMemoryBytes += bytes
      pruneMemoryCache(now)
    }
  } catch {
    // Ignore unserializable values cleanly
  }
  return fresh
}

export async function invalidateCacheByPrefix(prefix: string): Promise<void> {
  const fullPrefix = `vittimul:cache:${prefix}`
  for (const key of memoryCache.keys()) {
    if (key.startsWith(fullPrefix)) {
      deleteMemoryEntry(key)
    }
  }

  const redis = getRedisClient()
  if (redis) {
    try {
      let cursor = "0"
      let iterations = 0
      const keysToDelete: string[] = []
      do {
        const [nextCursor, batch] = await redis.scan(cursor, {
          match: `${fullPrefix}*`,
          count: 100,
        })
        if (Array.isArray(batch) && batch.length > 0) {
          keysToDelete.push(...batch)
        }
        cursor = String(nextCursor)
        iterations += 1
      } while (cursor !== "0" && iterations < 20 && keysToDelete.length < 1000)

      if (keysToDelete.length > 0) {
        await redis.del(...keysToDelete)
      }
    } catch {
      // Non-fatal cache invalidation error
    }
  }
}
