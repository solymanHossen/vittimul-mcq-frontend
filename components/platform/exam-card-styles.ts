import {
  CARD_SURFACE_CLASS,
  CARD_INTERACTIVE_CLASS,
} from "@/components/ui/card-styles"

/** Shared visual structure for archive, question-bank and live exam cards. */
export const EXAM_CARD_CLASS = [
  CARD_SURFACE_CLASS,
  CARD_INTERACTIVE_CLASS,
  "group/exam relative flex min-w-0 flex-col justify-between gap-4 overflow-hidden p-4 sm:p-5",
].join(" ")

export const EXAM_CARD_STATS_CLASS =
  "grid grid-cols-2 gap-x-3 gap-y-2.5 rounded-xl border border-border/50 bg-muted/35 p-3 text-sm font-semibold tabular-nums"

export const EXAM_CARD_ACTIONS_CLASS =
  "grid grid-cols-1 items-center gap-2 min-[380px]:grid-cols-[minmax(0,1fr)_auto]"
