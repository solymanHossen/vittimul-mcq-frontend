import type { Metadata } from "next"
import Link from "next/link"
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  BookOpenCheck,
  BriefcaseBusiness,
  ChartNoAxesCombined,
  Check,
  CirclePlay,
  GraduationCap,
  LibraryBig,
  RotateCcw,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card"
import { Separator } from "@/components/ui/separator"
import { Navbar } from "@/components/navbar"
import { LandingSubjectDirectory } from "@/components/landing-subject-directory"
import { LandingHero } from "@/components/landing-hero"
import { LandingFaq } from "@/components/landing-faq"
import { LandingFooter } from "@/components/landing-footer"
import { LandingExams } from "@/components/landing-exams"
import { InteractiveMcqDemo } from "@/components/interactive-mcq-demo"
import { SITE_CHANNEL } from "@/lib/site"

const title = "ভিত্তিমূল — চাকরি, ভর্তি ও বিষয়ভিত্তিক শেখার প্ল্যাটফর্ম"
const description =
  "চাকরির প্রস্তুতি, বিশ্ববিদ্যালয়ে ভর্তি ও বিষয়ভিত্তিক শেখা—এক ঠিকানায় পড়াশোনা, প্রশ্নব্যাংক, MCQ অনুশীলন, পরীক্ষা, রিভিশন এবং নিজের অগ্রগতি দেখুন।"

export const metadata: Metadata = {
  title: { absolute: title },
  description,
  openGraph: { title, description, type: "website", locale: "bn_BD" },
}

const QUESTION_BANKS = [
  {
    name: "BCS ও সরকারি চাকরি",
    detail: "সাধারণ জ্ঞান ও বিষয়ভিত্তিক প্রশ্ন",
    query: "BCS",
    icon: BriefcaseBusiness,
    label: "চাকরি",
  },
  {
    name: "বিশ্ববিদ্যালয় ভর্তি",
    detail: "ইউনিট ও পরীক্ষাভিত্তিক প্রশ্নব্যাংক",
    query: "University",
    icon: GraduationCap,
    label: "ভর্তি",
  },
  {
    name: "মেডিকেল ও ডেন্টাল",
    detail: "বিজ্ঞানভিত্তিক প্রস্তুতির প্রশ্ন",
    query: "Medical",
    icon: BookOpenCheck,
    label: "ভর্তি",
  },
  {
    name: "ব্যাংক ও আর্থিক প্রতিষ্ঠান",
    detail: "ব্যাংক নিয়োগের প্রশ্নব্যাংক",
    query: "Bank",
    icon: LibraryBig,
    label: "চাকরি",
  },
]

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

const CONTAINER = "container mx-auto px-4 sm:px-6 lg:px-8"
const SECTION = "py-12 sm:py-16 lg:py-20"

