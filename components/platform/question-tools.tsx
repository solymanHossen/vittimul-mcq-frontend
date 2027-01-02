"use client"

import { useState } from "react"
import Link from "next/link"
import { Controller } from "react-hook-form"
import { useQuery } from "@tanstack/react-query"
import { toast } from "sonner"
import api, { ApiError } from "@/lib/api"
import { useZodForm } from "@/hooks/use-zod-form"
import {
  reportQuestionFormSchema,
  type ReportQuestionFormValues,
} from "@/lib/validators/forms"
import {
  formatOptionKeyLabel,
  type OptionLabelStyle,
  type ReadingFontScale,
  type ReadingTheme,
} from "@/lib/bangla"
import { useWorkspaceStore } from "@/stores/use-workspace-store"
import { cn } from "@/lib/utils"
import type { OptionKey, QuestionCrowdStats, ReportReason } from "@/types/domain"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Spinner } from "@/components/ui/spinner"
import { Textarea } from "@/components/ui/textarea"
import {
  Bot,
  Flag,
  Palette,
  PieChart,
  Printer,
  Type,
  Volume2,
} from "lucide-react"

/* -------------------------------------------------------------------------- */
/* 1. Per-Question Crowd Analytics Popover (SVG Donut + Option Distribution)  */
/* -------------------------------------------------------------------------- */

