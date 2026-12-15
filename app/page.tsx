import type { Metadata } from "next"
import { Anek_Bangla } from "next/font/google"
import Link from "next/link"
import {
  ArrowRight,
  CalendarDays,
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
import { LandingContinuation } from "@/components/landing-continuation"
import { cn } from "@/lib/utils"

const sectionDisplay = Anek_Bangla({
  subsets: ["bengali"],
  axes: ["wdth"],
  display: "swap",
  adjustFontFallback: false,
})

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
]

const CONTAINER = "landing-container"

function SectionAmbient({
  side,
  gradientId,
}: {
  side: "left" | "right"
  gradientId: string
}) {
  const isRight = side === "right"

  return (
    <>
      {/* Soft blurred pastel ambient sky cloud */}
      <div
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute -top-28 -z-10 h-[36rem] w-[42rem] rounded-full bg-radial from-[#dcecff]/55 via-[#eef6ff]/25 to-transparent blur-3xl dark:from-primary/10 dark:via-primary/4",
          isRight ? "-right-28" : "-left-28"
        )}
      />
      {/* Feathered bottom corner wave that dissolves organically on all edges */}
      <svg
        aria-hidden="true"
        viewBox="0 0 460 150"
        fill="none"
        preserveAspectRatio="none"
        className={cn(
          "pointer-events-none absolute bottom-0 -z-10 h-32 w-[44%] sm:h-44 dark:opacity-14",
          isRight
            ? "right-0 [mask-image:radial-gradient(ellipse_92%_86%_at_100%_72%,black_12%,transparent_80%)]"
            : "left-0 [mask-image:radial-gradient(ellipse_92%_86%_at_0%_72%,black_12%,transparent_80%)]"
        )}
      >
        <path
          d={
            isRight
              ? "M460 14C358 28 248 68 140 108C82 129 36 142 0 150H460V14Z"
              : "M0 14C102 28 212 68 320 108C378 129 424 142 460 150H0V14Z"
          }
          fill={`url(#${gradientId})`}
        />
        <defs>
          <linearGradient
            id={gradientId}
            x1={isRight ? "40" : "420"}
            y1="150"
            x2={isRight ? "460" : "0"}
            y2="20"
            gradientUnits="userSpaceOnUse"
          >
            <stop stopColor="#e6f2ff" stopOpacity="0.5" />
            <stop offset="1" stopColor="#c8e1ff" stopOpacity="0.82" />
          </linearGradient>
        </defs>
      </svg>
    </>
  )
}

