import type { Metadata } from "next"
import Link from "next/link"
import {
  ArrowRight,
  CalendarDays,
  Check,
  ChevronRight,
  CircleHelp,
  MessageSquare,
} from "lucide-react"
import { Navbar } from "@/components/navbar"
import { LandingSubjectDirectory } from "@/components/landing-subject-directory"
import { LandingQuestionBank } from "@/components/landing-question-bank"
import { LandingHero } from "@/components/landing-hero"
import { LandingFaq } from "@/components/landing-faq"
import { LandingFooter } from "@/components/landing-footer"
import { LandingExams } from "@/components/landing-exams"
import { LandingMcqSection } from "@/components/landing-mcq-section"
import {
  LandingProgress,
  LandingResources,
} from "@/components/landing-continuation"

const title = "ভিত্তিমূল — চাকরি, ভর্তি ও বিষয়ভিত্তিক শেখার প্ল্যাটফর্ম"
const description =
  "চাকরির প্রস্তুতি, বিশ্ববিদ্যালয়ে ভর্তি ও বিষয়ভিত্তিক শেখা—এক ঠিকানায় পড়াশোনা, প্রশ্নব্যাংক, MCQ অনুশীলন, পরীক্ষা, রিভিশন এবং নিজের অগ্রগতি দেখুন।"

export const metadata: Metadata = {
  title: { absolute: title },
  description,
  openGraph: { title, description, type: "website", locale: "bn_BD" },
}

const FAQ = [
  {
    q: "কোন বিষয় দিয়ে শুরু করব?",
    a: "নতুন কিছু শিখতে শিক্ষাসামগ্রী দেখুন। নির্দিষ্ট পরীক্ষার জন্য প্রশ্নব্যাংক খুঁজুন। আর নিজের অবস্থান বুঝতে অল্প কয়েকটি প্রশ্নের অনুশীলন দিয়ে শুরু করতে পারেন।",
  },
  {
    q: "পড়াশোনা ও পরীক্ষার জন্য অ্যাকাউন্ট লাগবে?",
    a: "এই পেজের নমুনা MCQ অনুশীলনে অ্যাকাউন্ট প্রয়োজন নেই। নিজের পড়াশোনা, পরীক্ষা ও অগ্রগতি এক জায়গায় রাখতে অ্যাকাউন্ট তৈরি করে লগইন করুন।",
  },
  {
    q: "পরীক্ষায় নেগেটিভ মার্কিং কীভাবে কাজ করে?",
    a: "প্রতিটি পরীক্ষার শুরুতে সময়, নম্বর ও নেগেটিভ মার্কিংয়ের নিয়ম দেখানো হয়। উত্তর দেওয়ার আগে সেই পরীক্ষার নিয়ম পড়ে নিন। ফলাফল থেকে সঠিক, ভুল ও বাদ দেওয়া উত্তর পর্যালোচনা করতে পারবেন।",
  },
  {
    q: "মোবাইল থেকে পড়া ও পরীক্ষা দেওয়া যাবে?",
    a: "হ্যাঁ। মোবাইল, ট্যাবলেট ও কম্পিউটারে পড়া, অনুশীলন এবং পরীক্ষার ব্যবস্থা আছে। আপনার পছন্দ অনুযায়ী লাইট বা ডার্ক থিমও বেছে নিতে পারবেন।",
  },
] as const

const RISK_REVERSAL_POINTS = [
  "ফ্রি প্ল্যান দিয়েই শুরু",
  "কোনো পেমেন্ট কার্ড লাগবে না",
  "মোবাইল ও ডেস্কটপ সাপোর্ট",
] as const

const VALUE_PILLARS = [
  {
    metric: "১০,০০০+",
    label: "ব্যাখ্যাসহ যাচাইকৃত প্রশ্ন",
  },
  {
    metric: "FSRS",
    label: "স্মার্ট রিভিশন ইঞ্জিন",
  },
  {
    metric: "−০.২৫",
    label: "রিয়েল-টাইম নেগেটিভ মার্কিং",
  },
  {
    metric: "১০০%",
    label: "তাৎক্ষণিক ভুল ও স্কোর বিশ্লেষণ",
  },
] as const

