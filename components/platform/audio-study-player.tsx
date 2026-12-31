"use client"

import { useCallback, useEffect, useState } from "react"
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
  const [index, setIndex] = useState(
    Math.min(Math.max(0, startIndex), Math.max(0, queue.length - 1))
  )
  const [isPlaying, setIsPlaying] = useState(autoPlay)
  const [speedIdx, setSpeedIdx] = useState(1)
  const [readAnswer, setReadAnswer] = useState(true)

  const current = queue[index] ?? null
  const rate = SPEEDS[speedIdx] ?? 1

  const stopSpeech = useCallback(() => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel()
      } catch {
        // ignore browser speech errors
      }
    }
  }, [])

  const speakCurrent = useCallback(
    (item: AudioQuestionItem, itemIndex: number) => {
      if (typeof window === "undefined" || !("speechSynthesis" in window)) {
        return
      }
      stopSpeech()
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
      const utterance = new SpeechSynthesisUtterance(parts.join(" "))
      utterance.lang = hasBanglaText(item.statement) ? "bn-BD" : "en-US"
      utterance.rate = rate
      utterance.onend = () => {
        if (itemIndex + 1 < queue.length) {
          setIndex(itemIndex + 1)
        } else {
          setIsPlaying(false)
        }
      }
      utterance.onerror = () => {
        setIsPlaying(false)
      }
      window.speechSynthesis.speak(utterance)
    },
    [queue.length, rate, readAnswer, stopSpeech]
  )

  useEffect(() => {
    if (isPlaying && current) {
      speakCurrent(current, index)
    } else {
      stopSpeech()
    }
    return () => {
      stopSpeech()
    }
  }, [current, index, isPlaying, speakCurrent, stopSpeech])

  if (!current) return null

  return (
    <div
      role="region"
      aria-label="Audio question player"
      className={cn(
        "rounded-xl border border-primary/30 bg-surface-elevated/95 p-3.5 shadow-xl backdrop-blur-md",
        embedded
          ? "w-full"
          : "fixed inset-x-0 bottom-16 z-40 mx-auto w-[min(42rem,calc(100vw-1.5rem))] md:bottom-4"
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
                {index + 1} / {queue.length}
              </Badge>
              <span className="text-xs font-semibold text-muted-foreground">
                Audio Study Playlist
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
            disabled={index <= 0}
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
            disabled={index >= queue.length - 1}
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
