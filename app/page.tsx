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
  Compass,
  GraduationCap,
  LibraryBig,
  Plus,
  RotateCcw,
  Target,
  Timer,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
  CardFooter,
} from "@/components/ui/card"
import { Separator } from "@/components/ui/separator"
import { Navbar } from "@/components/navbar"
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

const GOALS = [
  {
    title: "চাকরির প্রস্তুতি",
    subtitle: "পরিকল্পিত চর্চায় এগিয়ে থাকুন",
    description:
      "BCS, ব্যাংক কিংবা শিক্ষক নিয়োগ—প্রশ্ন অনুশীলন ও পরীক্ষা দিয়ে নিজের প্রস্তুতি যাচাই করুন।",
    tags: ["BCS", "ব্যাংক", "শিক্ষক নিয়োগ"],
    icon: BriefcaseBusiness,
    href: "/exams",
    action: "পরীক্ষাগুলো দেখুন",
  },
  {
    title: "ভর্তি প্রস্তুতি",
    subtitle: "স্বপ্নের পরবর্তী ধাপের জন্য",
    description:
      "বিশ্ববিদ্যালয়, মেডিকেল ও ডেন্টালের প্রশ্নব্যাংক ঘুরে দেখুন। খুঁজে নিন আপনার প্রয়োজনের প্রশ্ন।",
    tags: ["বিশ্ববিদ্যালয়", "মেডিকেল", "ডেন্টাল"],
    icon: GraduationCap,
    href: "/question-bank",
    action: "প্রশ্নব্যাংক দেখুন",
  },
  {
    title: "বিষয়ভিত্তিক শেখা",
    subtitle: "পরীক্ষার বাইরেও শেখার আনন্দ",
    description:
      "সাহিত্য, ভাষা, গণিত কিংবা বিজ্ঞান—অধ্যায় ও শিক্ষাসামগ্রী দিয়ে বুঝে পড়ুন, মজবুত করুন নিজের ভিত্তি।",
    tags: ["ভাষা ও সাহিত্য", "বিজ্ঞান", "গণিত ও ICT"],
    icon: BookOpen,
    href: "/study-materials",
    action: "পড়াশোনা শুরু করুন",
  },
]

const STEPS = [
  {
    number: "০১",
    title: "নিজের লক্ষ্য ঠিক করুন",
    text: "একটি বিষয়, প্রশ্নব্যাংক বা পরীক্ষা বেছে নিন। ছোট একটি অধ্যায় দিয়েও শুরু হতে পারে।",
    icon: Compass,
  },
  {
    number: "০২",
    title: "বুঝে পড়ুন, চর্চা করুন",
    text: "শেখা বিষয় অনুশীলন করুন। উত্তরের ব্যাখ্যা পড়ুন, ভুলের কারণ বুঝে আবার চেষ্টা করুন।",
    icon: BookOpenCheck,
  },
  {
    number: "০৩",
    title: "দেখুন, কতটা এগোলেন",
    text: "পরীক্ষার ফল ও অগ্রগতি দেখে পরের পড়া ঠিক করুন। প্রয়োজনের বিষয়গুলো রিভিশনে রাখুন।",
    icon: ChartNoAxesCombined,
  },
]

