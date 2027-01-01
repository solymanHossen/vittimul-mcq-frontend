"use client"


import { useCallback, useEffect, useId, useRef, useState } from "react"
import api from "@/lib/api"
import { cn } from "@/lib/utils"
import {
  formatVideoDuration,
  getYouTubeEmbedUrl,
  getYouTubeWatchUrl,
} from "@/lib/youtube"
import type { UserVideoProgressSummary, VideoLesson } from "@/types/domain"
import { Progress } from "@/components/ui/progress"
import { ExternalLink } from "lucide-react"

interface YouTubePlayerInstance {
  getCurrentTime?: () => number
  getDuration?: () => number
  getPlayerState?: () => number
  destroy?: () => void
}

interface YouTubeNamespace {
  Player: new (
    element: HTMLElement | string,
    config: {
      videoId: string
      host?: string
      playerVars?: Record<string, string | number>
      events?: {
        onReady?: (event: { target: YouTubePlayerInstance }) => void
        onStateChange?: (event: {
          data: number
          target: YouTubePlayerInstance
        }) => void
      }
    }
  ) => YouTubePlayerInstance
  PlayerState?: {
    ENDED: number
    PLAYING: number
    PAUSED: number
  }
}

declare global {
  interface Window {
    YT?: YouTubeNamespace
    onYouTubeIframeAPIReady?: () => void
  }
}

let ytApiPromise: Promise<YouTubeNamespace | null> | null = null

function loadYouTubeIframeApi(): Promise<YouTubeNamespace | null> {
  if (typeof window === "undefined") return Promise.resolve(null)
  if (window.YT?.Player) return Promise.resolve(window.YT)
  if (ytApiPromise) return ytApiPromise

  ytApiPromise = new Promise<YouTubeNamespace | null>((resolve) => {
    const timeout = window.setTimeout(() => {
      if (window.YT?.Player) {
        resolve(window.YT)
      } else {
        ytApiPromise = null
        resolve(null)
      }
    }, 6000)

    const finish = () => {
      window.clearTimeout(timeout)
      if (window.YT?.Player) {
        resolve(window.YT)
      } else {
        ytApiPromise = null
        resolve(null)
      }
    }

    const previousCallback = window.onYouTubeIframeAPIReady
    window.onYouTubeIframeAPIReady = () => {
      previousCallback?.()
      finish()
    }

    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://www.youtube.com/iframe_api"]'
    )
    if (!existing) {
      const script = document.createElement("script")
      script.src = "https://www.youtube.com/iframe_api"
      script.async = true
      script.onerror = () => {
        window.clearTimeout(timeout)
        ytApiPromise = null
        resolve(null)
      }
      document.head.appendChild(script)
    }
  })

  return ytApiPromise
}

export interface YouTubeLessonPlayerProps {
  video: VideoLesson
  initialProgress?: UserVideoProgressSummary | null
  requiredWatchPercent?: number
  requireWatch?: boolean
  onProgressChange?: (progress: UserVideoProgressSummary) => void
  className?: string
}

