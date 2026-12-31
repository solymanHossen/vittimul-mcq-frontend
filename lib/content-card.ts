/** Shared visual language for learning/catalog cards; navigation and data stay local. */
export const CONTENT_CARD = {
  root: "flex min-w-0 flex-col justify-between gap-3 rounded-xl border border-border bg-card p-4 shadow-2xs transition-[border-color,box-shadow] duration-150 hover:border-primary/30 hover:shadow-sm",
  interactive: "group text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
  title: "font-display text-lg leading-snug font-semibold tracking-tight text-pretty wrap-anywhere text-foreground sm:text-xl",
  meta: "rounded-lg bg-muted/45 px-3 py-2 text-sm text-muted-foreground tabular-nums",
  metaRow: "flex flex-wrap items-center justify-between gap-x-3 gap-y-2",
  metaGrid: "grid grid-cols-2 gap-x-3 gap-y-2",
  actions: "flex flex-wrap items-center gap-2",
} as const