export function QuestionAnalyticsButton({
  questionId,
  initialStats,
  statementHint,
}: {
  questionId: string
  initialStats?: QuestionCrowdStats | null
  statementHint?: string
}) {
  const [open, setOpen] = useState(false)
  const optionLabelStyle = useWorkspaceStore((s) => s.optionLabelStyle)

  const statsQuery = useQuery({
    queryKey: ["question-crowd-stats", questionId],
    enabled: open && !initialStats,
    staleTime: 2 * 60 * 1000,
    queryFn: async ({ signal }) => {
      const res = await api.get<{ stats: QuestionCrowdStats }>(
        `/questions/${questionId}/stats`,
        { signal }
      )
      return res.data.stats
    },
  })

  const stats = initialStats ?? statsQuery.data ?? null

  const correctPct = stats?.correctPct ?? 0
  const wrongPct = stats?.wrongPct ?? 0
  const skippedPct = stats?.skippedPct ?? 0
  const radius = 40
  const circumference = 2 * Math.PI * radius
  const correctLen = (correctPct / 100) * circumference
  const wrongLen = (wrongPct / 100) * circumference
  const skippedLen = (skippedPct / 100) * circumference

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          aria-label="Question crowd analytics"
          title="Question Analytics"
          className="size-8 rounded-md text-muted-foreground hover:bg-muted/60 hover:text-foreground"
        >
          <PieChart className="size-4" aria-hidden="true" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        sideOffset={6}
        className="w-76 rounded-lg border border-border bg-popover p-4 shadow-lg"
      >
        <div className="mb-3 flex items-center justify-between gap-2">
          <h3 className="font-display text-sm font-extrabold text-foreground">
            Question Analytics
          </h3>
          {stats && (
            <Badge
              variant="outline"
              className="rounded-sm px-1.5 py-0 text-xs font-bold tabular-nums"
            >
              {stats.totalRespondents.toLocaleString()} জন
            </Badge>
          )}
        </div>

        {statsQuery.isLoading ? (
          <div className="flex items-center justify-center gap-2 py-6 text-xs font-semibold text-muted-foreground">
            <Spinner />
            Loading analytics…
          </div>
        ) : statsQuery.isError ? (
          <div className="flex flex-col items-center gap-2 py-4 text-center">
            <p className="text-xs font-semibold text-destructive-text">
              {statsQuery.error instanceof ApiError &&
              statsQuery.error.code === "LIVE_EXAM_IN_PROGRESS"
                ? "লাইভ পরীক্ষা চলাকালীন ক্রাউড স্ট্যাটস বন্ধ রয়েছে।"
                : "ডেটা লোড করা যায়নি।"}
            </p>
            <Button
              type="button"
              variant="outline"
              size="xs"
              onClick={() => void statsQuery.refetch()}
              className="h-7 rounded-md px-2.5 text-xs font-bold"
            >
              আবার চেষ্টা করুন
            </Button>
          </div>
        ) : !stats || stats.totalRespondents === 0 ? (
          <p className="py-4 text-center text-xs font-medium text-muted-foreground">
            এখনো পর্যাপ্ত উত্তরদাতার ডেটা জমা হয়নি।
          </p>
        ) : (
          <div className="flex flex-col gap-3.5">
            <div className="flex items-center gap-4">
              <div className="relative size-24 shrink-0">
                <svg
                  viewBox="0 0 100 100"
                  className="size-full -rotate-90"
                  aria-hidden="true"
                >
                  <circle
                    cx="50"
                    cy="50"
                    r={radius}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="12"
                    className="text-muted/50"
                  />
                  {correctLen > 0 && (
                    <circle
                      cx="50"
                      cy="50"
                      r={radius}
                      fill="none"
                      stroke="var(--success)"
                      strokeWidth="12"
                      strokeDasharray={`${correctLen} ${circumference}`}
                      strokeDashoffset={0}
                    />
                  )}
                  {wrongLen > 0 && (
                    <circle
                      cx="50"
                      cy="50"
                      r={radius}
                      fill="none"
                      stroke="var(--destructive)"
                      strokeWidth="12"
                      strokeDasharray={`${wrongLen} ${circumference}`}
                      strokeDashoffset={-correctLen}
                    />
                  )}
                  {skippedLen > 0 && (
                    <circle
                      cx="50"
                      cy="50"
                      r={radius}
                      fill="none"
                      stroke="var(--warning)"
                      strokeWidth="12"
                      strokeDasharray={`${skippedLen} ${circumference}`}
                      strokeDashoffset={-(correctLen + wrongLen)}
                    />
                  )}
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="font-display text-sm font-extrabold text-success tabular-nums">
                    {Math.round(correctPct)}%
                  </span>
                  <span className="text-[10px] font-semibold text-muted-foreground">
                    সঠিক
                  </span>
                </div>
              </div>

              <dl className="flex flex-1 flex-col gap-1.5 text-xs tabular-nums">
                <div className="flex items-center justify-between gap-2">
                  <dt className="flex items-center gap-1.5 font-semibold text-foreground">
                    <span className="size-2.5 rounded-xs bg-success" />
                    সঠিক
                  </dt>
                  <dd className="font-extrabold text-success">
                    {stats.totalCorrect.toLocaleString()} ({correctPct}%)
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="flex items-center gap-1.5 font-semibold text-foreground">
                    <span className="size-2.5 rounded-xs bg-destructive" />
                    ভুল
                  </dt>
                  <dd className="font-extrabold text-destructive-text">
                    {stats.totalWrong.toLocaleString()} ({wrongPct}%)
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="flex items-center gap-1.5 font-semibold text-foreground">
                    <span className="size-2.5 rounded-xs bg-warning" />
                    উত্তর করেননি
                  </dt>
                  <dd className="font-extrabold text-warning">
                    {stats.totalSkipped.toLocaleString()} ({skippedPct}%)
                  </dd>
                </div>
              </dl>
            </div>

            {/* Option Pick Breakdown */}
            <div className="flex flex-col gap-1.5 border-t border-border/60 pt-2.5">
              <span className="text-[11px] font-bold tracking-wide text-muted-foreground uppercase">
                Option Selection
              </span>
              {(["A", "B", "C", "D"] as OptionKey[]).map((key) => {
                const count = stats.optionCounts[key] ?? 0
                const totalAnswered = Math.max(
                  1,
                  stats.totalCorrect + stats.totalWrong
                )
                const pct = Math.round((count / totalAnswered) * 100)
                return (
                  <div
                    key={key}
                    className="flex items-center gap-2 text-xs tabular-nums"
                  >
                    <span className="w-5 shrink-0 font-bold text-foreground">
                      {formatOptionKeyLabel(key, optionLabelStyle, statementHint)}
                    </span>
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-primary/75"
                        style={{ width: `${Math.min(100, pct)}%` }}
                      />
                    </div>
                    <span className="w-9 shrink-0 text-right font-semibold text-muted-foreground">
                      {pct}%
                    </span>
                  </div>
                )
              })}
            </div>
          </div>
        )}
      </PopoverContent>
    </Popover>
  )
}

/* -------------------------------------------------------------------------- */
/* 2. Inline Report Mistake / Errata Dialog Button                            */
/* -------------------------------------------------------------------------- */

const REPORT_REASONS: Array<{ value: ReportReason; label: string }> = [
  { value: "WRONG_ANSWER", label: "ভুল উত্তর (Wrong Answer)" },
  { value: "UNCLEAR_EXPLANATION", label: "ব্যাখ্যা অস্পষ্ট (Unclear Explanation)" },
  { value: "TYPO", label: "বানান ভুল (Typo)" },
  { value: "OUTDATED_INFO", label: "পুরনো তথ্য (Outdated Info)" },
  { value: "BROKEN_TIMESTAMP", label: "ভিডিও টাইমস্ট্যাম্প সমস্যা" },
]

