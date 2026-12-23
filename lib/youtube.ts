const YOUTUBE_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/

/**
 * Extracts a canonical 11-character YouTube video ID from any standard YouTube URL
 * (watch, youtu.be, embed, nocookie, shorts, live, mobile) or a raw 11-char video ID.
 */
export function extractYouTubeVideoId(rawInput: string | null | undefined): string | null {
  if (!rawInput) return null
  const trimmed = rawInput.trim()
  if (!trimmed) return null

  if (YOUTUBE_ID_PATTERN.test(trimmed)) {
    return trimmed
  }

  let candidateUrl = trimmed
  if (!/^https?:\/\//i.test(candidateUrl)) {
    candidateUrl = `https://${candidateUrl}`
  }

  let parsed: URL
  try {
    parsed = new URL(candidateUrl)
  } catch {
    return null
  }

  const host = parsed.hostname.toLowerCase().replace(/^www\./, "")
  const segments = parsed.pathname.split("/").filter(Boolean)

  if (host === "youtu.be") {
    const id = segments[0] ?? ""
    return YOUTUBE_ID_PATTERN.test(id) ? id : null
  }

  if (
    host === "youtube.com" ||
    host === "m.youtube.com" ||
    host === "music.youtube.com" ||
    host === "youtube-nocookie.com"
  ) {
    const queryId = parsed.searchParams.get("v")
    if (queryId && YOUTUBE_ID_PATTERN.test(queryId)) {
      return queryId
    }

    if (
      segments.length >= 2 &&
      (segments[0] === "embed" ||
        segments[0] === "shorts" ||
        segments[0] === "live" ||
        segments[0] === "v")
    ) {
      const id = segments[1] ?? ""
      return YOUTUBE_ID_PATTERN.test(id) ? id : null
    }
  }

  return null
}

export function isValidYouTubeInput(rawInput: string | null | undefined): boolean {
  return extractYouTubeVideoId(rawInput) !== null
}

export function getYouTubeEmbedUrl(
  videoId: string,
  options?: {
    startSec?: number
    enableJsApi?: boolean
    origin?: string
  }
): string {
  const params = new URLSearchParams({
    rel: "0",
    modestbranding: "1",
    playsinline: "1",
  })

  if (options?.enableJsApi) {
    params.set("enablejsapi", "1")
  }
  if (options?.origin) {
    params.set("origin", options.origin)
  }
  if (
    typeof options?.startSec === "number" &&
    Number.isFinite(options.startSec) &&
    options.startSec > 0
  ) {
    params.set("start", String(Math.floor(options.startSec)))
  }

  return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}?${params.toString()}`
}

export function getYouTubeWatchUrl(videoId: string, startSec?: number): string {
  const params = new URLSearchParams({ v: videoId })
  if (
    typeof startSec === "number" &&
    Number.isFinite(startSec) &&
    startSec > 0
  ) {
    params.set("t", `${Math.floor(startSec)}s`)
  }
  return `https://www.youtube.com/watch?${params.toString()}`
}

export function getYouTubeThumbnailUrl(
  videoId: string,
  quality: "hqdefault" | "mqdefault" | "sddefault" = "hqdefault"
): string {
  return `https://i.ytimg.com/vi/${encodeURIComponent(videoId)}/${quality}.jpg`
}

export function formatVideoDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(totalSeconds) ? totalSeconds : 0))
  const hours = Math.floor(safe / 3600)
  const mins = Math.floor((safe % 3600) / 60)
  const secs = safe % 60
  const pad = (n: number) => String(n).padStart(2, "0")
  if (hours > 0) {
    return `${hours}:${pad(mins)}:${pad(secs)}`
  }
  return `${pad(mins)}:${pad(secs)}`
}
