/** Shared visual structure for archive, question-bank and live exam cards. */
export const EXAM_CARD_CLASS =
  "group/exam relative flex min-w-0 flex-col justify-between gap-4 overflow-hidden rounded-2xl border border-border/80 bg-surface-elevated p-4 shadow-2xs transition-[border-color,box-shadow] duration-200 hover:border-primary/35 hover:shadow-md motion-reduce:transition-none sm:p-5"

export const EXAM_CARD_STATS_CLASS =
  "grid grid-cols-2 gap-x-3 gap-y-2.5 rounded-xl border border-border/50 bg-muted/35 p-3 text-sm font-semibold tabular-nums"

export const EXAM_CARD_ACTIONS_CLASS =
  "grid grid-cols-1 items-center gap-2 min-[380px]:grid-cols-[minmax(0,1fr)_auto]"
