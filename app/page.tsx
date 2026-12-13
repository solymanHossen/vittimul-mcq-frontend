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
  Plus,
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
          className={SECTION}
        >
          <div className={CONTAINER}>
            <LandingSubjectDirectory />
          </div>
        </section>

        <section id="features" aria-labelledby="bank-title" className={SECTION}>
          <div className={CONTAINER}>
            <div className="overflow-hidden rounded-3xl bg-card">
              <div className="grid lg:grid-cols-[0.85fr_1.15fr]">
                <div className="flex flex-col items-start justify-between gap-8 bg-accent/25 p-6 sm:p-9 lg:p-12">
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
            <div className="grid items-start gap-9 xl:grid-cols-[0.75fr_1.25fr] xl:gap-16">
              <div className="xl:pt-6">
                <Badge variant="outline" className="mb-5">
                  <CirclePlay className="size-4" aria-hidden="true" />
                  সরাসরি চেষ্টা করুন
                </Badge>
                <SectionHeading
                  id="demo-title"
                  eyebrow="পড়া থেকে প্রয়োগে"
                  title="উত্তর দিন। কারণটাও জানুন।"
                  description="একটি উত্তর বেছে নিয়ে যাচাই করুন। ঠিক হলে কেন ঠিক, ভুল হলে কোথায় ভুল—ব্যাখ্যা থেকেই শিখুন।"
                />
                <p className="mt-6 flex items-center gap-2 text-sm text-muted-foreground">
                  <Check
                    className="size-4 shrink-0 text-primary"
                    aria-hidden="true"
                  />
                  নমুনা অনুশীলনে অ্যাকাউন্ট লাগবে না
                </p>
                <p className="mt-6 max-w-sm border-l-2 border-primary/40 pl-4 text-sm leading-loose text-muted-foreground">
                  এটি তিন প্রশ্নের একটি নমুনা সেশন। আপনার উত্তর ও নমুনা স্কোর এই
                  সেশনেই থাকবে।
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
                title="প্রস্তুতি এবার পরীক্ষার হলে।"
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
            <div className="grid gap-10 lg:grid-cols-2 lg:gap-16">
              <div>
                <SectionHeading
                  id="continuation-title"
                  eyebrow="পরীক্ষার পরের কাজ"
                  title="ফল দেখেই থামবেন না।"
                  description="কোন বিষয়টি আবার পড়া দরকার, কোথায় চর্চা বাড়াবেন—নিজের ফল থেকেই পরের পড়া ঠিক করুন।"
                />
                <div className="mt-7">
                  {[
                    {
                      icon: ChartNoAxesCombined,
                      title: "নিজের দুর্বল জায়গা চিনুন",
                      text: "বিষয়ভিত্তিক ফল ও উত্তরের বিশ্লেষণ দেখুন।",
                      action: "বিশ্লেষণ দেখুন",
                      href: "/analytics",
                    },
                    {
                      icon: RotateCcw,
                      title: "ভুলের প্রশ্নে ফিরে আসুন",
                      text: "রিভিশনের প্রশ্নগুলো আবার অনুশীলন করুন।",
                      action: "রিভিশন শুরু করুন",
                      href: "/practice",
                    },
                  ].map(({ icon: Icon, title, text, action, href }) => (
                    <Link
                      key={href}
                      href={href}
                      className="group flex items-start gap-4 border-b border-border py-5"
                    >
                      <Icon
                        className="mt-1 size-5 shrink-0 text-primary"
                        aria-hidden="true"
                      />
                      <div className="min-w-0 flex-1">
                        <h3 className="text-lg font-medium">{title}</h3>
                        <p className="mt-1 text-sm leading-loose text-muted-foreground">
                          {text}
                        </p>
                        <span className="mt-3 inline-flex items-center gap-2 text-sm text-primary">
                          {action}
                          <ArrowRight className="size-4" aria-hidden="true" />
                        </span>
                      </div>
                    </Link>
                  ))}
                </div>
              </div>
              <Card className="relative gap-6 self-start border-border/50 py-8 sm:py-10">
                <CardHeader className="gap-4 sm:px-9">
                  <BookOpen
                    className="size-9 text-primary"
                    aria-hidden="true"
                  />
                  <p className="text-sm font-medium text-primary">
                    বোঝাপড়ায় ফিরে যান
                  </p>
                  <CardTitle
                    role="heading"
                    aria-level={3}
                    className="text-2xl leading-snug sm:text-3xl"
                  >
                    যেটুকু অস্পষ্ট,
                    <br />
                    সেটুকু আবার শিখুন।
                  </CardTitle>
                  <CardDescription className="text-base leading-loose">
                    অধ্যায়, নোট ও ভিডিওতে প্রয়োজনের বিষয়টি পড়ে নিন। শুধু উত্তর মনে
                    রাখার বদলে ধারণাটি পরিষ্কার করুন।
                  </CardDescription>
                </CardHeader>
                <CardContent className="flex flex-col items-start gap-6 sm:px-9">
                  <Button asChild>
                    <Link href="/study-materials">
                      শিক্ষাসামগ্রী দেখুন
                      <ArrowRight data-icon="inline-end" />
                    </Link>
                  </Button>
                  <Separator />
                  <div>
                    <p className="mb-2 text-sm text-muted-foreground">
                      ক্লাস দেখে শিখতে পছন্দ করেন?
                    </p>
                    <a
                      href={SITE_CHANNEL.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 rounded-md py-1 text-sm font-medium text-primary hover:underline"
                    >
                      <CirclePlay className="size-4" aria-hidden="true" />
                      ভিত্তিমূলের YouTube ক্লাস
                      <ArrowUpRight className="size-4" aria-hidden="true" />
                    </a>
                  </div>
                </CardContent>
              </Card>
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
              <div>
                {FAQ.map(({ q, a }) => (
                  <details
                    key={q}
                    className="group border-b border-border py-5 first:pt-0"
                  >
                    <summary className="flex cursor-pointer list-none items-start justify-between gap-5 rounded-md py-1 text-lg leading-relaxed font-medium [&::-webkit-details-marker]:hidden">
                      {q}
                      <Plus
                        className="mt-1 size-5 shrink-0 text-muted-foreground transition-transform group-open:rotate-45 motion-reduce:transition-none"
                        aria-hidden="true"
                      />
                    </summary>
                    <p className="mt-4 max-w-2xl pr-5 text-base leading-loose text-muted-foreground">
                      {a}
                    </p>
                  </details>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section aria-labelledby="join-title" className="pt-5 pb-12 sm:pb-16">
          <div className={CONTAINER}>
            <div className="flex flex-col justify-between gap-6 rounded-3xl bg-primary p-6 text-primary-foreground sm:p-9 lg:flex-row lg:items-center">
              <div>
                <h2
                  id="join-title"
                  className="text-2xl leading-relaxed font-medium sm:text-3xl"
                >
                  আপনার শেখার জায়গাটি তৈরি করুন।
                </h2>
                <p className="mt-2 text-sm leading-loose">
                  পড়াশোনা, পরীক্ষা ও অগ্রগতি রাখুন নিজের অ্যাকাউন্টে।
                </p>
              </div>
              <div className="flex shrink-0 flex-col items-start gap-3 sm:flex-row sm:items-center">
                <Button
                  asChild
                  variant="secondary"
                  size="lg"
                  className="h-auto min-h-12 max-w-full py-3 whitespace-normal"
                >
                  <Link href="/register">
                    অ্যাকাউন্ট তৈরি করুন
                    <ArrowRight data-icon="inline-end" />
                  </Link>
                </Button>
                <Link
                  href="/login"
                  className="rounded-md px-3 py-3 text-sm underline-offset-4 hover:underline"
                >
                  লগইন করুন
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>
      <LandingFooter />
    </div>
  )
}
