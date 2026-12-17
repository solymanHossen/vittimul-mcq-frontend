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
import { LandingContinuation } from "@/components/landing-continuation"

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

export default function HomePage() {
  return (
    <div
      lang="bn"
      className="flex min-h-screen flex-col bg-background text-foreground"
    >
      <Navbar />
      <main id="main-content" tabIndex={-1} className="flex-1">
        <LandingHero />

        {/* Section 2: Subject Directory */}
        <section
          id="categories"
          aria-labelledby="subjects-title"
          className="border-t border-border/40 bg-background py-16 sm:py-20 lg:py-24"
        >
          <div className="landing-container">
            <LandingSubjectDirectory />
          </div>
        </section>

        {/* Section 3: Question Bank */}
        <section
          id="features"
          aria-labelledby="bank-title"
          className="border-t border-border/40 bg-card/55 py-16 sm:py-20 lg:py-24"
        >
          <div className="landing-container">
            <LandingQuestionBank />
          </div>
        </section>

        {/* Section 4: Interactive MCQ Practice */}
        <section
          id="live-demo"
          aria-labelledby="demo-title"
          className="border-t border-border/40 bg-background py-16 sm:py-20 lg:py-24"
        >
          <div className="landing-container">
            <LandingMcqSection />
          </div>
        </section>

        {/* Section 5: Live Exams */}
        <section
          id="upcoming-exams"
          aria-labelledby="exams-title"
          className="border-t border-border/40 bg-card/55 py-16 sm:py-20 lg:py-24"
        >
          <div className="landing-container">
            <div className="mb-10 flex flex-col justify-between gap-6 lg:mb-12 lg:flex-row lg:items-end">
              <div className="max-w-2xl">
                <div className="inline-flex items-center gap-2 rounded-full bg-accent/70 px-4 py-1.5 text-xs font-semibold text-accent-foreground sm:py-2 sm:text-[13px] dark:bg-primary/15 dark:text-primary">
                  <CalendarDays
                    className="size-3.5 shrink-0"
                    strokeWidth={2.1}
                    aria-hidden="true"
                  />
                  <span>প্রকাশিত পরীক্ষার সূচি</span>
                </div>

                <h2
                  id="exams-title"
                  className="font-display mt-5 text-[2.25rem] leading-[1.2] font-semibold text-balance text-foreground sm:text-[2.75rem] lg:text-[2.5rem] xl:text-[3.1rem]"
                >
                  <span>লাইভ পরীক্ষায় </span>
                  <span className="font-bold text-primary">অংশ নিন।</span>
                </h2>

                <p className="mt-4 max-w-xl text-[15.5px] leading-[1.78] font-normal text-pretty text-muted-foreground sm:text-base xl:text-[17px]">
                  সময়, প্রশ্নসংখ্যা ও পরীক্ষার নিয়ম জেনে অংশ নিন। এখানে প্রকাশিত
                  লাইভ পরীক্ষাগুলো দেখুন।
                </p>
              </div>

              <Link
                href="/exams"
                className="group inline-flex h-12 shrink-0 items-center justify-center gap-2 self-start rounded-full bg-card px-6.5 text-[14.5px] font-semibold text-foreground shadow-xs ring-1 ring-border/70 transition-[transform,background-color,box-shadow] duration-200 ease-out hover:-translate-y-0.5 hover:bg-secondary/70 hover:text-primary hover:shadow-sm active:translate-y-0 lg:self-end"
              >
                <span>সব পরীক্ষা দেখুন</span>
                <ArrowRight
                  className="size-4 text-primary transition-transform duration-200 ease-out group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </Link>
            </div>
            <LandingExams />
          </div>
        </section>

        {/* Section 6: Continuation & Study Materials */}
        <section
          id="how-it-works"
          aria-labelledby="continuation-title"
          className="border-t border-border/40 bg-background py-16 sm:py-20 lg:py-24"
        >
          <div className="landing-container">
            <LandingContinuation />
          </div>
        </section>

        {/* Section 7: FAQ */}
        <section
          aria-labelledby="faq-title"
          className="border-t border-border/40 bg-card/55 py-16 sm:py-20 lg:py-24"
        >
          <div className="landing-container">
            <div className="grid items-start gap-10 lg:grid-cols-[0.78fr_1.22fr] lg:gap-12 xl:gap-16">
              <div className="min-w-0">
                <div className="inline-flex items-center gap-2 rounded-full bg-accent/70 px-4 py-1.5 text-xs font-semibold text-accent-foreground sm:py-2 sm:text-[13px] dark:bg-primary/15 dark:text-primary">
                  <CircleHelp
                    className="size-3.5 shrink-0"
                    strokeWidth={2.1}
                    aria-hidden="true"
                  />
                  <span>সাধারণ জিজ্ঞাসা</span>
                </div>

                <h2
                  id="faq-title"
                  className="font-display mt-5 text-[2.25rem] leading-[1.24] font-semibold text-balance text-foreground sm:text-[2.75rem] lg:text-[2.5rem] xl:text-[3.1rem]"
                >
                  <span>শুরুটা </span>
                  <span className="font-bold text-primary">সহজ হোক।</span>
                </h2>

                <p className="mt-4 max-w-[26rem] text-[15.5px] leading-[1.78] font-normal text-pretty text-muted-foreground sm:text-base">
                  অনুশীলন, পরীক্ষা ও অ্যাকাউন্ট নিয়ে সাধারণ কিছু প্রশ্নের উত্তর
                  এখানে এক নজরে দেখে নিন।
                </p>

                <Link
                  href="/community"
                  className="group mt-7 flex max-w-[24rem] items-center gap-3.5 rounded-2xl bg-card px-4.5 py-4 shadow-xs ring-1 ring-border/50 transition-[transform,box-shadow,background-color] duration-200 ease-out hover:-translate-y-0.5 hover:bg-secondary/30 hover:shadow-sm"
                >
                  <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-accent/65 text-primary transition-colors duration-200 ease-out group-hover:bg-primary group-hover:text-primary-foreground dark:bg-primary/15">
                    <MessageSquare className="size-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[14.5px] font-semibold text-foreground transition-colors duration-200 ease-out group-hover:text-primary">
                      আরও প্রশ্ন আছে?
                    </p>
                    <p className="mt-0.5 text-[12.5px] text-pretty text-muted-foreground">
                      লার্নিং কমিউনিটিতে জিজ্ঞাসা করুন
                    </p>
                  </div>
                  <ChevronRight
                    className="size-4 shrink-0 text-muted-foreground/70 transition-transform duration-200 ease-out group-hover:translate-x-0.5 group-hover:text-primary"
                    aria-hidden="true"
                  />
                </Link>
              </div>

              <LandingFaq items={FAQ} />
            </div>
          </div>
        </section>

        {/* Section 8: Final Conversion CTA & Risk Reversal */}
        <section
          aria-labelledby="cta-title"
          className="border-t border-border/40 bg-background py-16 sm:py-20"
        >
          <div className="landing-container">
            <div className="relative isolate flex flex-col items-center overflow-hidden rounded-3xl bg-card px-6 py-12 text-center shadow-md ring-1 ring-border/60 sm:px-10 sm:py-16">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-56 bg-radial-[at_50%_0%] from-accent/55 via-accent/15 to-transparent dark:from-primary/14 dark:via-primary/5"
              />
              <h2
                id="cta-title"
                className="font-display max-w-2xl text-[2rem] leading-[1.22] font-semibold text-balance text-foreground sm:text-[2.6rem] lg:text-[2.95rem]"
              >
                <span>আজই শুরু করুন আপনার </span>
                <span className="font-bold text-primary">স্মার্ট প্রস্তুতি।</span>
              </h2>

              <p className="mt-4 max-w-xl text-[15.5px] leading-[1.78] text-pretty text-muted-foreground sm:text-base">
                বিনামূল্যে অ্যাকাউন্ট তৈরি করে লাইভ পরীক্ষা, প্রশ্নব্যাংক ও
                স্পেসড রিভিশন দিয়ে নিজের প্রস্তুতি যাচাই করুন।
              </p>

              <div className="mt-8 flex w-full flex-col items-center justify-center gap-3 sm:w-auto sm:flex-row">
                <Link
                  href="/register"
                  className="group inline-flex h-12.5 w-full items-center justify-center gap-2 rounded-full bg-primary px-7 text-[15px] font-semibold text-primary-foreground shadow-sm transition-[transform,background-color,box-shadow] duration-200 ease-out hover:-translate-y-0.5 hover:bg-primary/92 hover:shadow-md active:translate-y-0 sm:w-auto"
                >
                  <span>ফ্রি অ্যাকাউন্ট তৈরি করুন</span>
                  <ArrowRight
                    className="size-4 transition-transform duration-200 ease-out group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                </Link>
                <Link
                  href="/exams"
                  className="inline-flex h-12.5 w-full items-center justify-center gap-2 rounded-full bg-secondary px-7 text-[15px] font-medium text-foreground transition-colors duration-200 ease-out hover:bg-secondary/80 sm:w-auto"
                >
                  <span>সব পরীক্ষা দেখুন</span>
                </Link>
              </div>

              <ul className="mt-6 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs font-medium text-muted-foreground sm:text-[13px]">
                {RISK_REVERSAL_POINTS.map((point) => (
                  <li key={point} className="inline-flex items-center gap-1.5">
                    <Check
                      className="size-3.5 shrink-0 text-primary"
                      strokeWidth={2.4}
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
