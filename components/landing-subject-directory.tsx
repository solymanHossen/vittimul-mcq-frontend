"use client"

import {
  CARD_SURFACE_CLASS,
  CARD_INTERACTIVE_CLASS,
} from "@/components/ui/card-styles"
import { Button } from "@/components/ui/button"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
import { Label } from "@/components/ui/label"
import { cn } from "@/lib/utils"
import { useState } from "react"
import Link from "next/link"
import {
  BookOpen,
  ArrowRight,
  ArrowUpRight,
  Search,
  X,
  Atom,
  Command,
  Star,
} from "lucide-react"

function ChemistryGlyphIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M5.5 11.2C6.8 8.1 9.5 6.8 12.6 6.8C15.5 6.8 17.8 8.3 18.6 10.6C19.1 11.9 18.1 12.8 16.9 12.4C15.6 11.9 14.4 10.9 12.5 10.9C10.5 10.9 8.7 12.1 7.6 13.7C6.6 15.1 4.6 13.4 5.5 11.2Z"
        fill="currentColor"
      />
      <path
        d="M10.4 13.8V17.4M13.5 13.2V17.4M16.4 14.2V17.4"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
    </svg>
  )
}

function BotanicalFlowerIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <circle
        cx="12"
        cy="7.3"
        r="2.6"
        stroke="currentColor"
        strokeWidth="1.9"
      />
      <circle
        cx="16.5"
        cy="10.6"
        r="2.6"
        stroke="currentColor"
        strokeWidth="1.9"
      />
      <circle
        cx="14.8"
        cy="15.8"
        r="2.6"
        stroke="currentColor"
        strokeWidth="1.9"
      />
      <circle
        cx="9.2"
        cy="15.8"
        r="2.6"
        stroke="currentColor"
        strokeWidth="1.9"
      />
      <circle
        cx="7.5"
        cy="10.6"
        r="2.6"
        stroke="currentColor"
        strokeWidth="1.9"
      />
      <circle cx="12" cy="12" r="2.1" fill="currentColor" />
    </svg>
  )
}

const SUBJECTS = [
  {
    name: "বাংলা",
    detail: "ভাষা ও সাহিত্য",
    query: "বাংলা",
    renderIcon: () => (
      <span lang="bn" className="text-[21px] leading-none font-bold">
        ব
      </span>
    ),
  },
  {
    name: "English",
    detail: "Grammar & Usage",
    query: "English",
    renderIcon: () => (
      <span lang="en" className="text-[19px] leading-none font-bold">
        Aa
      </span>
    ),
  },
  {
    name: "গণিত",
    detail: "গাণিতিক যুক্তি ও দক্ষতা",
    query: "গাণিতিক",
    renderIcon: () => (
      <span lang="en" className="text-[22px] leading-none font-bold">
        Σ
      </span>
    ),
  },
  {
    name: "তথ্যপ্রযুক্তি",
    detail: "ICT ও কম্পিউটার",
    query: "আইসিটি",
    renderIcon: () => (
      <Command className="size-5.5" strokeWidth={2.1} aria-hidden="true" />
    ),
  },
  {
    name: "পদার্থবিজ্ঞান",
    detail: "ধারণা ও প্রয়োগ",
    query: "পদার্থবিজ্ঞান",
    renderIcon: () => (
      <Atom className="size-6" strokeWidth={1.9} aria-hidden="true" />
    ),
  },
  {
    name: "রসায়ন",
    detail: "বিজ্ঞানভিত্তিক চর্চা",
    query: "রসায়ন",
    renderIcon: () => <ChemistryGlyphIcon className="size-6" />,
  },
  {
    name: "জীববিজ্ঞান",
    detail: "জীবন ও প্রকৃতি",
    query: "জীববিজ্ঞান",
    renderIcon: () => <BotanicalFlowerIcon className="size-6" />,
  },
  {
    name: "বাংলাদেশ বিষয়াবলি",
    detail: "ইতিহাস ও সাধারণ জ্ঞান",
    query: "বাংলাদেশ",
    renderIcon: () => (
      <Star
        className="size-5.5 fill-current"
        strokeWidth={1.6}
        aria-hidden="true"
      />
    ),
  },
] as const

