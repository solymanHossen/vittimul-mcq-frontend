"use client"

import { useEffect, useState, type CSSProperties } from "react"
import Link from "next/link"
import api from "@/lib/api"
import { cn } from "@/lib/utils"
import { buildBrandColorTokens, normalizeHexColor } from "@/lib/brand-colors"
import type { ExamCategory } from "@/types/domain"
import { ArrowRight, CheckCircle2, ChevronRight } from "lucide-react"

function EyebrowDocIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <rect
        x="2.5"
        y="2"
        width="11"
        height="12"
        rx="2"
        fill="currentColor"
        fillOpacity="0.18"
        stroke="currentColor"
        strokeWidth="1.4"
      />
      <path
        d="M5.2 5.6H10.8M5.2 8.2H10.8M5.2 10.8H8.8"
        stroke="currentColor"
        strokeWidth="1.35"
        strokeLinecap="round"
      />
    </svg>
  )
}

function BcsBadgeIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <rect
        x="4"
        y="4"
        width="16"
        height="16"
        rx="3.2"
        stroke="currentColor"
        strokeWidth="2"
      />
      <rect x="7.5" y="7.5" width="9" height="9" rx="1.6" fill="currentColor" />
    </svg>
  )
}

function UniversityCrestIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <circle
        cx="12"
        cy="8.4"
        r="3.1"
        stroke="currentColor"
        strokeWidth="1.95"
      />
      <circle
        cx="8.8"
        cy="13.8"
        r="3.1"
        stroke="currentColor"
        strokeWidth="1.95"
      />
      <circle
        cx="15.2"
        cy="13.8"
        r="3.1"
        stroke="currentColor"
        strokeWidth="1.95"
      />
      <path
        d="M12 15.2V19.2"
        stroke="currentColor"
        strokeWidth="1.95"
        strokeLinecap="round"
      />
    </svg>
  )
}

function MedicalCrossIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      className={className}
      aria-hidden="true"
    >
      <rect x="9.5" y="4" width="5" height="16" rx="1.6" />
      <rect x="4" y="9.5" width="16" height="5" rx="1.6" />
    </svg>
  )
}

function BankLedgerIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <rect
        x="4.5"
        y="3.5"
        width="15"
        height="17"
        rx="2.6"
        fill="currentColor"
      />
      <path
        d="M8 8H16M8 11.2H16M8 14.4H16M8 17.3H12.8"
        stroke="var(--card)"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
    </svg>
  )
}

const BANK_HIGHLIGHTS = [
  "ব্যাখ্যাসহ সমাধান",
  "বিগত সালের প্রশ্ন",
  "অধ্যায়ভিত্তিক ফিল্টার",
] as const

const QUESTION_BANKS = [
  {
    name: "BCS ও সরকারি চাকরি",
    detail: "সাধারণ জ্ঞান ও বিষয়ভিত্তিক প্রশ্ন",
    query: "BCS",
    code: "BCS",
    label: "চাকরি",
    renderIcon: () => <BcsBadgeIcon className="size-5.5" />,
  },
  {
    name: "বিশ্ববিদ্যালয় ভর্তি",
    detail: "ইউনিট ও পরীক্ষাভিত্তিক প্রশ্নব্যাংক",
    query: "University",
    code: "ADMISSION",
    label: "ভর্তি",
    renderIcon: () => <UniversityCrestIcon className="size-6" />,
  },
  {
    name: "মেডিকেল ও ডেন্টাল",
    detail: "বিজ্ঞানভিত্তিক প্রস্তুতির প্রশ্ন",
    query: "Medical",
    code: "MEDICAL",
    label: "ভর্তি",
    renderIcon: () => <MedicalCrossIcon className="size-5.5" />,
  },
  {
    name: "ব্যাংক ও আর্থিক প্রতিষ্ঠান",
    detail: "ব্যাংক নিয়োগের প্রশ্নব্যাংক",
    query: "Bank",
    code: "BANK",
    label: "চাকরি",
    renderIcon: () => <BankLedgerIcon className="size-5.5" />,
  },
] as const

