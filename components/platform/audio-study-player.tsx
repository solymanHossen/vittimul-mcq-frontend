"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { hasBanglaText } from "@/lib/bangla"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import {
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Volume2,
  X,
} from "lucide-react"

export interface AudioQuestionItem {
  id: string
  statement: string
  options?: Array<{ optionKey: string; label: string; isCorrect?: boolean }>
  correctLabel?: string
  explanation?: string
}

const SPEEDS = [0.85, 1, 1.25, 1.5] as const

function isSpeechSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    "speechSynthesis" in window &&
    typeof SpeechSynthesisUtterance !== "undefined"
  )
}

function pickVoice(targetLang: string): SpeechSynthesisVoice | null {
  if (!isSpeechSupported()) return null
  try {
    const voices = window.speechSynthesis.getVoices()
    if (!voices || voices.length === 0) return null
    const lowerTarget = targetLang.toLowerCase()
    const prefix = lowerTarget.split("-")[0] ?? lowerTarget
    return (
      voices.find((v) => v.lang.toLowerCase() === lowerTarget) ??
      voices.find((v) => v.lang.toLowerCase().startsWith(`${prefix}-`)) ??
      voices.find((v) => v.lang.toLowerCase() === prefix) ??
      null
    )
  } catch {
    return null
  }
}