export function LandingSubjectDirectory() {
  const [search, setSearch] = useState("")
  const needle = search.trim().toLocaleLowerCase()
  const subjects = SUBJECTS.filter((subject) =>
    `${subject.name} ${subject.detail} ${subject.query}`
      .toLocaleLowerCase()
      .includes(needle)
  )
  return (
    <div>
      <div className="mb-8 flex flex-col justify-between gap-5 sm:mb-10 sm:flex-row sm:items-end">
        <div>
          <div className="inline-flex items-center gap-2 text-sm font-bold text-primary">
            <BookOpen className="size-3.5 shrink-0" aria-hidden="true" />
            <span>বিষয়ভিত্তিক অনুশীলন</span>
          </div>
          <h2 id="subjects-title" className="mt-3 font-display text-3xl leading-tight font-extrabold tracking-tight text-balance text-foreground sm:text-4xl lg:text-5xl">
            কী শিখতে চান আজ?
          </h2>
        </div>
        <Link
          href="/quick-practice"
          className="group inline-flex min-h-11 shrink-0 items-center gap-2 text-base font-semibold text-primary underline-offset-4 transition-colors hover:text-foreground hover:underline"
        >
          <span>সব বিষয় দেখুন</span>
          <ArrowRight
            className="size-4 transition-colors duration-150 ease-out"
            aria-hidden="true"
          />
        </Link>
      </div>

      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-base font-medium text-foreground/65">
          যে বিষয়ে আরও চর্চা দরকার, সেখান থেকেই শুরু করুন।
        </p>
        <div className="sm:w-72">
          <Label htmlFor="subject-search" className="sr-only">
            বিষয় খুঁজুন
          </Label>
          <InputGroup className="h-12 rounded-xl border-foreground/20 bg-card px-1">
            <InputGroupAddon align="inline-start" className="pl-3">
              <Search aria-hidden="true" className="size-4 text-muted-foreground" />
            </InputGroupAddon>
            <InputGroupInput
              id="subject-search"
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="বিষয় খুঁজুন…"
              className="h-full text-base"
            />
            {search && (
              <InputGroupAddon align="inline-end" className="pr-1">
                <InputGroupButton
                  type="button"
                  size="icon-sm"
                  variant="ghost"
                  onClick={() => setSearch("")}
                  aria-label="খোঁজা মুছুন"
                >
                  <X aria-hidden="true" />
                </InputGroupButton>
              </InputGroupAddon>
            )}
          </InputGroup>
        </div>
      </div>
      <p className="sr-only" role="status">
        {subjects.length}টি বিষয় পাওয়া গেছে
      </p>
      {subjects.length === 0 && (
        <div className="flex flex-col items-center gap-3 rounded-2xl bg-card p-6 text-center">
          <p className="text-lg font-bold">এই নামে কোনো বিষয় পাওয়া যায়নি</p>
          <Button
            type="button"
            variant="secondary"
            size="lg"
            onClick={() => setSearch("")}
            className="min-h-11 rounded-xl px-5 font-bold"
          >
            সব বিষয় দেখুন
          </Button>
        </div>
      )}
      <nav
        aria-label="অনুশীলনের বিষয়"
        className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4"
      >
        {subjects.map(({ name, detail, query, renderIcon }) => (
          <Link
            key={query}
            href={`/quick-practice?q=${encodeURIComponent(query)}`}
            className={cn(
              CARD_SURFACE_CLASS,
              CARD_INTERACTIVE_CLASS,
              "group flex min-w-0 flex-col items-start justify-start gap-2.5 p-4 ease-out focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring sm:p-4"
            )}
          >
            <span className="flex w-full items-center justify-between gap-3">
              <span
                aria-hidden="true"
                className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-background text-primary shadow-sm"
              >
                {renderIcon()}
              </span>
              <ArrowUpRight
                aria-hidden="true"
                className="size-5 text-foreground/45 transition-colors group-hover:text-primary"
              />
            </span>
            <span className="min-w-0">
              <span
                lang={name === "English" ? "en" : "bn"}
                className="block text-[1.35rem] leading-snug font-extrabold text-foreground group-hover:text-foreground sm:text-2xl"
              >
                {name}
              </span>
              <span className="mt-1 block text-base leading-snug font-medium text-foreground/65">
                {detail}
              </span>
            </span>
          </Link>
        ))}
      </nav>
    </div>
  )
}
