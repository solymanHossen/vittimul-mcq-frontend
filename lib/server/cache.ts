import "server-only"
import { Redis } from "@upstash/redis"
import { env } from "@/lib/env"

interface MemoryCacheEntry {
  value: string
  expiresAt: number
}

const MAX_MEMORY_ENTRIES = 250
const memoryCache = new Map<string, MemoryCacheEntry>()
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

function pruneMemoryCache(now: number): void {
  if (memoryCache.size <= MAX_MEMORY_ENTRIES) return
  for (const [k, entry] of memoryCache.entries()) {
    if (entry.expiresAt <= now) {
      memoryCache.delete(k)
    }
  }
  while (memoryCache.size > MAX_MEMORY_ENTRIES) {
    const firstKey = memoryCache.keys().next().value
    if (!firstKey) break
    memoryCache.delete(firstKey)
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
      memoryCache.delete(namespacedKey)
    }
  }

  const fresh = await loader()
  pruneMemoryCache(now)
  try {
    memoryCache.set(namespacedKey, {
      value: JSON.stringify(fresh),
      expiresAt: now + ttlSeconds * 1000,
    })
  } catch {
    // Ignore unserializable values cleanly
  }
  return fresh
}

export async function invalidateCacheByPrefix(prefix: string): Promise<void> {
  const fullPrefix = `vittimul:cache:${prefix}`
  for (const key of memoryCache.keys()) {
    if (key.startsWith(fullPrefix)) {
      memoryCache.delete(key)
    }
  }

  const redis = getRedisClient()
  if (redis) {
    try {
      const keys = await redis.keys(`${fullPrefix}*`)
      if (keys.length > 0) {
        await redis.del(...keys)
      }
    } catch {
      // Non-fatal cache invalidation error
    }
  }
}