export default function HomePage() {
  return (
    <div
      lang="bn"
      className="landing-page flex min-h-screen flex-col bg-background text-foreground"
    >
      <Navbar locale="bn" />
      <main id="main-content" tabIndex={-1} className="flex-1">
        <LandingHero />

        {/* High-Contrast Architectural Value Strip */}
        <section
          lang="bn"
          aria-label="প্ল্যাটফর্মের মূল সক্ষমতা"
          className="border-y border-border bg-accent/70 py-5 text-foreground sm:py-6"
        >
          <div className="landing-container">
            <dl className="grid grid-cols-2 gap-x-4 gap-y-4 sm:grid-cols-4 sm:gap-6 lg:gap-8">
              {VALUE_PILLARS.map((item) => (
                <div
                  key={item.metric}
                  className="flex flex-col border-l-2 border-primary/50 pl-3 sm:pl-4"
                >
                  <dt className="font-display text-xl font-bold tracking-normal text-foreground tabular-nums sm:text-2xl">
                    {item.metric}
                  </dt>
                  <dd className="mt-1 text-[11px] leading-snug text-muted-foreground sm:text-xs">
                    {item.label}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        {/* Section 2: Subject Directory */}
        <section
          id="categories"
          aria-labelledby="subjects-title"
          className="bg-background py-9 sm:py-11 lg:py-12"
        >
          <div className="landing-container">
            <LandingSubjectDirectory />
          </div>
        </section>

        {/* Section 3: Question Bank */}
        <section
          id="features"
          aria-labelledby="bank-title"
          className="border-y border-border bg-card py-9 sm:py-11 lg:py-12"
        >
          <div className="landing-container">
            <LandingQuestionBank />
          </div>
        </section>

        {/* Section 4: Interactive MCQ Practice */}
        <section
          id="live-demo"
          aria-labelledby="demo-title"
          className="bg-background py-9 sm:py-11 lg:py-12"
        >
          <div className="landing-container">
            <LandingMcqSection />
          </div>
        </section>

        {/* Section 5: Live exams and progress */}
        <section
          id="upcoming-exams"
          aria-labelledby="exams-title"
          className="border-y border-border bg-card py-9 sm:py-11 lg:py-12"
        >
          <div className="landing-container grid items-start gap-6 lg:grid-cols-[minmax(0,1.55fr)_minmax(18rem,0.8fr)] lg:gap-8">
            <div className="min-w-0">
              <div className="mb-5 flex flex-col justify-between gap-3 sm:mb-6 sm:flex-row sm:items-end">
                <div>
                  <div className="inline-flex items-center gap-2 text-xs font-semibold text-primary sm:text-sm">
                    <CalendarDays
                      className="size-3.5 shrink-0"
                      aria-hidden="true"
                    />
                    <span>প্রকাশিত পরীক্ষার সূচি</span>
                  </div>
                  <h2
                    id="exams-title"
                    className="mt-2 font-display text-2xl leading-tight font-bold tracking-normal text-balance text-foreground sm:text-[1.8rem]"
                  >
                    লাইভ পরীক্ষা
                  </h2>
                  <p className="mt-2 max-w-xl text-sm study-copy text-pretty text-muted-foreground">
                    সময়, প্রশ্নসংখ্যা ও নিয়ম জেনে পরীক্ষায় অংশ নিন।
                  </p>
                </div>
                <Link
                  href="/exams"
                  className="group inline-flex min-h-10 items-center gap-1.5 text-sm font-semibold text-primary transition-colors hover:text-primary/80"
                >
                  <span>সব পরীক্ষা</span>
                  <ArrowRight
                    className="size-4 transition-transform duration-200 group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                </Link>
              </div>
              <LandingExams />
            </div>

            <aside aria-label="আপনার অগ্রগতি">
              <LandingProgress />
            </aside>
          </div>
        </section>

        {/* Section 6: Resources and FAQ */}
        <section
          id="how-it-works"
          aria-labelledby="faq-title"
          className="border-b border-border bg-background py-9 sm:py-11 lg:py-12"
        >
          <div className="landing-container">
            <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)] lg:gap-8">
              <div className="min-w-0 space-y-4">
                <LandingResources />
                <Link
                  href="/community"
                  className="group flex items-center gap-3 rounded-2xl border border-border bg-card px-4 py-3.5 transition-colors hover:border-primary/35 hover:bg-secondary/50"
                >
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent text-primary">
                    <MessageSquare className="size-4.5" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-foreground group-hover:text-primary">
                      আরও প্রশ্ন আছে?
                    </span>
                    <span className="mt-0.5 block text-xs text-muted-foreground">
                      লার্নিং কমিউনিটিতে জিজ্ঞাসা করুন
                    </span>
                  </span>
                  <ChevronRight
                    className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary"
                    aria-hidden="true"
                  />
                </Link>
              </div>

              <div className="min-w-0">
                <div className="mb-4">
                  <div className="inline-flex items-center gap-2 text-xs font-semibold text-primary sm:text-sm">
                    <CircleHelp
                      className="size-3.5 shrink-0"
                      aria-hidden="true"
                    />
                    <span>সাধারণ জিজ্ঞাসা</span>
                  </div>
                  <h2
                    id="faq-title"
                    className="mt-2 font-display text-2xl leading-tight font-bold tracking-normal text-balance text-foreground sm:text-[1.8rem]"
                  >
                    শুরুটা সহজ হোক
                  </h2>
                  <p className="mt-2 text-sm study-copy text-pretty text-muted-foreground">
                    অনুশীলন, পরীক্ষা ও অ্যাকাউন্ট নিয়ে সাধারণ প্রশ্নের উত্তর।
                  </p>
                </div>
                <LandingFaq items={FAQ} />
              </div>
            </div>
          </div>
        </section>

        {/* Section 7: Final conversion CTA */}
        <section
          aria-labelledby="cta-title"
          className="bg-background py-9 sm:py-11"
        >
          <div className="landing-container">
            <div className="flex flex-col items-center rounded-3xl border border-primary/15 bg-accent/70 px-5 py-9 text-center sm:px-8 sm:py-11">
              <span className="inline-flex items-center gap-2 rounded-full border border-primary/15 bg-card px-3.5 py-1.5 text-xs font-semibold text-primary">
                <span
                  aria-hidden="true"
                  className="size-2 rounded-full bg-primary"
                />
                শুরু করতে সময় লাগে ১ মিনিটেরও কম
              </span>
              <h2
                id="cta-title"
                className="mt-4 max-w-2xl font-display text-2xl leading-tight font-bold tracking-normal text-balance text-foreground sm:text-3xl"
              >
                আজই শুরু করুন আপনার স্মার্ট প্রস্তুতি
              </h2>

              <p className="mt-3 max-w-xl text-sm study-copy text-pretty text-muted-foreground sm:text-base">
                বিনামূল্যে অ্যাকাউন্ট তৈরি করে লাইভ পরীক্ষা, প্রশ্নব্যাংক ও স্পেসড রিভিশন
                দিয়ে নিজের প্রস্তুতি যাচাই করুন।
              </p>

              <div className="mt-8 flex w-full flex-col items-center justify-center gap-3 sm:w-auto sm:flex-row">
                <Link
                  href="/register"
                  className="group inline-flex h-11.5 w-full items-center justify-center gap-2 rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground shadow-sm transition-[transform,background-color,box-shadow] duration-200 ease-out hover:-translate-y-0.5 hover:bg-primary/90 hover:shadow-md active:translate-y-0 sm:w-auto"
                >
                  <span>ফ্রি অ্যাকাউন্ট তৈরি করুন</span>
                  <ArrowRight
                    className="size-4 transition-transform duration-200 ease-out group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                </Link>
                <Link
                  href="/exams"
                  className="inline-flex h-11.5 w-full items-center justify-center gap-2 rounded-full border border-border bg-card px-6 text-sm font-semibold text-foreground transition-colors duration-200 ease-out hover:border-primary/40 hover:text-primary sm:w-auto"
                >
                  <span>সব পরীক্ষা দেখুন</span>
                </Link>
              </div>

              <ul className="mt-5 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs font-medium text-muted-foreground">
                {RISK_REVERSAL_POINTS.map((point) => (
                  <li key={point} className="inline-flex items-center gap-1.5">
                    <Check
                      className="size-3.5 shrink-0 text-primary"
                      strokeWidth={2.5}
                      aria-hidden="true"
                    />
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>
      </main>
      <LandingFooter />
    </div>
  )
}