const FAQ = [
  {
    q: "ভিত্তিমূল কাদের জন্য?",
    a: "চাকরিপ্রার্থী, ভর্তি পরীক্ষার্থী এবং বিষয়ভিত্তিক শিখতে আগ্রহী যে কেউ ভিত্তিমূল ব্যবহার করতে পারেন। আপনার লক্ষ্য অনুযায়ী প্রশ্নব্যাংক, শিক্ষাসামগ্রী, অনুশীলন বা পরীক্ষা দিয়ে শুরু করুন।",
  },
  {
    q: "শুরু করতে কি YouTube থেকে আসতে হবে?",
    a: "না। সরাসরি অ্যাকাউন্ট তৈরি করেই প্ল্যাটফর্মের শেখা ও প্রস্তুতির সুবিধাগুলো ব্যবহার করতে পারবেন। ভিত্তিমূলের YouTube ক্লাস আপনার শেখার একটি অতিরিক্ত মাধ্যম।",
  },
  {
    q: "কোন বিষয় দিয়ে শুরু করব?",
    a: "নতুন কিছু শিখতে শিক্ষাসামগ্রী দেখুন। নির্দিষ্ট পরীক্ষার জন্য প্রশ্নব্যাংক খুঁজুন। আর নিজের অবস্থান বুঝতে অল্প কয়েকটি প্রশ্নের অনুশীলন দিয়ে শুরু করতে পারেন।",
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
        <p className="mt-5 max-w-2xl text-lg leading-loose text-muted-foreground">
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
          aria-labelledby="goals-title"
          className={SECTION}
        >
          <div className={CONTAINER}>
            <div className="mb-9 flex flex-col justify-between gap-6 lg:mb-12 lg:flex-row lg:items-end">
              <SectionHeading
                id="goals-title"
                eyebrow="আপনার পথ, আপনার পছন্দ"
                title="যেখানেই লক্ষ্য, শুরু এখানেই।"
              />
              <p className="max-w-sm text-base leading-loose text-muted-foreground">
                সবাই একই জায়গা থেকে শুরু করেন না। আপনার প্রয়োজনের পথটি বেছে নিন,
                এগিয়ে যান নিজের মতো।
              </p>
            </div>
            <div className="grid gap-5 lg:grid-cols-3">
              {GOALS.map(({ icon: Icon, ...goal }) => (
                <Card
                  key={goal.title}
                  className="h-full gap-6 py-8 transition-shadow hover:shadow-sm"
                >
                  <CardHeader className="gap-5">
                    <span className="flex size-14 items-center justify-center rounded-2xl bg-accent text-accent-foreground">
                      <Icon className="size-7" aria-hidden="true" />
                    </span>
                    <div>
                      <p className="mb-2 text-sm text-muted-foreground">
                        {goal.subtitle}
                      </p>
                      <CardTitle
                        role="heading"
                        aria-level={3}
                        className="text-2xl font-semibold"
                      >
                        {goal.title}
                      </CardTitle>
                    </div>
                  </CardHeader>
                  <CardContent className="flex flex-1 flex-col gap-6">
                    <p className="text-base leading-loose text-muted-foreground">
                      {goal.description}
                    </p>
                    <ul
                      className="mt-auto flex flex-wrap gap-2"
                      aria-label={`${goal.title} এর ক্ষেত্র`}
                    >
                      {goal.tags.map((tag) => (
                        <li key={tag}>
                          <Badge variant="secondary">{tag}</Badge>
                        </li>
                      ))}
                    </ul>
                  </CardContent>
                  <CardFooter className="p-5">
                    <Button
                      asChild
                      variant="ghost"
                      className="w-full justify-between"
                    >
                      <Link href={goal.href}>
                        {goal.action}
                        <ArrowRight data-icon="inline-end" />
                      </Link>
                    </Button>
                  </CardFooter>
                </Card>
              ))}
            </div>
          </div>
        </section>

        <section
          id="features"
          aria-labelledby="tools-title"
          className={SECTION}
        >
          <div className={CONTAINER}>
            <SectionHeading
              id="tools-title"
              eyebrow="শেখার সব ধাপ, একসঙ্গে"
              title="শুধু পড়া নয়। পুরো প্রস্তুতি।"
              description="শেখা, অনুশীলন, যাচাই আর রিভিশন—আলাদা আলাদা নয়, আপনার প্রতিদিনের পড়াশোনার অংশ হয়ে থাকুক।"
            />
            <div className="mt-10 grid gap-5 lg:mt-12 lg:grid-cols-12">
              <Card className="gap-7 py-8 lg:col-span-7 lg:row-span-2 lg:py-10">
                <CardHeader className="gap-4 sm:px-9">
                  <LibraryBig
                    className="size-8 text-primary"
                    aria-hidden="true"
                  />
                  <CardTitle
                    role="heading"
                    aria-level={3}
                    className="text-2xl sm:text-3xl"
                  >
                    প্রশ্নের ভিড়ে, ঠিক প্রশ্নটি।
                  </CardTitle>
                  <CardDescription className="max-w-lg text-base leading-loose">
                    পরীক্ষা ও বিভাগ অনুযায়ী সাজানো প্রশ্নব্যাংক। প্রয়োজনের বিষয় খুঁজুন,
                    ব্যাখ্যা পড়ুন, তারপর নিজের বোঝাপড়া যাচাই করুন।
                  </CardDescription>
                </CardHeader>
                <CardContent className="flex-1 sm:px-9">
                  <nav
                    aria-label="প্রশ্নব্যাংকে খুঁজুন"
                    className="overflow-hidden rounded-2xl border border-border"
                  >
                    {[
                      {
                        name: "BCS ও সরকারি চাকরি",
                        detail: "সাধারণ জ্ঞান থেকে বিষয়ভিত্তিক প্রশ্ন",
                        query: "BCS",
                        icon: BriefcaseBusiness,
                      },
                      {
                        name: "বিশ্ববিদ্যালয় ভর্তি",
                        detail: "ইউনিট ও পরীক্ষার প্রশ্নব্যাংক",
                        query: "University",
                        icon: GraduationCap,
                      },
                      {
                        name: "মেডিকেল ও ডেন্টাল",
                        detail: "বিজ্ঞানভিত্তিক প্রস্তুতির প্রশ্ন",
                        query: "Medical",
                        icon: BookOpenCheck,
                      },
                    ].map(({ name, detail, query, icon: Icon }, index) => (
                      <div key={query}>
                        {index > 0 && <Separator />}
                        <Link
                          href={`/question-bank?q=${encodeURIComponent(query)}`}
                          className="group flex items-center gap-4 p-4 transition-colors hover:bg-accent/40 sm:p-5"
                        >
                          <Icon
                            className="size-5 shrink-0 text-primary"
                            aria-hidden="true"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="font-medium">{name}</p>
                            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                              {detail}
                            </p>
                          </div>
                          <ArrowUpRight
                            className="size-4 shrink-0 text-muted-foreground"
                            aria-hidden="true"
                          />
                        </Link>
                      </div>
                    ))}
                  </nav>
                </CardContent>
                <CardFooter>
                  <Button asChild variant="link" className="px-0">
                    <Link href="/question-bank">
                      পুরো প্রশ্নব্যাংক ঘুরে দেখুন
                      <ArrowRight data-icon="inline-end" />
                    </Link>
                  </Button>
                </CardFooter>
              </Card>

              <Card className="gap-4 py-8 lg:col-span-5">
                <CardHeader className="gap-3">
                  <BookOpen
                    className="size-7 text-primary"
                    aria-hidden="true"
                  />
                  <CardTitle role="heading" aria-level={3} className="text-2xl">
                    মুখস্থের আগে, বুঝে শেখা।
                  </CardTitle>
                  <CardDescription className="text-base leading-loose">
                    অধ্যায়, নোট ও ভিডিও দিয়ে বিষয়টি বুঝুন। তারপর অনুশীলনে মিলিয়ে নিন
                    কতটা আয়ত্ত হলো।
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <Button asChild variant="link" className="h-auto px-0">
                    <Link href="/study-materials">
                      শিক্ষাসামগ্রী দেখুন
                      <ArrowRight data-icon="inline-end" />
                    </Link>
                  </Button>
                </CardContent>
              </Card>
              <Card className="gap-4 py-8 lg:col-span-5">
                <CardHeader className="gap-3">
                  <ChartNoAxesCombined
                    className="size-7 text-primary"
                    aria-hidden="true"
                  />
                  <CardTitle role="heading" aria-level={3} className="text-2xl">
                    নিজের অগ্রগতি নিজেই বুঝুন।
                  </CardTitle>
                  <CardDescription className="text-base leading-loose">
                    কোথায় ভালো করছেন, কোথায় আরও চর্চা দরকার—ফলাফল ও বিষয়ভিত্তিক
                    বিশ্লেষণে ঠিক করুন পরের পদক্ষেপ।
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <Button asChild variant="link" className="h-auto px-0">
                    <Link href="/analytics">
                      অগ্রগতি দেখুন
                      <ArrowRight data-icon="inline-end" />
                    </Link>
                  </Button>
                </CardContent>
              </Card>
            </div>
            <div className="mt-5 grid gap-4 rounded-3xl border border-border/70 p-6 sm:p-8 md:grid-cols-3 md:gap-6">
              {[
                {
                  icon: Timer,
                  title: "পরীক্ষার মতো অনুশীলন",
                  text: "সময় ও নম্বরের নিয়ম মেনে নিজের প্রস্তুতি যাচাই।",
                  href: "/exams",
                },
                {
                  icon: RotateCcw,
                  title: "ভুল থেকেই নতুন শেখা",
                  text: "প্রয়োজনের প্রশ্নগুলো আবার পড়ুন, রিভিশনে ফিরুন।",
                  href: "/practice",
                },
                {
                  icon: Target,
                  title: "ছোট সেশনে নিয়মিত চর্চা",
                  text: "একটি বিষয় বেছে নিয়ে শুরু করুন দ্রুত অনুশীলন।",
                  href: "/quick-practice",
                },
              ].map(({ icon: Icon, title, text, href }) => (
                <Link
                  key={href}
                  href={href}
                  className="group flex items-start gap-3 rounded-xl p-2 transition-colors hover:bg-accent/40"
                >
                  <Icon
                    className="mt-1 size-5 shrink-0 text-primary"
                    aria-hidden="true"
                  />
                  <div>
                    <h3 className="font-medium">{title}</h3>
                    <p className="mt-2 text-sm leading-loose text-muted-foreground">
                      {text}
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </section>

        <section
          id="live-demo"
          aria-labelledby="demo-title"
          className={SECTION}
        >
          <div className={CONTAINER}>
            <div className="grid items-center gap-10 xl:grid-cols-[0.8fr_1.2fr] xl:gap-16">
              <div>
                <SectionHeading
                  id="demo-title"
                  eyebrow="নিজেই চেষ্টা করে দেখুন"
                  title="একটি প্রশ্ন। শেখার নতুন শুরু।"
                  description="উত্তর বেছে নিন, ব্যাখ্যা পড়ুন। ছোট্ট এই অনুশীলন থেকেই বুঝে নিন ভিত্তিমূলে শেখার অভিজ্ঞতা।"
                />
                <p className="mt-6 flex items-center gap-2 text-sm text-muted-foreground">
                  <Check className="size-4 text-primary" aria-hidden="true" />
                  এই নমুনা অনুশীলনে অ্যাকাউন্ট প্রয়োজন নেই
                </p>
                <Button asChild variant="link" className="mt-5 px-0">
                  <Link href="/quick-practice">
                    আরও অনুশীলন করুন
                    <ArrowRight data-icon="inline-end" />
                  </Link>
                </Button>
              </div>
              <InteractiveMcqDemo />
            </div>
          </div>
        </section>

        <section
          id="how-it-works"
          aria-labelledby="routine-title"
          className={SECTION}
        >
          <div className={CONTAINER}>
            <SectionHeading
              id="routine-title"
              eyebrow="ছোট শুরু, নিয়মিত অগ্রগতি"
              title="আপনার পড়ার ছন্দ তৈরি হোক।"
            />
            <ol className="mt-10 grid gap-8 md:grid-cols-3 lg:gap-12">
              {STEPS.map(({ number, title, text, icon: Icon }) => (
                <li key={number}>
                  <Separator className="mb-6" />
                  <div className="mb-5 flex items-center justify-between">
                    <span className="text-3xl text-primary" aria-hidden="true">
                      {number}
                    </span>
                    <Icon
                      className="size-5 text-muted-foreground"
                      aria-hidden="true"
                    />
                  </div>
                  <h3 className="text-xl font-semibold">{title}</h3>
                  <p className="mt-3 text-base leading-loose text-muted-foreground">
                    {text}
                  </p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section
          id="upcoming-exams"
          aria-labelledby="exams-title"
          className={SECTION}
        >
          <div className={CONTAINER}>
            <div className="mb-10 flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
              <SectionHeading
                id="exams-title"
                eyebrow="প্রস্তুতি এবার পরীক্ষায়"
                title="পরের চ্যালেঞ্জের জন্য তৈরি?"
                description="প্রকাশিত লাইভ পরীক্ষার সময়সূচি দেখুন। নিয়ম জেনে অংশ নিন, ফলাফল থেকে বুঝুন নিজের অবস্থান।"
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

        <section aria-labelledby="channel-title" className={SECTION}>
          <div className={CONTAINER}>
            <Card className="gap-0 p-6 sm:p-9 lg:p-12">
              <div className="grid items-center gap-8 lg:grid-cols-[1.15fr_0.85fr] lg:gap-16">
                <CardHeader className="gap-4 px-0">
                  <p className="flex items-center gap-2 text-sm font-medium text-primary">
                    <CirclePlay className="size-5" aria-hidden="true" />
                    শেখার আরও একটি জানালা
                  </p>
                  <CardTitle
                    id="channel-title"
                    role="heading"
                    aria-level={2}
                    className="text-2xl leading-snug font-semibold sm:text-3xl"
                  >
                    ক্লাসে বুঝুন। এখানে চর্চা করুন।
                  </CardTitle>
                  <CardDescription className="max-w-xl text-base leading-loose">
                    ভিত্তিমূলের YouTube ক্লাসে একটি বিষয় বুঝে নিন। তারপর এখানে এসে
                    সংশ্লিষ্ট প্রশ্ন খুঁজুন, অনুশীলন করুন আর নিজের শেখা যাচাই করুন।
                  </CardDescription>
                </CardHeader>
                <CardContent className="flex flex-col items-start gap-3 rounded-2xl bg-muted/50 p-6">
                  <p className="text-lg font-medium">
                    ভিত্তিমূল · {SITE_CHANNEL.handle}
                  </p>
                  <p className="text-sm leading-loose text-muted-foreground">
                    বাংলা ভাষা ও সাহিত্য, ICT, গণিত এবং ধারণা বুঝে শেখার ক্লাস।
                  </p>
                  <Button asChild variant="outline" className="mt-2">
                    <a
                      href={SITE_CHANNEL.href}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      YouTube ক্লাস দেখুন
                      <ArrowUpRight data-icon="inline-end" />
                    </a>
                  </Button>
                </CardContent>
              </div>
            </Card>
          </div>
        </section>

        <section aria-labelledby="faq-title" className={SECTION}>
          <div className={CONTAINER}>
            <div className="grid gap-9 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16">
              <div>
                <SectionHeading
                  id="faq-title"
                  eyebrow="জেনে নিন"
                  title="শুরু করার আগে, কিছু উত্তর।"
                />
                <p className="mt-5 max-w-sm text-base leading-loose text-muted-foreground">
                  নিজের পথ খুঁজে নিতে এই উত্তরগুলো কাজে আসতে পারে।
                </p>
              </div>
              <div>
                <Separator />
                {FAQ.map(({ q, a }) => (
                  <div key={q}>
                    <details className="group py-6">
                      <summary className="flex cursor-pointer list-none items-start justify-between gap-5 rounded-md text-lg leading-relaxed font-medium [&::-webkit-details-marker]:hidden">
                        {q}
                        <Plus
                          className="mt-1 size-5 shrink-0 text-muted-foreground transition-transform group-open:rotate-45"
                          aria-hidden="true"
                        />
                      </summary>
                      <p className="mt-4 pr-5 text-base leading-loose text-muted-foreground">
                        {a}
                      </p>
                    </details>
                    <Separator />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section aria-labelledby="join-title" className="py-8 sm:py-12">
          <div className={CONTAINER}>
            <div className="relative isolate overflow-hidden rounded-3xl bg-card px-6 py-12 text-center sm:px-10 sm:py-16 lg:py-20">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 -z-10 bg-radial-[at_50%_100%] from-accent/80 via-accent/20 to-transparent"
              />
              <p className="mb-4 text-sm font-medium text-primary">
                লক্ষ্যটা আপনার। পথচলায় ভিত্তিমূল।
              </p>
              <h2
                id="join-title"
                className="text-3xl leading-snug font-semibold tracking-normal text-balance sm:text-4xl lg:text-5xl"
              >
                আজকের একটু শেখা,
                <br />
                আগামীর বড় পরিবর্তন।
              </h2>
              <p className="mx-auto mt-5 max-w-xl text-lg leading-loose text-muted-foreground">
                প্রস্তুতি যেখানে থাকুক, শুরু করা যায় সেখান থেকেই। নিজের শেখার জায়গাটি
                তৈরি করুন।
              </p>
              <div className="mt-8 flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center">
                <Button asChild size="lg" className="h-14">
                  <Link href="/register">
                    আপনার অ্যাকাউন্ট তৈরি করুন
                    <ArrowRight data-icon="inline-end" />
                  </Link>
                </Button>
                <Button asChild variant="ghost" size="lg" className="h-14">
                  <Link href="/login">অ্যাকাউন্ট আছে? লগইন করুন</Link>
                </Button>
              </div>
            </div>
          </div>
        </section>
      </main>
      <LandingFooter />
    </div>
  )
}