export function LandingQuestionBank() {
  const [categories, setCategories] = useState<ExamCategory[]>([])

  useEffect(() => {
    let active = true
    api
      .get<{ categories: ExamCategory[] }>("/categories")
      .then(({ data }) => {
        if (active) setCategories(data.categories)
      })
      .catch(() => {
        /* Retain the site theme when category data is unavailable. */
      })
    return () => {
      active = false
    }
  }, [])

  return (
    <div>
      <div className="mb-8 flex flex-col justify-between gap-5 sm:mb-10 sm:flex-row sm:items-end">
        <div>
          <div className="inline-flex items-center gap-2 text-sm font-bold text-primary">
            <EyebrowDocIcon className="size-4 shrink-0" />
            <span>প্রস্তুতির লক্ষ্য</span>
          </div>
          <h2
            id="bank-title"
            className="mt-3 font-display text-3xl leading-tight font-extrabold tracking-tight text-balance text-foreground sm:text-4xl lg:text-5xl"
          >
            লক্ষ্য আপনার। প্রস্তুতি এখানেই।
          </h2>
          <p className="mt-4 max-w-2xl text-base leading-relaxed text-foreground/65 sm:text-lg">
            চাকরি, ভর্তি কিংবা ব্যাংক—আপনার পরীক্ষার প্রশ্ন ও ব্যাখ্যা এক জায়গায় অনুশীলন
            করুন।
          </p>
        </div>
        <Link
          href="/question-bank"
          className="group inline-flex min-h-11 shrink-0 items-center gap-2 text-base font-semibold text-primary underline-offset-4 transition-colors hover:text-foreground hover:underline"
        >
          <span>পুরো প্রশ্নব্যাংক দেখুন</span>
          <ArrowRight
            className="size-4 transition-colors duration-150 ease-out"
            aria-hidden="true"
          />
        </Link>
      </div>

      <nav
        aria-label="পরীক্ষার প্রশ্নব্যাংক"
        className="grid gap-3 sm:grid-cols-2 lg:gap-4"
      >
        {QUESTION_BANKS.map(
          ({ name, detail, query, code, label, renderIcon }) => {
            const category = categories.find(
              (item) => item.code.toUpperCase() === code
            )
            let style: CSSProperties | undefined
            if (category) {
              const hex = normalizeHexColor(category.brandColor)
              const light = buildBrandColorTokens(hex, "light")
              const dark = buildBrandColorTokens(hex, "dark")
              style = {
                "--category-light-primary": light.primary,
                "--category-dark-primary": dark.primary,
                "--category-light-accent": light.accent,
                "--category-dark-accent": dark.accent,
                "--category-light-label": light.accentForeground,
                "--category-dark-label": dark.accentForeground,
              } as CSSProperties
            }
            return (
              <Link
                key={query}
                style={style}
                href={`/question-bank?q=${encodeURIComponent(query)}`}
                className="group flex min-w-0 items-center gap-3 rounded-xl border border-border bg-surface-elevated p-4 shadow-sm transition-[background-color,border-color,box-shadow] duration-150 ease-out hover:border-primary/40 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring sm:p-4"
              >
                <span
                  className={cn(
                    "flex size-10 shrink-0 items-center justify-center rounded-lg transition-colors duration-150",
                    category
                      ? "bg-(--category-light-accent) text-(--category-light-label) dark:bg-(--category-dark-accent) dark:text-(--category-dark-label)"
                      : "bg-accent text-accent-text"
                  )}
                >
                  {renderIcon()}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="inline-flex items-center gap-2">
                    <span className="text-sm font-semibold text-foreground/60">
                      {label}
                    </span>
                    <span
                      className="size-1 rounded-full bg-border"
                      aria-hidden="true"
                    />
                  </span>
                  <span className="mt-1 block text-xl leading-snug font-extrabold text-foreground transition-colors group-hover:text-foreground sm:text-2xl">
                    {name}
                  </span>
                  <span className="mt-1 block text-base leading-snug font-medium text-pretty text-muted-foreground">
                    {detail}
                  </span>
                </span>
                <ChevronRight
                  className="size-4 shrink-0 text-muted-foreground/70 transition-colors duration-150 ease-out group-hover:text-primary"
                  aria-hidden="true"
                />
              </Link>
            )
          }
        )}
      </nav>

      <ul className="mt-6 flex flex-wrap gap-x-6 gap-y-3">
        {BANK_HIGHLIGHTS.map((item) => (
          <li
            key={item}
            className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground"
          >
            <CheckCircle2
              className="size-3.5 text-primary"
              aria-hidden="true"
            />
            <span>{item}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
