"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { ArrowRight, CalendarDays, Clock, FileText } from "lucide-react"
import api from "@/lib/api"
import type { Exam } from "@/types/domain"
import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"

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

  useEffect(() => {
    let active = true
    api
      .get<{ exams: Exam[] }>("/exams?type=LIVE_MODEL_TEST")
      .then(({ data }) => {
        if (active)
          setExams(
            data.exams
              .filter((exam) => !exam.endsAtMs || exam.endsAtMs > Date.now())
              .slice(0, 3)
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
  }, [])

  if (loading) {
    return (
      <div
        className="grid gap-5 md:grid-cols-3 xl:gap-6"
        lang="bn"
        aria-label="পরীক্ষার সময়সূচি লোড হচ্ছে"
      >
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-72 rounded-[26px]" />
        ))}
      </div>
    )
  }

  if (!exams.length) {
    return (
      <div
        lang="bn"
        className="flex flex-col items-center rounded-[28px] bg-card px-6 py-12 text-center shadow-[0_18px_46px_-12px_rgba(37,99,235,0.12),0_4px_16px_-2px_rgba(15,23,42,0.05)] sm:px-10 sm:py-14 dark:shadow-[0_20px_48px_-10px_rgba(0,0,0,0.5),0_4px_14px_rgba(0,0,0,0.28)]"
      >
        <span className="flex size-15 items-center justify-center rounded-[20px] bg-[#eaf2ff] text-[#1d6ef0] dark:bg-primary/14 dark:text-primary">
          <CalendarDays
            className="size-7"
            strokeWidth={1.9}
            aria-hidden="true"
          />
        </span>
        <h3 className="mt-5 text-xl font-semibold tracking-[-0.01em] text-[#0f172a] sm:text-2xl dark:text-foreground">
          {failed ? "সময়সূচি এখন লোড করা যাচ্ছে না" : "নতুন পরীক্ষার অপেক্ষায়"}
        </h3>
        <p className="mt-2.5 max-w-md text-[15px] leading-[1.75] text-[#475569] dark:text-muted-foreground">
          {failed
            ? "কিছুক্ষণ পরে আবার দেখুন। এর মধ্যে প্রশ্নব্যাংক থেকে অনুশীলন শুরু করতে পারেন।"
            : "প্রকাশিত লাইভ পরীক্ষার সময়সূচি এখানে দেখা যাবে। ততক্ষণে বিষয়ভিত্তিক প্রশ্ন ও অনুশীলন দিয়ে প্রস্তুতি এগিয়ে নিন।"}
        </p>
        <Link
          href="/exams"
          className="group mt-7 inline-flex h-11.5 items-center justify-center gap-2 rounded-full bg-[#1d6ef0] px-7 text-[14.5px] font-semibold text-white shadow-[0_10px_24px_-8px_rgba(29,110,240,0.44),inset_0_1px_0_rgba(255,255,255,0.18)] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 hover:bg-[#155cd4] hover:shadow-[0_16px_32px_-8px_rgba(21,92,212,0.5)] active:translate-y-0 active:scale-[0.985] dark:bg-primary dark:text-primary-foreground dark:shadow-none dark:hover:bg-[#b8d2fb]"
        >
          <span>সব পরীক্ষা দেখুন</span>
          <ArrowRight
            className="size-4 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-1"
            aria-hidden="true"
          />
        </Link>
      </div>
    )
  }

  return (
    <div lang="bn" className="grid gap-5 md:grid-cols-3 xl:gap-6">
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
            className="group relative flex h-full flex-col overflow-hidden rounded-[26px] bg-card p-6 shadow-[0_14px_34px_-8px_rgba(37,99,235,0.11),0_4px_14px_-2px_rgba(15,23,42,0.04)] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-1.5 hover:shadow-[0_22px_44px_-10px_rgba(29,110,240,0.18),0_8px_18px_-4px_rgba(15,23,42,0.06)] sm:p-7 dark:shadow-[0_16px_38px_-6px_rgba(0,0,0,0.48),0_4px_12px_rgba(0,0,0,0.28)] dark:hover:shadow-[0_22px_44px_-8px_rgba(0,0,0,0.6)]"
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-linear-to-br from-[#f5f9ff] via-[#edf5ff]/75 to-[#e4f0ff]/65 opacity-0 transition-opacity duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:opacity-100 dark:from-[#1b293f] dark:via-[#182438] dark:to-[#152031]"
            />

            <div className="relative z-10 flex flex-1 flex-col">
              {/* Top row: category pill + live/upcoming status pill */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center rounded-full bg-[#eef5ff] px-3 py-1 text-[12px] font-semibold text-[#1d6ef0] dark:bg-primary/14 dark:text-primary">
                  {exam.categoryName ||
                    trackLabels[exam.targetTrack] ||
                    exam.targetTrack}
                </span>
                <span
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11.5px] font-semibold",
                    isScheduled
                      ? "bg-[#fef4e3] text-[#b45309] dark:bg-amber-500/15 dark:text-amber-300"
                      : "bg-[#e6f9f1] text-[#047857] dark:bg-emerald-500/15 dark:text-emerald-300"
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      "size-1.5 rounded-full",
                      isScheduled ? "bg-[#d97706]" : "bg-[#059669]"
                    )}
                  />
                  {isScheduled ? "আসন্ন" : "উন্মুক্ত"}
                </span>
              </div>

              <h3 className="mt-4 text-[1.15rem] leading-[1.5] font-semibold tracking-[-0.01em] text-[#0f172a] transition-colors duration-300 group-hover:text-[#155cd4] xl:text-[1.25rem] dark:text-foreground dark:group-hover:text-primary">
                {exam.title}
              </h3>

              {/* Metadata pills */}
              <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-[13.5px] font-medium text-[#475569] dark:text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <FileText
                    className="size-3.5 text-[#1d6ef0] dark:text-primary"
                    aria-hidden="true"
                  />
                  {bn.format(exam.questionIds.length)}টি প্রশ্ন
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Clock
                    className="size-3.5 text-[#1d6ef0] dark:text-primary"
                    aria-hidden="true"
                  />
                  {bn.format(exam.durationMin)} মিনিট
                </span>
              </div>

              {/* Schedule strip */}
              <div className="mt-4 flex flex-1 items-start gap-2 rounded-2xl bg-[#f6f9fe] px-3.5 py-2.5 text-[13px] leading-relaxed text-[#475569] dark:bg-secondary/60 dark:text-muted-foreground">
                <CalendarDays
                  className="mt-0.5 size-3.5 shrink-0 text-[#1d6ef0] dark:text-primary"
                  aria-hidden="true"
                />
                <span>{formattedSchedule}</span>
              </div>

              {/* Refined tinted pill CTA that turns solid brand blue on card hover */}
              <div className="mt-5">
                <Link
                  href={`/exams/${exam.id}`}
                  className="group/btn inline-flex h-11.5 w-full items-center justify-center gap-2 rounded-full bg-[#eef5ff] px-6 text-[14.5px] font-semibold text-[#1d6ef0] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:bg-[#1d6ef0] group-hover:text-white group-hover:shadow-[0_12px_26px_-8px_rgba(29,110,240,0.45)] hover:bg-[#155cd4] hover:text-white active:scale-[0.985] dark:bg-primary/14 dark:text-primary dark:group-hover:bg-primary dark:group-hover:text-primary-foreground dark:group-hover:shadow-none"
                >
                  <span>পরীক্ষার বিস্তারিত</span>
                  <ArrowRight
                    className="size-4 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-1"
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