function SectionHeading({
  eyebrow,
  title,
  description,
  id,
}: {
  eyebrow: string
  title: string
  description?: string
  id: string
}) {
  return (
    <div className="max-w-3xl">
      <p className="mb-4 text-sm font-medium text-primary">{eyebrow}</p>
      <h2
        id={id}
        className="text-3xl leading-snug font-semibold tracking-normal text-balance sm:text-4xl lg:text-5xl"
      >
        {title}
      </h2>
      {description && (
        <p className="mt-5 max-w-2xl text-base leading-loose text-muted-foreground sm:text-lg">
          {description}
        </p>
      )}
    </div>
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

        <section
          id="categories"
          aria-labelledby="subjects-title"
          className="relative isolate overflow-hidden bg-linear-to-b from-[#f2f8ff] via-[#f7fbff] to-[#eef5ff] py-14 sm:py-18 lg:py-20 dark:from-background dark:via-background dark:to-background"
        >
          {/* Soft top-right sweeping sky-blue wave */}
          <svg
            aria-hidden="true"
            viewBox="0 0 680 280"
            fill="none"
            preserveAspectRatio="none"
            className="pointer-events-none absolute top-0 right-0 -z-10 h-56 w-[48%] dark:opacity-15"
          >
            <path
              d="M680 0H180C265 48 390 12 495 92C575 152 620 222 680 280V0Z"
              fill="url(#cat-top-wave)"
            />
            <defs>
              <linearGradient
                id="cat-top-wave"
                x1="220"
                y1="20"
                x2="680"
                y2="240"
                gradientUnits="userSpaceOnUse"
              >
                <stop stopColor="#dcebff" stopOpacity="0.45" />
                <stop offset="1" stopColor="#b9d9ff" stopOpacity="0.9" />
              </linearGradient>
            </defs>
          </svg>
          {/* Soft bottom undulating sky-blue waves */}
          <svg
            aria-hidden="true"
            viewBox="0 0 1440 160"
            fill="none"
            preserveAspectRatio="none"
            className="pointer-events-none absolute right-0 bottom-0 left-0 -z-10 h-24 w-full sm:h-32 dark:opacity-18"
          >
            <path
              d="M0 72C160 118 330 138 560 132C820 124 1090 138 1440 34V160H0V72Z"
              fill="url(#cat-bot-wave-soft)"
            />
            <path
              d="M0 98C190 142 390 148 640 140C920 132 1190 142 1440 82V160H0V98Z"
              fill="url(#cat-bot-wave-mid)"
            />
            <defs>
              <linearGradient
                id="cat-bot-wave-soft"
                x1="0"
                y1="100"
                x2="1440"
                y2="100"
                gradientUnits="userSpaceOnUse"
              >
                <stop stopColor="#c7e1ff" stopOpacity="0.78" />
                <stop offset="0.5" stopColor="#e5f0ff" stopOpacity="0.55" />
                <stop offset="1" stopColor="#a7d2fe" stopOpacity="0.88" />
              </linearGradient>
              <linearGradient
                id="cat-bot-wave-mid"
                x1="0"
                y1="130"
                x2="1440"
                y2="130"
                gradientUnits="userSpaceOnUse"
              >
                <stop stopColor="#b0d4ff" stopOpacity="0.8" />
                <stop offset="0.5" stopColor="#d9e9ff" stopOpacity="0.65" />
                <stop offset="1" stopColor="#8fc3fe" stopOpacity="0.9" />
              </linearGradient>
            </defs>
          </svg>
          <div className={CONTAINER}>
            <LandingSubjectDirectory />
          </div>
        </section>

        <section id="features" aria-labelledby="bank-title" className={SECTION}>
          <div className={CONTAINER}>
            <div className="overflow-hidden rounded-3xl border border-border/50 bg-card shadow-sm">
              <div className="grid lg:grid-cols-[0.85fr_1.15fr]">
                <div className="flex flex-col items-start justify-between gap-8 bg-secondary/60 p-6 sm:p-9 lg:p-12">
                  <div>
                    <LibraryBig
                      className="mb-6 size-8 text-primary"
                      aria-hidden="true"
                    />
                    <SectionHeading
                      id="bank-title"
                      eyebrow="পরীক্ষাভিত্তিক প্রশ্নব্যাংক"
                      title="প্রশ্নের ধরন বুঝুন। প্রস্তুতি গুছিয়ে নিন।"
                      description="বিষয় শেখার পাশাপাশি পরীক্ষার প্রশ্নের সঙ্গে পরিচিত হোন। প্রয়োজনের প্রশ্ন খুঁজুন, ব্যাখ্যা পড়ে সমাধানের যুক্তি বুঝুন।"
                    />
                  </div>
                  <Button
                    asChild
                    variant="outline"
                    className="h-auto min-h-12 max-w-full py-3 whitespace-normal"
                  >
                    <Link href="/question-bank">
                      পুরো প্রশ্নব্যাংক দেখুন
                      <ArrowRight data-icon="inline-end" />
                    </Link>
                  </Button>
                </div>
                <nav
                  aria-label="পরীক্ষার প্রশ্নব্যাংক"
                  className="flex flex-col justify-center p-4 sm:p-6 lg:p-9"
                >
                  {QUESTION_BANKS.map(
                    ({ name, detail, query, icon: Icon, label }, index) => (
                      <div key={query}>
                        {index > 0 && <Separator />}
                        <Link
                          href={`/question-bank?q=${encodeURIComponent(query)}`}
                          className="group flex items-center gap-3 rounded-2xl px-2 py-5 transition-colors hover:bg-muted/60 sm:gap-4 sm:px-4 sm:py-6"
                        >
                          <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-background text-primary">
                            <Icon className="size-5" aria-hidden="true" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <h3 className="text-base font-medium sm:text-lg">
                              {name}
                            </h3>
                            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                              {detail}
                            </p>
                          </div>
                          <Badge
                            variant="secondary"
                            className="hidden sm:inline-flex"
                          >
                            {label}
                          </Badge>
                          <ArrowUpRight
                            className="size-4 shrink-0 text-muted-foreground"
                            aria-hidden="true"
                          />
                        </Link>
                      </div>
                    )
                  )}
                </nav>
              </div>
            </div>
          </div>
        </section>

        <section
          id="live-demo"
          aria-labelledby="demo-title"
          className={SECTION}
        >
          <div className={CONTAINER}>
            <div className="grid items-start gap-8 rounded-3xl bg-accent/20 p-5 sm:p-8 xl:grid-cols-[0.75fr_1.25fr] xl:gap-12 xl:p-10">
              <div className="xl:pt-6">
                <SectionHeading
                  id="demo-title"
                  eyebrow="পড়া থেকে প্রয়োগে"
                  title="ব্যাখ্যাসহ MCQ অনুশীলন।"
                  description="একটি উত্তর বেছে নিয়ে যাচাই করুন। ঠিক হলে কেন ঠিক, ভুল হলে কোথায় ভুল—ব্যাখ্যা থেকেই শিখুন।"
                />
                <p className="mt-6 flex items-center gap-2 text-sm text-muted-foreground">
                  <Check
                    className="size-4 shrink-0 text-primary"
                    aria-hidden="true"
                  />
                  নমুনা অনুশীলনে অ্যাকাউন্ট লাগবে না
                </p>
              </div>
              <InteractiveMcqDemo />
            </div>
          </div>
        </section>

        <section
          id="upcoming-exams"
          aria-labelledby="exams-title"
          className={SECTION}
        >
          <div className={CONTAINER}>
            <Separator className="mb-12 sm:mb-16" />
            <div className="mb-9 flex flex-col justify-between gap-6 lg:mb-11 lg:flex-row lg:items-end">
              <SectionHeading
                id="exams-title"
                eyebrow="প্রকাশিত পরীক্ষার সূচি"
                title="লাইভ পরীক্ষায় অংশ নিন।"
                description="সময়, প্রশ্নসংখ্যা ও পরীক্ষার নিয়ম জেনে অংশ নিন। এখানে প্রকাশিত লাইভ পরীক্ষাগুলো দেখুন।"
              />
              <Button
                asChild
                variant="outline"
                size="lg"
                className="self-start lg:shrink-0"
              >
                <Link href="/exams">
                  সব পরীক্ষা দেখুন
                  <ArrowRight data-icon="inline-end" />
                </Link>
              </Button>
            </div>
            <LandingExams />
          </div>
        </section>

        <section
          id="how-it-works"
          aria-labelledby="continuation-title"
          className={SECTION}
        >
          <div className={CONTAINER}>
            <div className="overflow-hidden rounded-3xl border border-border/60 bg-card">
              <div className="grid lg:grid-cols-2">
                <div className="p-6 sm:p-9 lg:p-10">
                  <p className="mb-4 text-sm font-medium text-primary">
                    পরীক্ষার পরে, পরের প্রস্তুতি
                  </p>
                  <h2
                    id="continuation-title"
                    className="text-3xl leading-snug font-semibold sm:text-4xl"
                  >
                    ফল থেকে শিখুন।
                    <br />
                    প্রস্তুতি এগিয়ে নিন।
                  </h2>
                  <p className="mt-5 max-w-lg text-base leading-loose text-muted-foreground">
                    নিজের ফলাফল বুঝুন, প্রয়োজনের প্রশ্নে ফিরে আসুন। পরের পড়ার সিদ্ধান্ত
                    নিন নিজের অগ্রগতি দেখে।
                  </p>
                  <nav
                    aria-label="পরের প্রস্তুতির পদক্ষেপ"
                    className="mt-7 flex flex-col gap-3"
                  >
                    {[
                      {
                        icon: ChartNoAxesCombined,
                        title: "অগ্রগতির বিশ্লেষণ",
                        text: "কোন বিষয়ে আরও চর্চা দরকার, দেখুন।",
                        href: "/analytics",
                      },
                      {
                        icon: RotateCcw,
                        title: "রিভিশন ও পুনরায় অনুশীলন",
                        text: "আগের প্রশ্নে ফিরে শেখা বিষয় ঝালিয়ে নিন।",
                        href: "/practice",
                      },
                    ].map(({ icon: Icon, title, text, href }) => (
                      <Link
                        key={href}
                        href={href}
                        className="group flex items-center gap-3 rounded-2xl border border-border/60 p-4 transition-colors hover:border-primary/30 hover:bg-accent/20 sm:gap-4 sm:p-5"
                      >
                        <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-accent/60 text-primary">
                          <Icon className="size-5" aria-hidden="true" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <h3 className="text-base font-medium sm:text-lg">
                            {title}
                          </h3>
                          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                            {text}
                          </p>
                        </div>
                        <ArrowUpRight
                          className="size-4 shrink-0 text-primary"
                          aria-hidden="true"
                        />
                      </Link>
                    ))}
                  </nav>
                </div>
                <Card className="gap-6 rounded-none border-0 bg-secondary/35 py-8 sm:py-9 lg:border-l lg:border-border/60 lg:py-10">
                  <CardHeader className="gap-4 px-6 sm:px-9 lg:px-10">
                    <span className="flex size-12 items-center justify-center rounded-2xl bg-card text-primary">
                      <BookOpen className="size-6" aria-hidden="true" />
                    </span>
                    <p className="text-sm font-medium text-primary">
                      ধারণা পরিষ্কার করুন
                    </p>
                    <CardTitle
                      role="heading"
                      aria-level={3}
                      className="text-2xl leading-snug sm:text-3xl"
                    >
                      পড়ুন, বুঝুন,
                      <br />
                      আবার চেষ্টা করুন।
                    </CardTitle>
                    <CardDescription className="max-w-lg text-base leading-loose">
                      অধ্যায়, নোট ও ভিডিওতে প্রয়োজনের বিষয়টি পড়ে নিন। শুধু উত্তর মনে
                      রাখার বদলে সমাধানের কারণটি বুঝুন।
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="flex flex-col items-start gap-6 px-6 sm:px-9 lg:px-10">
                    <Button asChild size="lg">
                      <Link href="/study-materials">
                        শিক্ষাসামগ্রী দেখুন
                        <ArrowRight data-icon="inline-end" />
                      </Link>
                    </Button>
                    <Separator />
                    <a
                      href={SITE_CHANNEL.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-3 rounded-md py-1 text-sm font-medium text-primary hover:underline"
                    >
                      <CirclePlay
                        className="size-5 shrink-0"
                        aria-hidden="true"
                      />
                      ভিত্তিমূলের YouTube ক্লাস
                      <ArrowUpRight
                        className="size-4 shrink-0"
                        aria-hidden="true"
                      />
                    </a>
                  </CardContent>
                </Card>
              </div>
            </div>
          </div>
        </section>

        <section aria-labelledby="faq-title" className={SECTION}>
          <div className={CONTAINER}>
            <Separator className="mb-12" />
            <div className="grid gap-9 lg:grid-cols-[0.7fr_1.3fr] lg:gap-16">
              <SectionHeading
                id="faq-title"
                eyebrow="সাধারণ জিজ্ঞাসা"
                title="শুরুটা সহজ হোক।"
              />
              <LandingFaq items={FAQ} />
            </div>
          </div>
        </section>
      </main>
      <LandingFooter />
    </div>
  )
}