export function AudioStudyPlayer({
  queue,
  startIndex = 0,
  autoPlay = true,
  embedded = false,
  onClose,
}: {
  queue: AudioQuestionItem[]
  startIndex?: number
  autoPlay?: boolean
  embedded?: boolean
  onClose: () => void
}) {
  const speechAvailable = isSpeechSupported()
  const [index, setIndex] = useState(
    Math.min(Math.max(0, startIndex), Math.max(0, queue.length - 1))
  )
  const [isPlaying, setIsPlaying] = useState(autoPlay && speechAvailable)
  const [speedIdx, setSpeedIdx] = useState(1)
  const [readAnswer, setReadAnswer] = useState(true)

  // Retain active utterance in a ref (avoids Chromium GC bug that drops onend)
  // and guard callbacks with a monotonic sequence token so cancel() races never stop new playback.
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null)
  const sessionSeqRef = useRef(0)

  const safeIndex =
    queue.length > 0 ? Math.min(Math.max(0, index), queue.length - 1) : 0
  const current = queue[safeIndex] ?? null
  const rate = SPEEDS[speedIdx] ?? 1

  const stopSpeech = useCallback(() => {
    sessionSeqRef.current += 1
    utteranceRef.current = null
    if (isSpeechSupported()) {
      try {
        window.speechSynthesis.cancel()
      } catch {
        // ignore browser speech errors
      }
    }
  }, [])

  const speakCurrent = useCallback(
    (item: AudioQuestionItem, itemIndex: number) => {
      if (!isSpeechSupported()) {
        return
      }
      stopSpeech()
      const seq = sessionSeqRef.current

      const parts: string[] = [item.statement]
      if (readAnswer && item.correctLabel) {
        parts.push(
          hasBanglaText(item.statement)
            ? `সঠিক উত্তর: ${item.correctLabel}।`
            : `Correct answer: ${item.correctLabel}.`
        )
      }
      if (readAnswer && item.explanation) {
        parts.push(item.explanation.slice(0, 320))
      }

      try {
        const utterance = new SpeechSynthesisUtterance(parts.join(" "))
        const targetLang = hasBanglaText(item.statement) ? "bn-BD" : "en-US"
        utterance.lang = targetLang
        const voice = pickVoice(targetLang)
        if (voice) {
          utterance.voice = voice
        }
        utterance.rate = rate

        utterance.onend = () => {
          if (sessionSeqRef.current !== seq) return
          if (itemIndex + 1 < queue.length) {
            setIndex(itemIndex + 1)
          } else {
            setIsPlaying(false)
          }
        }

        utterance.onerror = (event) => {
          if (sessionSeqRef.current !== seq) return
          const code = event?.error
          if (code === "interrupted" || code === "canceled") return
          setIsPlaying(false)
        }

        utteranceRef.current = utterance
        window.speechSynthesis.speak(utterance)
      } catch {
        if (sessionSeqRef.current === seq) {
          setIsPlaying(false)
        }
      }
    },
    [queue.length, rate, readAnswer, stopSpeech]
  )

  useEffect(() => {
    if (isPlaying && current && speechAvailable) {
      speakCurrent(current, safeIndex)
    } else {
      stopSpeech()
    }
    return () => {
      stopSpeech()
    }
  }, [current, isPlaying, safeIndex, speakCurrent, speechAvailable, stopSpeech])

  if (!current) return null

  return (
    <div
      role="region"
      aria-label="Audio question player"
      className={cn(
        "rounded-xl border border-primary/30 bg-surface-elevated/95 p-3.5 shadow-xl backdrop-blur-md",
        embedded
          ? "w-full"
          : "fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom,0px)+0.5rem)] z-40 mx-auto w-[min(42rem,calc(100vw-1.5rem))] md:bottom-4"
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-text">
            <Volume2 className="size-4.5" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <Badge
                variant="accent"
                className="rounded-sm px-1.5 py-0 text-[11px] font-extrabold tabular-nums"
              >
                {safeIndex + 1} / {queue.length}
              </Badge>
              <span className="text-xs font-semibold text-muted-foreground">
                {speechAvailable
                  ? "Audio Study Playlist"
                  : "এই ব্রাউজারে অডিও সাপোর্ট নেই"}
              </span>
            </div>
            <p className="mt-0.5 truncate text-sm font-bold text-foreground">
              {current.statement}
            </p>
          </div>
        </div>

        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          aria-label="Close audio player"
          onClick={() => {
            stopSpeech()
            onClose()
          }}
          className="size-8 shrink-0 rounded-md text-muted-foreground hover:text-foreground"
        >
          <X className="size-4" aria-hidden="true" />
        </Button>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2.5">
        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="xs"
            disabled={!speechAvailable}
            onClick={() => setSpeedIdx((prev) => (prev + 1) % SPEEDS.length)}
            className="h-8 rounded-md px-2 text-xs font-extrabold tabular-nums"
            title="Playback speed"
          >
            {rate}x
          </Button>
          <Button
            type="button"
            variant={readAnswer ? "default" : "outline"}
            size="xs"
            disabled={!speechAvailable}
            onClick={() => setReadAnswer((prev) => !prev)}
            className="h-8 rounded-md px-2.5 text-xs font-bold"
          >
            {readAnswer ? "উত্তরসহ পড়ুন" : "শুধু প্রশ্ন"}
          </Button>
        </div>

        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="icon-xs"
            aria-label="Previous question"
            disabled={!speechAvailable || safeIndex <= 0}
            onClick={() => {
              setIndex((i) => Math.max(0, i - 1))
              setIsPlaying(true)
            }}
            className="size-8 rounded-md"
          >
            <SkipBack className="size-3.5" aria-hidden="true" />
          </Button>

          <Button
            type="button"
            size="icon-sm"
            disabled={!speechAvailable}
            aria-label={isPlaying ? "Pause audio" : "Play audio"}
            onClick={() => setIsPlaying((p) => !p)}
            className={cn("size-9 rounded-full")}
          >
            {isPlaying ? (
              <Pause className="size-4" aria-hidden="true" />
            ) : (
              <Play className="size-4" aria-hidden="true" />
            )}
          </Button>

          <Button
            type="button"
            variant="outline"
            size="icon-xs"
            aria-label="Next question"
            disabled={!speechAvailable || safeIndex >= queue.length - 1}
            onClick={() => {
              setIndex((i) => Math.min(queue.length - 1, i + 1))
              setIsPlaying(true)
            }}
            className="size-8 rounded-md"
          >
            <SkipForward className="size-3.5" aria-hidden="true" />
          </Button>
        </div>
      </div>
    </div>
  )
}