export function YouTubeLessonPlayer({
  video,
  initialProgress = null,
  requiredWatchPercent = 80,
  requireWatch = false,
  onProgressChange,
  className,
}: YouTubeLessonPlayerProps) {
  const hostId = useId().replace(/:/g, "_")
  const containerRef = useRef<HTMLDivElement | null>(null)
  const playerRef = useRef<YouTubePlayerInstance | null>(null)

  const [apiFallback, setApiFallback] = useState(false)
  const [playerStatus, setPlayerStatus] = useState<
    "ready" | "playing" | "paused" | "ended"
  >("ready")
  const [watchedSec, setWatchedSec] = useState(
    initialProgress?.watchedSec ?? 0
  )
  const [durationSec, setDurationSec] = useState(
    Math.max(initialProgress?.durationSec ?? 0, video.durationSec ?? 0)
  )
  const [watchPercent, setWatchPercent] = useState(
    initialProgress?.watchPercent ?? 0
  )
  const [syncing, setSyncing] = useState(false)

  const pendingDeltaRef = useRef(0)
  const lastPositionRef = useRef(initialProgress?.lastPositionSec ?? 0)
  const durationRef = useRef(
    Math.max(initialProgress?.durationSec ?? 0, video.durationSec ?? 0)
  )
  const watchedSecRef = useRef(initialProgress?.watchedSec ?? 0)
  const watchPercentRef = useRef(initialProgress?.watchPercent ?? 0)
  const crossedThresholdRef = useRef(
    (initialProgress?.watchPercent ?? 0) >= requiredWatchPercent
  )
  const onProgressChangeRef = useRef(onProgressChange)
  const inFlightSyncRef = useRef(false)

  useEffect(() => {
    onProgressChangeRef.current = onProgressChange
  }, [onProgressChange])

  useEffect(() => {
    pendingDeltaRef.current = 0
    lastPositionRef.current = initialProgress?.lastPositionSec ?? 0
    durationRef.current = Math.max(
      initialProgress?.durationSec ?? 0,
      video.durationSec ?? 0
    )
    watchedSecRef.current = initialProgress?.watchedSec ?? 0
    watchPercentRef.current = initialProgress?.watchPercent ?? 0
    crossedThresholdRef.current =
      (initialProgress?.watchPercent ?? 0) >= requiredWatchPercent
  }, [
    video.id,
    video.durationSec,
    initialProgress?.durationSec,
    initialProgress?.lastPositionSec,
    initialProgress?.watchedSec,
    initialProgress?.watchPercent,
    requiredWatchPercent,
  ])

  const syncProgressToServer = useCallback(
    async (ended = false) => {
      const delta = pendingDeltaRef.current
      if (!ended && delta <= 0) return
      if (inFlightSyncRef.current && !ended) return

      pendingDeltaRef.current = 0
      inFlightSyncRef.current = true
      setSyncing(true)

      try {
        const res = await api.post<{ progress: UserVideoProgressSummary }>(
          `/videos/${video.id}/progress`,
          {
            watchedDeltaSec: delta,
            currentTimeSec: lastPositionRef.current,
            durationSec: durationRef.current > 0 ? durationRef.current : undefined,
            ended,
          }
        )
        const saved = res.data.progress
        watchedSecRef.current = Math.max(watchedSecRef.current, saved.watchedSec)
        durationRef.current = Math.max(durationRef.current, saved.durationSec)
        watchPercentRef.current = Math.max(
          watchPercentRef.current,
          saved.watchPercent
        )
        setWatchedSec(watchedSecRef.current)
        setDurationSec(durationRef.current)
        setWatchPercent(watchPercentRef.current)
        onProgressChangeRef.current?.(saved)
      } catch {
        // Re-queue unsent delta for next heartbeat
        pendingDeltaRef.current = Math.min(30, pendingDeltaRef.current + delta)
      } finally {
        inFlightSyncRef.current = false
        setSyncing(false)
      }
    },
    [video.id]
  )

  useEffect(() => {
    let cancelled = false
    let tickTimer: number | null = null

    const stopTicker = () => {
      if (tickTimer !== null) {
        window.clearInterval(tickTimer)
        tickTimer = null
      }
    }

    const startTicker = () => {
      stopTicker()
      tickTimer = window.setInterval(() => {
        const player = playerRef.current
        if (!player) return
        const state = player.getPlayerState?.()
        if (state !== 1) return

        const currentTime = Math.floor(player.getCurrentTime?.() ?? 0)
        const reportedDuration = Math.floor(player.getDuration?.() ?? 0)
        if (reportedDuration >= 5 && reportedDuration !== durationRef.current) {
          durationRef.current = reportedDuration
          setDurationSec(reportedDuration)
        }

        lastPositionRef.current = Math.max(0, currentTime)
        pendingDeltaRef.current += 1
        watchedSecRef.current =
          durationRef.current > 0
            ? Math.min(durationRef.current, watchedSecRef.current + 1)
            : watchedSecRef.current + 1

        const computedPct =
          durationRef.current > 0
            ? Math.min(
                100,
                Math.round((watchedSecRef.current / durationRef.current) * 100)
              )
            : watchedSecRef.current >= 30
              ? 100
              : Math.min(95, Math.round((watchedSecRef.current / 30) * 100))

        const nextPct = Math.max(watchPercentRef.current, computedPct)
        watchPercentRef.current = nextPct
        setWatchedSec(watchedSecRef.current)
        setWatchPercent(nextPct)

        const justCrossedGate =
          !crossedThresholdRef.current && nextPct >= requiredWatchPercent
        if (justCrossedGate) {
          crossedThresholdRef.current = true
          void syncProgressToServer(false)
        } else if (pendingDeltaRef.current >= 8) {
          void syncProgressToServer(false)
        }
      }, 1000)
    }

    void loadYouTubeIframeApi().then((YT) => {
      if (cancelled) return
      if (!YT?.Player || !containerRef.current) {
        setApiFallback(true)
        return
      }

      const mountEl = document.createElement("div")
      mountEl.id = `yt_${hostId}`
      mountEl.className = "size-full"
      containerRef.current.innerHTML = ""
      containerRef.current.appendChild(mountEl)

      const startAt =
        initialProgress &&
        initialProgress.lastPositionSec > 5 &&
        initialProgress.watchPercent < 98
          ? Math.floor(initialProgress.lastPositionSec)
          : 0

      try {
        playerRef.current = new YT.Player(mountEl, {
          videoId: video.youtubeVideoId,
          host: "https://www.youtube-nocookie.com",
          playerVars: {
            rel: 0,
            modestbranding: 1,
            playsinline: 1,
            start: startAt,
            origin: window.location.origin,
          },
          events: {
            onReady: (event) => {
              if (cancelled) return
              const dur = Math.floor(event.target.getDuration?.() ?? 0)
              if (dur >= 5) {
                durationRef.current = Math.max(durationRef.current, dur)
                setDurationSec(durationRef.current)
              }
            },
            onStateChange: (event) => {
              if (cancelled) return
              if (event.data === 1) {
                setPlayerStatus("playing")
                startTicker()
              } else if (event.data === 2) {
                setPlayerStatus("paused")
                stopTicker()
                void syncProgressToServer(false)
              } else if (event.data === 0) {
                setPlayerStatus("ended")
                stopTicker()
                void syncProgressToServer(true)
              }
            },
          },
        })
      } catch {
        setApiFallback(true)
      }
    })

    return () => {
      cancelled = true
      stopTicker()
      if (pendingDeltaRef.current > 0) {
        void syncProgressToServer(false)
      }
      try {
        playerRef.current?.destroy?.()
      } catch {
        // ignore cleanup errors
      }
      playerRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [video.id, video.youtubeVideoId, hostId, requiredWatchPercent, syncProgressToServer])

  const effectiveRequired = Math.max(0, Math.min(100, requiredWatchPercent))
  const isUnlocked = !requireWatch || watchPercent >= effectiveRequired

  return (
    <div className={cn("flex min-w-0 flex-col gap-2.5", className)}>
      {/* 16:9 YouTube Player Frame */}
      <div className="relative aspect-video w-full overflow-hidden rounded-lg border border-border bg-muted shadow-2xs">
        {apiFallback ? (
          <iframe
            title={video.title}
            src={getYouTubeEmbedUrl(video.youtubeVideoId, {
              startSec: initialProgress?.lastPositionSec,
              enableJsApi: true,
            })}
            className="size-full border-0"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
          />
        ) : (
          <div ref={containerRef} className="size-full" />
        )}
      </div>

      <div className="flex items-center gap-2.5 px-0.5 text-sm font-bold tabular-nums sm:gap-3">
        <span className="shrink-0 whitespace-nowrap text-muted-foreground">
          {formatVideoDuration(watchedSec)}
          {durationSec > 0 ? ` / ${formatVideoDuration(durationSec)}` : ""}
        </span>
        <Progress
          value={watchPercent}
          label={`${video.title} watch progress`}
          className="h-1.5 min-w-4 flex-1"
          indicatorClassName={watchPercent >= effectiveRequired ? "bg-success" : "bg-primary"}
        />
        <span className={cn("shrink-0 text-sm font-extrabold", isUnlocked && watchPercent >= effectiveRequired ? "text-success" : "text-foreground")}>
          {watchPercent}%
          {requireWatch && <span className="ml-1 text-xs font-bold text-muted-foreground">/ {effectiveRequired}%</span>}
        </span>
        <a
          href={getYouTubeWatchUrl(video.youtubeVideoId)}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Open lesson on YouTube"
          className="inline-flex size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <ExternalLink className="size-3.5" aria-hidden="true" />
        </a>
        <span className="sr-only" role="status">
          {syncing ? "Saving progress" : playerStatus === "paused" ? "Paused" : playerStatus === "playing" ? "Playing" : ""}
          {requireWatch && watchPercent < effectiveRequired ? ". Watch the lesson to unlock the exam; seeking ahead does not count." : ""}
        </span>
      </div>
    </div>
  )
}