export function ReportQuestionButton({
  questionId,
  statementPreview,
}: {
  questionId: string
  statementPreview?: string
}) {
  const [open, setOpen] = useState(false)
  const form = useZodForm<ReportQuestionFormValues>(reportQuestionFormSchema, {
    defaultValues: {
      reason: "WRONG_ANSWER",
      details: "",
    },
  })

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen)
    if (!nextOpen) {
      form.reset({ reason: "WRONG_ANSWER", details: "" })
    }
  }

  const onSubmit = async (values: ReportQuestionFormValues) => {
    try {
      await api.post("/reports", {
        questionId,
        reason: values.reason,
        details: values.details.trim(),
      })
      toast.success("রিপোর্ট জমা হয়েছে! যাচাই করে সংশোধনী পোস্টে আপডেট করা হবে।")
      form.reset({ reason: "WRONG_ANSWER", details: "" })
      setOpen(false)
    } catch (err) {
      toast.error(
        err instanceof ApiError
          ? err.message
          : "রিপোর্ট পাঠানো যায়নি, আবার চেষ্টা করুন।"
      )
    }
  }

  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="icon-xs"
        aria-label="Report question mistake"
        title="ভুল রিপোর্ট করুন (Report Error)"
        onClick={() => setOpen(true)}
        className="size-8 rounded-md text-muted-foreground hover:bg-muted/60 hover:text-destructive-text"
      >
        <Flag className="size-3.5" aria-hidden="true" />
      </Button>

      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogContent className="rounded-lg border border-border bg-surface-elevated p-5 sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-display text-lg font-extrabold">
              প্রশ্ন বা ব্যাখ্যা রিপোর্ট করুন
            </DialogTitle>
            <DialogDescription className="line-clamp-2 text-xs font-medium">
              {statementPreview || "সঠিক উত্তর বা ব্যাখ্যায় কোনো ভুল থাকলে আমাদের জানান।"}
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={form.handleSubmit(onSubmit)}
            noValidate
            className="flex flex-col gap-4"
          >
            <FieldGroup>
              <Controller
                control={form.control}
                name="reason"
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid || undefined}>
                    <FieldLabel>সমস্যার ধরন</FieldLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger
                        aria-invalid={fieldState.invalid || undefined}
                        className="h-10 w-full rounded-md"
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          {REPORT_REASONS.map((r) => (
                            <SelectItem key={r.value} value={r.value}>
                              {r.label}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                    <FieldError errors={[fieldState.error]} />
                  </Field>
                )}
              />
              <Field data-invalid={Boolean(form.formState.errors.details) || undefined}>
                <FieldLabel htmlFor={`report-details-${questionId}`}>
                  বিস্তারিত / সঠিক রেফারেন্স
                </FieldLabel>
                <Textarea
                  id={`report-details-${questionId}`}
                  rows={3}
                  aria-invalid={Boolean(form.formState.errors.details) || undefined}
                  placeholder="যেমন: সঠিক উত্তর হবে খ (সমতট), রেফারেন্স: বাংলাপিডিয়া..."
                  className="rounded-md text-sm"
                  {...form.register("details")}
                />
                <FieldError errors={[form.formState.errors.details]} />
              </Field>
            </FieldGroup>
            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => handleOpenChange(false)}
                className="rounded-md font-bold"
              >
                বাতিল
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={form.formState.isSubmitting}
                className="rounded-md font-bold"
              >
                {form.formState.isSubmitting && (
                  <Spinner data-icon="inline-start" />
                )}
                রিপোর্ট জমা দিন
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  )
}

/* -------------------------------------------------------------------------- */
/* 3. Ask AI Tutor 1-Click Contextual Shortcut                                */
/* -------------------------------------------------------------------------- */

export function AskAiQuestionButton({
  statement,
  correctLabel,
  onNavigate,
}: {
  statement: string
  correctLabel?: string
  onNavigate?: () => void
}) {
  const prompt = correctLabel
    ? `নিচের MCQ প্রশ্নটি এবং এর সঠিক উত্তর ("${correctLabel}") সহজ বাংলায় ব্যাখ্যা করো এবং মনে রাখার শর্টকাট দাও:\n${statement}`
    : `নিচের MCQ প্রশ্নটি সহজ বাংলায় ব্যাখ্যা করো:\n${statement}`

  return (
    <Button
      asChild
      type="button"
      variant="ghost"
      size="icon-xs"
      title="AI Tutor দিয়ে বুঝুন"
      aria-label="Ask AI Tutor about this question"
      className="size-8 rounded-md text-muted-foreground hover:bg-accent hover:text-accent-text"
    >
      <Link
        href={`/ai-tutor?q=${encodeURIComponent(prompt)}`}
        onClick={onNavigate}
      >
        <Bot className="size-4" aria-hidden="true" />
      </Link>
    </Button>
  )
}

