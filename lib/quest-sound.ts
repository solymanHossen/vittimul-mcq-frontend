"use client"

type SoundKind = "correct" | "combo" | "wrong" | "hint" | "victory" | "heal"

let sharedCtx: AudioContext | null = null

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null
  const AudioCtx =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext
  if (!AudioCtx) return null
  if (!sharedCtx) {
    try {
      sharedCtx = new AudioCtx()
    } catch {
      return null
    }
  }
  if (sharedCtx.state === "suspended") {
    void sharedCtx.resume().catch(() => {})
  }
  return sharedCtx
}

function playTone(
  ctx: AudioContext,
  freq: number,
  startOffsetSec: number,
  durationSec: number,
  type: OscillatorType = "sine",
  gainPeak = 0.08
) {
  const now = ctx.currentTime + startOffsetSec
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(freq, now)

  gain.gain.setValueAtTime(0.0001, now)
  gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.015)
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec)

  osc.connect(gain)
  gain.connect(ctx.destination)
  osc.start(now)
  osc.stop(now + durationSec + 0.02)
}

export function playQuestSound(kind: SoundKind, enabled: boolean): void {
  if (!enabled) return
  const ctx = getAudioContext()
  if (!ctx) return

  try {
    switch (kind) {
      case "correct":
        playTone(ctx, 523.25, 0, 0.11, "triangle", 0.07)
        playTone(ctx, 659.25, 0.07, 0.14, "triangle", 0.08)
        break
      case "combo":
        playTone(ctx, 587.33, 0, 0.09, "triangle", 0.07)
        playTone(ctx, 783.99, 0.06, 0.11, "triangle", 0.08)
        playTone(ctx, 1046.5, 0.12, 0.16, "triangle", 0.08)
        break
      case "wrong":
        playTone(ctx, 220, 0, 0.14, "sine", 0.06)
        playTone(ctx, 185, 0.09, 0.18, "sine", 0.06)
        break
      case "hint":
        playTone(ctx, 440, 0, 0.08, "sine", 0.05)
        playTone(ctx, 554.37, 0.06, 0.1, "sine", 0.05)
        break
      case "heal":
        playTone(ctx, 440, 0, 0.09, "triangle", 0.06)
        playTone(ctx, 554.37, 0.08, 0.09, "triangle", 0.07)
        playTone(ctx, 659.25, 0.16, 0.16, "triangle", 0.08)
        break
      case "victory":
        playTone(ctx, 523.25, 0, 0.1, "triangle", 0.07)
        playTone(ctx, 659.25, 0.09, 0.1, "triangle", 0.07)
        playTone(ctx, 783.99, 0.18, 0.12, "triangle", 0.08)
        playTone(ctx, 1046.5, 0.28, 0.28, "triangle", 0.09)
        break
    }
  } catch {
    // Audio playback is non-critical; ignore browser gesture blocks
  }
}
