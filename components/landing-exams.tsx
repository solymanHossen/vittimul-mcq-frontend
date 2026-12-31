"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import {
  ArrowRight,
  RotateCcw,
  CalendarDays,
  Clock,
  FileText,
} from "lucide-react"
import api from "@/lib/api"
import type { Exam } from "@/types/domain"
import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"
import { CategoryBadge } from "@/components/ui/category-badge"

const bn = new Intl.NumberFormat("bn-BD")
const trackLabels: Record<string, string> = {
  BCS: "বিসিএস",
  BANK: "ব্যাংক নিয়োগ",
  PRIMARY: "প্রাথমিক শিক্ষক",
  NTRCA: "শিক্ষক নিবন্ধন",
  ADMISSION: "ভর্তি প্রস্তুতি",
  OTHER: "বিষয়ভিত্তিক প্রস্তুতি",
}

export function LandingExams() {
  const [exams, setExams] = useState<Exam[]>([])
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [retry, setRetry] = useState(0)

  useEffect(() => {
    let active = true
    api
      .get<{ exams: Exam[] }>("/exams?type=LIVE_MODEL_TEST")
      .then(({ data }) => {
        if (active)
          setExams(
            data.exams
              .filter((exam) => !exam.endsAtMs || exam.endsAtMs > Date.now())
              .slice(0, 4)
          )
      })
      .catch(() => {
        if (active) setFailed(true)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [retry])

  if (loading) {
    return (
      <div
        className="grid gap-5 sm:grid-cols-2"
        lang="bn"
        aria-label="পরীক্ষার সময়সূচি লোড হচ্ছে"
      >
        {[0, 1].map((i) => (
          <Skeleton key={i} className="h-56 rounded-[1.4rem]" />
        ))}
      </div>
    )
  }

  if (!exams.length) {
    return (
      <div
        lang="bn"
        className="flex flex-col items-center rounded-[1.4rem] border border-border bg-surface-elevated px-6 py-8 text-center shadow-sm shadow-xs sm:px-8 sm:py-10"
      >
        <span className="flex size-15 items-center justify-center rounded-2xl bg-accent text-primary">
          <CalendarDays
            className="size-7"
            strokeWidth={1.9}
            aria-hidden="true"
          />
        </span>
        <h3 className="mt-5 text-xl font-semibold text-balance text-foreground sm:text-2xl">
          {failed ? "সময়সূচি এখন লোড করা যাচ্ছে না" : "নতুন পরীক্ষার অপেক্ষায়"}
        </h3>
        <p className="mt-2.5 max-w-md text-base leading-[1.8] text-pretty text-muted-foreground">
          {failed
            ? "কিছুক্ষণ পরে আবার দেখুন। এর মধ্যে প্রশ্নব্যাংক থেকে অনুশীলন শুরু করতে পারেন।"
            : "প্রকাশিত লাইভ পরীক্ষার সময়সূচি এখানে দেখা যাবে। ততক্ষণে বিষয়ভিত্তিক প্রশ্ন ও অনুশীলন দিয়ে প্রস্তুতি এগিয়ে নিন।"}
        </p>
        {failed && (
          <button
            type="button"
            onClick={() => {
              setLoading(true)
              setFailed(false)
              setRetry((value) => value + 1)
            }}
            className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-xl bg-accent px-5 text-sm font-bold text-foreground"
          >
            <RotateCcw aria-hidden="true" className="size-4" />
            আবার চেষ্টা করুন
          </button>
        )}
        <Link
          href="/question-bank"
          className="group mt-5 inline-flex h-11.5 items-center justify-center gap-2 rounded-full bg-primary px-7 text-[14.5px] font-semibold text-primary-foreground shadow-sm transition-[background-color,border-color,color,box-shadow] duration-150 ease-out hover:bg-primary/92 hover:shadow-md"
        >
          <span>প্রশ্নব্যাংক থেকে শুরু করুন</span>
          <ArrowRight
            className="size-4 transition-colors duration-150 ease-out"
            aria-hidden="true"
          />
        </Link>
      </div>
    )
  }

  return (
    <div lang="bn" className="grid gap-5 sm:grid-cols-2">
      {exams.map((exam) => {
        const isScheduled = Boolean(exam.startsAtMs)
        const formattedSchedule = exam.startsAtMs
          ? new Intl.DateTimeFormat("bn-BD", {
              dateStyle: "medium",
              timeStyle: "short",
              timeZone: "Asia/Dhaka",
            }).format(exam.startsAtMs) + " (ঢাকা সময়)"
          : "যেকোনো সময় অনুশীলনের জন্য উন্মুক্ত"

        return (
          <article
            key={exam.id}
            className="group flex h-full flex-col rounded-[1.4rem] border border-border bg-surface-elevated p-4 shadow-sm transition-[background-color,border-color,box-shadow] transition-[transform,box-shadow,background-color] duration-150 ease-out hover:border-primary/40 hover:shadow-md sm:p-5"
          >
            <div className="flex flex-1 flex-col">
              {/* Top row: category pill + live/upcoming status pill */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CategoryBadge
                  brandColor={exam.categoryColor}
                  className="rounded-full px-3 py-1"
                >
                  {exam.categoryName ||
                    trackLabels[exam.targetTrack] ||
                    exam.targetTrack}
                </CategoryBadge>
                <span
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11.5px] font-semibold",
                    isScheduled
                      ? "bg-warning-subtle text-warning"
                      : "bg-success-subtle text-success"
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      "size-1.5 rounded-full",
                      isScheduled ? "bg-warning" : "bg-success"
                    )}
                  />
                  {isScheduled ? "আসন্ন" : "উন্মুক্ত"}
                </span>
              </div>

              <h3 className="mt-3 text-2xl leading-[1.5] font-bold text-balance text-foreground transition-colors duration-200 ease-out group-hover:text-foreground xl:text-2xl">
                {exam.title}
              </h3>

              {/* Metadata pills */}
              <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-base font-medium text-muted-foreground tabular-nums">
                <span className="inline-flex items-center gap-1.5">
                  <FileText
                    className="size-3.5 text-primary"
                    aria-hidden="true"
                  />
                  {bn.format(exam.questionCount ?? exam.questionIds.length)}টি
                  প্রশ্ন
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="size-3.5 text-primary" aria-hidden="true" />
                  {bn.format(exam.durationMin)} মিনিট
                </span>
              </div>

              {/* Schedule strip */}
              <div className="mt-4 flex flex-1 items-start gap-2 rounded-2xl bg-accent/50 px-3.5 py-2.5 text-base leading-relaxed text-pretty text-muted-foreground">
                <CalendarDays
                  className="mt-0.5 size-3.5 shrink-0 text-primary"
                  aria-hidden="true"
                />
                <span>{formattedSchedule}</span>
              </div>

              <div className="mt-5">
                <Link
                  href={`/exams/${exam.id}`}
                  className="group/btn inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-accent px-6 text-[14.5px] font-semibold text-accent-foreground transition-colors duration-200 ease-out group-hover:bg-accent group-hover:text-foreground"
                >
                  <span>পরীক্ষার বিস্তারিত</span>
                  <ArrowRight
                    className="size-4 transition-colors duration-150 ease-out"
                    aria-hidden="true"
                  />
                </Link>
              </div>
            </div>
          </article>
        )
      })}
    </div>
  )
}
