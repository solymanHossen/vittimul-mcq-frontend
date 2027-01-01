import {
  CARD_SURFACE_CLASS,
  CARD_INTERACTIVE_CLASS,
} from "@/components/ui/card-styles"
import { cn } from "@/lib/utils"

import type { Metadata } from "next"
import Link from "next/link"
import Image from "next/image"
import ctaBackground from "@/public/images/cta-blue-paper-background.webp"
import {
  ArrowRight,
  BookOpen,
  ListChecks,
  RotateCcw,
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
import { PricingSection } from "@/components/pricing-page-client"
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
  alternates: { canonical: "/" },
  openGraph: {
    title,
    description,
    type: "website",
    locale: "bn_BD",
    images: [
      {
        url: "/images/og-vittimul.png",
        width: 1200,
        height: 630,
        alt: "Vittimul MCQ — Live MCQ & Competitive Exam Preparation Platform",
      },
    ],
  },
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

const START_PATHS = [
  {
    number: "০১",
    title: "নতুন কিছু শিখব",
    description: "বিষয়ভিত্তিক নোট ও শিক্ষাসামগ্রী",
    href: "/study-materials",
    icon: BookOpen,
  },
  {
    number: "০২",
    title: "প্রস্তুতি যাচাই করব",
    description: "অ্যাকাউন্ট ছাড়াই নমুনা অনুশীলন",
    href: "#live-demo",
    icon: ListChecks,
  },
  {
    number: "০৩",
    title: "ভুলগুলো আবার শিখব",
    description: "রিভিশন ও পুনরায় অনুশীলন",
    href: "/practice",
    icon: RotateCcw,
  },
] as const

export default function HomePage() {
  const baseUrl =
    process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "") ||
    "https://vittimul.com"
  const jsonLd = JSON.stringify([
    {
      "@context": "https://schema.org",
      "@type": "Organization",
      name: "Vittimul MCQ",
      url: baseUrl,
      logo: `${baseUrl}/icons/icon-512.png`,
    },
    {
      "@context": "https://schema.org",
      "@type": "WebSite",
      name: "Vittimul MCQ",
      url: baseUrl,
      inLanguage: ["bn", "en"],
    },
  ]).replace(/</g, "\\u003c")

  return (
    <div
      lang="bn"
      className="flex min-h-screen flex-col bg-background text-foreground"
    >
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLd }}
      />
      <Navbar locale="bn" />
      <main id="main-content" tabIndex={-1} className="flex-1">
        <LandingHero />

        <section aria-labelledby="start-title" className="bg-background pb-5">
          <div className="mx-auto w-full max-w-(--site-container-max) px-4 sm:px-6 lg:px-8">
            <div className="rounded-3xl bg-landing-surface p-5 sm:p-7">
              <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
                <h2
                  id="start-title"
                  className="text-xl font-extrabold text-foreground sm:text-2xl"
                >
                  আপনি আজ কী করতে চান?
                </h2>
                <p className="text-sm font-medium text-muted-foreground">
                  নিজের প্রয়োজন অনুযায়ী শুরু করুন
                </p>
              </div>
              <nav
                aria-label="শুরু করার পথ"
                className="grid gap-3 lg:grid-cols-3"
              >
                {START_PATHS.map(
                  ({ number, title, description, href, icon: Icon }) => (
                    <Link
                      key={href}
                      href={href}
                      className="group flex min-w-0 items-center gap-3 rounded-2xl bg-background px-4 py-4 transition-colors hover:bg-background/75 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
                    >
                      <Icon
                        aria-hidden="true"
                        className="size-6 shrink-0 text-primary"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block text-lg font-bold text-foreground">
                          {title}
                        </span>
                        <span className="mt-1 block text-sm leading-relaxed text-foreground/65">
                          {description}
                        </span>
                      </span>
                      <span
                        aria-hidden="true"
                        className="text-xs font-bold text-foreground/35 group-hover:text-primary"
                      >
                        {number}
                      </span>
                    </Link>
                  )
                )}
              </nav>
            </div>
          </div>
        </section>

        {/* Section 2: Subject Directory */}
        <section
          id="categories"
          aria-labelledby="subjects-title"
          className="scroll-mt-22 bg-background py-12 sm:py-16 lg:py-20"
        >
          <div className="mx-auto w-full max-w-(--site-container-max) px-4 sm:px-6 lg:px-8">
            <LandingSubjectDirectory />
          </div>
        </section>

        {/* Section 3: Question Bank */}
        <section
          id="features"
          aria-labelledby="bank-title"
          className="scroll-mt-22 bg-landing-surface py-12 sm:py-16 lg:py-20"
        >
          <div className="mx-auto w-full max-w-(--site-container-max) px-4 sm:px-6 lg:px-8">
            <LandingQuestionBank />
          </div>
        </section>

        {/* Section 4: Interactive MCQ Practice */}
        <section
          id="live-demo"
          aria-labelledby="demo-title"
          className="scroll-mt-22 bg-background py-12 sm:py-16 lg:py-20"
        >
          <div className="mx-auto w-full max-w-(--site-container-max) px-4 sm:px-6 lg:px-8">
            <LandingMcqSection />
          </div>
        </section>

        {/* Section 5: Live exams and progress */}
        <section
          id="upcoming-exams"
          aria-labelledby="exams-title"
          className="scroll-mt-22 bg-landing-surface py-12 sm:py-16 lg:py-20"
        >
          <div className="mx-auto w-full max-w-(--site-container-max) px-4 sm:px-6 lg:px-8 grid items-start gap-10 lg:grid-cols-[minmax(0,1.3fr)_minmax(20rem,0.8fr)] lg:gap-14">
            <div className="min-w-0">
              <div className="mb-8 flex flex-col justify-between gap-5 sm:mb-10 sm:flex-row sm:items-end">
                <div>
                  <div className="inline-flex items-center gap-2 text-sm font-bold text-primary">
                    <CalendarDays
                      className="size-3.5 shrink-0"
                      aria-hidden="true"
                    />
                    <span>প্রকাশিত পরীক্ষার সূচি</span>
                  </div>
                  <h2 id="exams-title" className="mt-3 font-display text-3xl leading-tight font-extrabold tracking-tight text-balance text-foreground sm:text-4xl lg:text-5xl">
                    লাইভ পরীক্ষা
                  </h2>
                  <p className="mt-4 max-w-xl text-lg leading-relaxed text-foreground/65 sm:text-xl">
                    সময়, প্রশ্নসংখ্যা ও নিয়ম জেনে পরীক্ষায় অংশ নিন।
                  </p>
                </div>
                <Link
                  href="/exams"
                  className="group inline-flex min-h-11 shrink-0 items-center gap-2 text-base font-semibold text-primary underline-offset-4 transition-colors hover:text-foreground hover:underline"
                >
                  <span>সব পরীক্ষা</span>
                  <ArrowRight
                    className="size-4 transition-colors duration-150 ease-out"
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
          className="scroll-mt-22 bg-background py-12 sm:py-16 lg:py-20"
        >
          <div className="mx-auto w-full max-w-(--site-container-max) px-4 sm:px-6 lg:px-8">
            <div className="grid items-start gap-12 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-20">
              <div className="flex min-w-0 flex-col gap-5">
                <LandingResources />
                <Link
                  href="/community"
                  className={cn(
                    CARD_SURFACE_CLASS,
                    CARD_INTERACTIVE_CLASS,
                    "group flex items-center gap-3 px-5 py-4 ease-out hover:bg-accent/60 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
                  )}
                >
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent text-primary">
                    <MessageSquare className="size-4.5" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-lg font-bold text-foreground group-hover:text-foreground">
                      আরও প্রশ্ন আছে?
                    </span>
                    <span className="mt-1 block text-sm text-foreground/65">
                      লার্নিং কমিউনিটিতে জিজ্ঞাসা করুন
                    </span>
                  </span>
                  <ChevronRight
                    className="size-4 shrink-0 text-muted-foreground transition-colors duration-150 ease-out group-hover:text-primary"
                    aria-hidden="true"
                  />
                </Link>
              </div>

              <div className="min-w-0">
                <div className="mb-8">
                  <div className="inline-flex items-center gap-2 text-sm font-bold text-primary">
                    <CircleHelp
                      className="size-3.5 shrink-0"
                      aria-hidden="true"
                    />
                    <span>সাধারণ জিজ্ঞাসা</span>
                  </div>
                  <h2 id="faq-title" className="mt-3 font-display text-3xl leading-tight font-extrabold tracking-tight text-balance text-foreground sm:text-4xl lg:text-5xl">
                    শুরুটা সহজ হোক
                  </h2>
                  <p className="mt-4 text-lg leading-relaxed text-foreground/65 sm:text-xl">
                    অনুশীলন, পরীক্ষা ও অ্যাকাউন্ট নিয়ে সাধারণ প্রশ্নের উত্তর।
                  </p>
                </div>
                <LandingFaq items={FAQ} />
              </div>
            </div>
          </div>
        </section>

        <PricingSection compact />

        {/* Section 7: Final conversion CTA */}
        <section
          aria-labelledby="cta-title"
          className="bg-background py-14 sm:py-20"
        >
          <div className="mx-auto w-full max-w-(--site-container-max) px-4 sm:px-6 lg:px-8">
            <div className="relative isolate flex flex-col items-center overflow-hidden rounded-3xl bg-landing-surface px-6 py-14 text-center sm:px-12 sm:py-20">
              <Image
                src={ctaBackground}
                alt=""
                aria-hidden="true"
                fill
                sizes="(min-width: 1440px) 1380px, 100vw"
                placeholder="blur"
                className="pointer-events-none -z-10 object-cover object-center opacity-55 mix-blend-luminosity dark:opacity-10"
              />
              <span className="inline-flex items-center gap-2 rounded-full bg-card px-3.5 py-1.5 text-xs font-semibold text-primary">
                <span
                  aria-hidden="true"
                  className="size-2 rounded-full bg-primary"
                />
                নিজের গতিতে শেখার শুরু
              </span>
              <h2
                id="cta-title"
                className="mt-5 max-w-3xl font-display text-3xl leading-tight font-extrabold tracking-tight text-balance text-foreground sm:text-4xl lg:text-5xl"
              >
                আপনার পরের অধ্যায় শুরু হোক আজই।
              </h2>

              <p className="mt-5 max-w-xl text-lg leading-relaxed text-foreground/65 sm:text-xl">
                বিনামূল্যে অ্যাকাউন্ট তৈরি করে লাইভ পরীক্ষা, প্রশ্নব্যাংক ও স্পেসড রিভিশন
                দিয়ে নিজের প্রস্তুতি যাচাই করুন।
              </p>

              <div className="mt-8 flex w-full flex-col items-center justify-center gap-3 sm:w-auto sm:flex-row">
                <Link
                  href="/register"
                  className="group inline-flex min-h-14 w-full items-center justify-center gap-2 rounded-full bg-primary px-7 text-base font-bold text-primary-foreground shadow-sm transition-[background-color,border-color,color,box-shadow] duration-150 ease-out hover:bg-primary/90 hover:shadow-md sm:w-auto"
                >
                  <span>ফ্রি অ্যাকাউন্ট তৈরি করুন</span>
                  <ArrowRight
                    className="size-4 transition-colors duration-150 ease-out"
                    aria-hidden="true"
                  />
                </Link>
                <Link
                  href="/exams"
                  className="inline-flex min-h-14 w-full items-center justify-center gap-2 rounded-full bg-background px-7 text-base font-bold text-foreground transition-colors duration-200 ease-out hover:text-primary sm:w-auto"
                >
                  <span>সব পরীক্ষা দেখুন</span>
                </Link>
              </div>

              <ul className="mt-5 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-sm font-medium text-foreground/65">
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