export default function HomePage() {
  return (
    <div
      lang="bn"
      className="flex min-h-screen flex-col bg-background text-foreground"
    >
      <Navbar />
      <main id="main-content" tabIndex={-1} className="flex-1">
        <LandingHero />

        {/* Section 2: Subject Directory — RIGHT ambient */}
        <section
          id="categories"
          aria-labelledby="subjects-title"
          className="relative isolate overflow-hidden bg-linear-to-b from-[#f2f8ff] via-[#f8fbff] to-[#f4f9ff] py-16 sm:py-20 lg:py-24 dark:from-background dark:via-background dark:to-background"
        >
          <SectionAmbient side="right" gradientId="cat-ambient-wave" />
          <div className={CONTAINER}>
            <LandingSubjectDirectory />
          </div>
        </section>

        {/* Section 3: Question Bank — LEFT ambient */}
        <section
          id="features"
          aria-labelledby="bank-title"
          className="relative isolate overflow-hidden bg-linear-to-b from-[#f4f9ff] via-[#ffffff] to-[#f8fbff] py-16 sm:py-20 lg:py-24 dark:from-background dark:via-background dark:to-background"
        >
          <SectionAmbient side="left" gradientId="bank-ambient-wave" />
          <div className={CONTAINER}>
            <LandingQuestionBank />
          </div>
        </section>

        {/* Section 4: Interactive MCQ Practice — RIGHT ambient */}
        <section
          id="live-demo"
          aria-labelledby="demo-title"
          className="relative isolate overflow-hidden bg-linear-to-b from-[#f8fbff] via-[#f4f9ff] to-[#ffffff] py-16 sm:py-20 lg:py-24 dark:from-background dark:via-background dark:to-background"
        >
          <SectionAmbient side="right" gradientId="demo-ambient-wave" />
          <div className={CONTAINER}>
            <LandingMcqSection />
          </div>
        </section>

        {/* Section 5: Live Exams — LEFT ambient */}
        <section
          id="upcoming-exams"
          aria-labelledby="exams-title"
          className="relative isolate overflow-hidden bg-linear-to-b from-[#ffffff] via-[#fafdff] to-[#f4f9ff] py-16 sm:py-20 lg:py-24 dark:from-background dark:via-background dark:to-background"
        >
          <SectionAmbient side="left" gradientId="exams-ambient-wave" />
          <div className={CONTAINER}>
            <div className="mb-10 flex flex-col justify-between gap-6 lg:mb-12 lg:flex-row lg:items-end">
              <div className="max-w-2xl">
                <div className="inline-flex items-center gap-2 rounded-full bg-linear-to-r from-[#eaf4ff] to-[#f4f9ff] px-4 py-1.5 text-[12.5px] font-semibold text-[#1864d4] shadow-[0_4px_14px_-4px_rgba(37,99,235,0.1)] sm:py-2 sm:text-[13px] dark:from-primary/18 dark:to-primary/8 dark:text-primary dark:shadow-none">
                  <CalendarDays
                    className="size-3.5 shrink-0"
                    strokeWidth={2.1}
                    aria-hidden="true"
                  />
                  <span>প্রকাশিত পরীক্ষার সূচি</span>
                </div>

                <h2
                  id="exams-title"
                  style={{ fontVariationSettings: '"wght" 620, "wdth" 98' }}
                  className={cn(
                    sectionDisplay.className,
                    "mt-5 text-[2.3rem] leading-[1.24] font-semibold tracking-[-0.02em] text-[#0f172a] sm:text-[2.85rem] lg:text-[2.65rem] xl:text-[3.2rem] dark:text-foreground"
                  )}
                >
                  <span>লাইভ পরীক্ষায় </span>
                  <span
                    style={{ fontVariationSettings: '"wght" 760, "wdth" 98' }}
                    className="bg-linear-to-b from-[#459cff] via-[#2b82f6] to-[#1d6de4] bg-clip-text font-bold text-transparent dark:from-[#bfdbfe] dark:via-[#93c5fd] dark:to-[#60a5fa]"
                  >
                    অংশ নিন।
                  </span>
                </h2>

                <p className="mt-4 max-w-xl text-[15.5px] leading-[1.78] font-normal text-pretty text-[#475569] sm:text-[16.5px] xl:text-[17px] dark:text-muted-foreground">
                  সময়, প্রশ্নসংখ্যা ও পরীক্ষার নিয়ম জেনে অংশ নিন। এখানে প্রকাশিত লাইভ
                  পরীক্ষাগুলো দেখুন।
                </p>
              </div>

              <Link
                href="/exams"
                className="group inline-flex h-12 shrink-0 items-center justify-center gap-2 self-start rounded-full bg-card px-6.5 text-[14.5px] font-semibold text-[#0f172a] shadow-[0_10px_26px_-6px_rgba(37,99,235,0.12),0_3px_10px_rgba(15,23,42,0.04)] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 hover:bg-[#f0f7ff] hover:text-[#155cd4] hover:shadow-[0_16px_32px_-8px_rgba(29,110,240,0.18)] active:translate-y-0 active:scale-[0.985] lg:self-end dark:text-foreground dark:hover:bg-[#1e2d44] dark:hover:text-primary"
              >
                <span>সব পরীক্ষা দেখুন</span>
                <ArrowRight
                  className="size-4 text-[#1d6ef0] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-1 dark:text-primary"
                  aria-hidden="true"
                />
              </Link>
            </div>
            <LandingExams />
          </div>
        </section>

        {/* Section 6: Continuation & Study Materials — RIGHT ambient */}
        <section
          id="how-it-works"
          aria-labelledby="continuation-title"
          className="relative isolate overflow-hidden bg-linear-to-b from-[#f4f9ff] via-[#f9fcff] to-[#ffffff] py-16 sm:py-20 lg:py-24 dark:from-background dark:via-background dark:to-background"
        >
          <SectionAmbient side="right" gradientId="how-ambient-wave" />
          <div className={CONTAINER}>
            <LandingContinuation />
          </div>
        </section>

        {/* Section 7: FAQ — LEFT ambient */}
        <section
          aria-labelledby="faq-title"
          className="relative isolate overflow-hidden bg-linear-to-b from-[#ffffff] via-[#f9fcff] to-[#f2f7ff] pt-16 pb-20 sm:pt-20 sm:pb-24 lg:pt-24 lg:pb-28 dark:from-background dark:via-background dark:to-background"
        >
          <SectionAmbient side="left" gradientId="faq-ambient-wave" />
          <div className={CONTAINER}>
            <div className="grid items-start gap-10 lg:grid-cols-[0.78fr_1.22fr] lg:gap-12 xl:gap-16">
              <div className="min-w-0">
                <div className="inline-flex items-center gap-2 rounded-full bg-linear-to-r from-[#eaf4ff] to-[#f4f9ff] px-4 py-1.5 text-[12.5px] font-semibold text-[#1864d4] shadow-[0_4px_14px_-4px_rgba(37,99,235,0.1)] sm:py-2 sm:text-[13px] dark:from-primary/18 dark:to-primary/8 dark:text-primary dark:shadow-none">
                  <CircleHelp
                    className="size-3.5 shrink-0"
                    strokeWidth={2.1}
                    aria-hidden="true"
                  />
                  <span>সাধারণ জিজ্ঞাসা</span>
                </div>

                <h2
                  id="faq-title"
                  style={{ fontVariationSettings: '"wght" 620, "wdth" 98' }}
                  className={cn(
                    sectionDisplay.className,
                    "mt-5 text-[2.3rem] leading-[1.24] font-semibold tracking-[-0.02em] text-[#0f172a] sm:text-[2.85rem] lg:text-[2.55rem] xl:text-[3.2rem] dark:text-foreground"
                  )}
                >
                  <span>শুরুটা </span>
                  <span
                    style={{ fontVariationSettings: '"wght" 760, "wdth" 98' }}
                    className="bg-linear-to-b from-[#459cff] via-[#2b82f6] to-[#1d6de4] bg-clip-text font-bold text-transparent dark:from-[#bfdbfe] dark:via-[#93c5fd] dark:to-[#60a5fa]"
                  >
                    সহজ হোক।
                  </span>
                </h2>

                <p className="mt-5 max-w-[26rem] text-[15.5px] leading-[1.78] font-normal text-pretty text-[#475569] sm:text-[16.5px] dark:text-muted-foreground">
                  অনুশীলন, পরীক্ষা ও অ্যাকাউন্ট নিয়ে সাধারণ কিছু প্রশ্নের উত্তর এখানে এক
                  নজরে দেখে নিন।
                </p>

                {/* Helpful community anchor card */}
                <Link
                  href="/community"
                  className="group mt-8 flex max-w-[24rem] items-center gap-3.5 rounded-[20px] bg-card px-4.5 py-4 shadow-[0_12px_30px_-8px_rgba(37,99,235,0.1),0_3px_12px_-2px_rgba(15,23,42,0.04)] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 hover:bg-[#f2f8ff] hover:shadow-[0_16px_36px_-8px_rgba(29,110,240,0.16)] dark:shadow-[0_14px_34px_-6px_rgba(0,0,0,0.45)] dark:hover:bg-[#1a273d]"
                >
                  <span className="flex size-11 shrink-0 items-center justify-center rounded-[14px] bg-[#eaf2ff] text-[#1d6ef0] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-105 group-hover:-rotate-3 group-hover:bg-[#1d6ef0] group-hover:text-white dark:bg-primary/14 dark:text-primary dark:group-hover:bg-primary dark:group-hover:text-primary-foreground">
                    <MessageSquare className="size-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[14.5px] font-semibold text-[#0f172a] transition-colors group-hover:text-[#155cd4] dark:text-foreground dark:group-hover:text-primary">
                      আরও প্রশ্ন আছে?
                    </p>
                    <p className="mt-0.5 text-[12.5px] text-[#64748b] dark:text-muted-foreground">
                      লার্নিং কমিউনিটিতে জিজ্ঞাসা করুন
                    </p>
                  </div>
                  <ChevronRight
                    className="size-4 shrink-0 text-[#94a3b8] transition-all duration-300 group-hover:translate-x-1 group-hover:text-[#1d6ef0] dark:text-muted-foreground dark:group-hover:text-primary"
                    aria-hidden="true"
                  />
                </Link>
              </div>

              <LandingFaq items={FAQ} />
            </div>
          </div>
        </section>
      </main>
      <LandingFooter />
    </div>
  )
}