/* -------------------------------------------------------------------------- */
/* 4. Single-Question Audio Trigger Button                                    */
/* -------------------------------------------------------------------------- */

export function PlayQuestionAudioButton({
  active = false,
  onPlay,
}: {
  active?: boolean
  onPlay: () => void
}) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-xs"
      aria-label="Listen to question audio"
      title="শুনে পড়ুন (Audio Read-Aloud)"
      onClick={onPlay}
      className={cn(
        "size-8 rounded-md",
        active
          ? "bg-accent text-accent-text"
          : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
      )}
    >
      <Volume2 className="size-4" aria-hidden="true" />
    </Button>
  )
}

/* -------------------------------------------------------------------------- */
/* 5. Eye-Comfort Reading Theme, Script & Font Controls                       */
/* -------------------------------------------------------------------------- */

export function ReadingComfortPopover({ compact = false }: { compact?: boolean }) {
  const optionLabelStyle = useWorkspaceStore((s) => s.optionLabelStyle)
  const readingTheme = useWorkspaceStore((s) => s.readingTheme)
  const readingFontScale = useWorkspaceStore((s) => s.readingFontScale)
  const setOptionLabelStyle = useWorkspaceStore((s) => s.setOptionLabelStyle)
  const setReadingTheme = useWorkspaceStore((s) => s.setReadingTheme)
  const setReadingFontScale = useWorkspaceStore((s) => s.setReadingFontScale)

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size={compact ? "icon-xs" : "sm"}
          aria-label="Reading comfort settings"
          title="Reading Comfort & বাংলা অপশন"
          className={cn(
            "rounded-md font-bold",
            compact ? "size-8" : "h-9 gap-1.5 px-3 text-xs"
          )}
        >
          <Palette className="size-3.5" aria-hidden="true" />
          {!compact && <span>Reading</span>}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        sideOffset={6}
        className="w-68 rounded-lg border border-border bg-popover p-3.5 shadow-lg"
      >
        <div className="flex flex-col gap-3">
          <div>
            <p className="mb-1.5 flex items-center gap-1.5 text-xs font-extrabold text-foreground">
              <Type className="size-3.5 text-accent-text" aria-hidden="true" />
              অপশন লেবেল (Options)
            </p>
            <div className="grid grid-cols-3 gap-1">
              {(
                [
                  { id: "AUTO", label: "Auto" },
                  { id: "BANGLA", label: "ক খ গ ঘ" },
                  { id: "ENGLISH", label: "A B C D" },
                ] as Array<{ id: OptionLabelStyle; label: string }>
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setOptionLabelStyle(opt.id)}
                  className={cn(
                    "rounded-md border px-2 py-1.5 text-xs font-bold transition-colors",
                    optionLabelStyle === opt.id
                      ? "border-primary bg-accent text-accent-text"
                      : "border-border bg-muted/40 text-foreground hover:bg-muted"
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="mb-1.5 text-xs font-extrabold text-foreground">
              রিডিং থিম (Paper Mode)
            </p>
            <div className="grid grid-cols-3 gap-1">
              {(
                [
                  { id: "DEFAULT", label: "Clean" },
                  { id: "SEPIA", label: "Sepia" },
                  { id: "CONTRAST", label: "Crisp" },
                ] as Array<{ id: ReadingTheme; label: string }>
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setReadingTheme(t.id)}
                  className={cn(
                    "rounded-md border px-2 py-1.5 text-xs font-bold transition-colors",
                    readingTheme === t.id
                      ? "border-primary bg-accent text-accent-text"
                      : "border-border bg-muted/40 text-foreground hover:bg-muted"
                  )}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="mb-1.5 text-xs font-extrabold text-foreground">
              ফন্ট সাইজ (Text Size)
            </p>
            <div className="grid grid-cols-3 gap-1">
              {(
                [
                  { id: "SM", label: "A-" },
                  { id: "MD", label: "A" },
                  { id: "LG", label: "A+" },
                ] as Array<{ id: ReadingFontScale; label: string }>
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setReadingFontScale(f.id)}
                  className={cn(
                    "rounded-md border px-2 py-1.5 text-xs font-bold transition-colors",
                    readingFontScale === f.id
                      ? "border-primary bg-accent text-accent-text"
                      : "border-border bg-muted/40 text-foreground hover:bg-muted"
                  )}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  )
}

/* -------------------------------------------------------------------------- */
/* 6. Printable 100 / 200-Mark OMR Sheet Generator Modal                      */
/* -------------------------------------------------------------------------- */

function escapeHtmlText(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
}

export function PrintableOmrDialog({
  open,
  onOpenChange,
  totalQuestions = 200,
  examTitle = "Vittimul MCQ Official OMR Sheet",
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  totalQuestions?: number
  examTitle?: string
}) {
  const safeCount = Math.min(200, Math.max(20, totalQuestions))
  const perCol = Math.ceil(safeCount / 4)

  const handlePrintOmr = () => {
    const win = window.open("", "_blank", "width=900,height=1100")
    if (!win) {
      toast.error("Pop-up blocked — অনুগ্রহ করে ব্রাউজারে pop-up অনুমতি দিন।")
      return
    }
    try {
      win.opener = null
    } catch {
      // ignore read-only opener in strict browsers
    }
    const safeTitle = escapeHtmlText(examTitle)
    const colsHtml = [0, 1, 2, 3]
      .map((colIdx) => {
        const start = colIdx * perCol + 1
        const end = Math.min(safeCount, (colIdx + 1) * perCol)
        if (start > safeCount) return ""
        const rows = Array.from({ length: end - start + 1 }, (_, i) => {
          const qNo = start + i
          return `<div class="row"><span class="qno">${String(qNo).padStart(3, "0")}</span><span class="b">ক</span><span class="b">খ</span><span class="b">গ</span><span class="b">ঘ</span></div>`
        }).join("")
        return `<div class="col">${rows}</div>`
      })
      .join("")

    win.document.write(`<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>${safeTitle} — OMR Sheet</title>
<style>
  body { font-family: system-ui, sans-serif; margin: 16px; color: #111; }
  .head { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #111; padding-bottom: 8px; margin-bottom: 12px; }
  .meta { font-size: 11px; color: #444; }
  .grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; }
  .col { border: 1px solid #bbb; padding: 6px; border-radius: 4px; }
  .row { display: flex; align-items: center; gap: 5px; margin-bottom: 3px; font-size: 10px; }
  .qno { width: 24px; font-weight: 700; text-align: right; }
  .b { display: inline-flex; width: 15px; height: 15px; border: 1px solid #222; border-radius: 50%; align-items: center; justify-content: center; font-size: 8px; }
  @media print { body { margin: 8mm; } }
</style>
</head>
<body>
  <div class="head">
    <div><strong>${safeTitle}</strong><div class="meta">Name: ________________________ &nbsp; ID: ______________ &nbsp; Date: ______________</div></div>
    <div class="meta"><strong>${safeCount} MCQs OMR</strong><br/>Fill bubbles darkly</div>
  </div>
  <div class="grid">${colsHtml}</div>
</body>
</html>`)
    win.document.close()
    win.focus()
    win.print()
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="rounded-lg border border-border bg-surface-elevated p-5 sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-display text-lg font-extrabold">
            প্রিন্টেবল OMR উত্তরপত্র ({safeCount} টি প্রশ্ন)
          </DialogTitle>
          <DialogDescription className="text-sm font-medium">
            A4 পেপারে প্রিন্ট করে বাস্তব BCS/Bank পরীক্ষার মতো বৃত্ত ভরাট অনুশীলন করুন।
          </DialogDescription>
        </DialogHeader>
        <div className="rounded-md border border-border bg-muted/35 p-4 text-xs leading-relaxed font-medium text-muted-foreground">
          <p className="font-bold text-foreground">{examTitle}</p>
          <ul className="mt-2 flex list-disc flex-col gap-1 pl-4">
            <li>৪ কলামে সাজানো {safeCount} টি প্রশ্নের ক/খ/গ/ঘ বাবল শিট</li>
            <li>A4 সাইজে সরাসরি প্রিন্ট বা Save as PDF করা যাবে</li>
            <li>OMR মোডে পরীক্ষা দিলে অতিরিক্ত সময় পাবেন</li>
          </ul>
        </div>
        <DialogFooter className="gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onOpenChange(false)}
            className="rounded-md font-bold"
          >
            বন্ধ করুন
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={handlePrintOmr}
            className="rounded-md font-bold"
          >
            <Printer data-icon="inline-start" aria-hidden="true" />
            Print / Save PDF
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
