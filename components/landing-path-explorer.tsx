"use client"

import Link from "next/link"
import {
  ArrowRight,
  BookOpen,
  BriefcaseBusiness,
  GraduationCap,
  Check,
  Search,
} from "lucide-react"
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs"
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"

const paths = [
  {
    value: "career",
    label: "চাকরির প্রস্তুতি",
    icon: BriefcaseBusiness,
    title: "প্রস্তুতি হোক পরিকল্পিত।",
    description:
      "BCS, ব্যাংক বা শিক্ষক নিয়োগ—নিজের প্রয়োজনের প্রশ্ন খুঁজুন, নিয়মিত চর্চা করুন আর পরীক্ষায় প্রস্তুতি যাচাই করুন।",
    tags: ["BCS", "ব্যাংক", "শিক্ষক নিয়োগ"],
    href: "/exams",
    action: "পরীক্ষাগুলো দেখুন",
    steps: [
      "প্রশ্নব্যাংক থেকে বিষয় বাছুন",
      "সময় ধরে অনুশীলন করুন",
      "ফলাফল দেখে রিভিশনে ফিরুন",
    ],
  },
  {
    value: "admission",
    label: "ভর্তি প্রস্তুতি",
    icon: GraduationCap,
    title: "স্বপ্নের পথে, শক্ত ভিত্তি।",
    description:
      "বিশ্ববিদ্যালয়, মেডিকেল ও ডেন্টালের প্রশ্নব্যাংক ঘুরে দেখুন। ব্যাখ্যা পড়ে ধারণা পরিষ্কার করুন, তারপর নিজেকে যাচাই করুন।",
    tags: ["বিশ্ববিদ্যালয়", "মেডিকেল", "ডেন্টাল"],
    href: "/question-bank",
    action: "ভর্তির প্রশ্নব্যাংক দেখুন",
    steps: [
      "প্রয়োজনের প্রশ্নব্যাংক খুঁজুন",
      "ব্যাখ্যাসহ প্রশ্ন সমাধান করুন",
      "ভুলের বিষয়গুলো আবার পড়ুন",
    ],
  },
  {
    value: "learning",
    label: "বিষয়ভিত্তিক শেখা",
    icon: BookOpen,
    title: "কৌতূহল থেকেই নতুন শুরু।",
    description:
      "ভাষা, সাহিত্য, গণিত বা বিজ্ঞান—অধ্যায়, নোট ও ভিডিও দিয়ে নিজের পছন্দের বিষয় বুঝে শিখুন। ছোট অনুশীলনে মিলিয়ে নিন নিজের বোঝাপড়া।",
    tags: ["ভাষা ও সাহিত্য", "বিজ্ঞান", "গণিত ও ICT"],
    href: "/study-materials",
    action: "শিক্ষাসামগ্রী দেখুন",
    steps: [
      "পছন্দের বিষয় দিয়ে শুরু করুন",
      "অধ্যায় ও নোট পড়ে বুঝুন",
      "প্রশ্ন অনুশীলনে শেখা মিলিয়ে নিন",
    ],
  },
]

export function LandingPathExplorer() {
  return (
    <Tabs defaultValue="career" className="gap-6">
      <TabsList
        aria-label="আপনার প্রস্তুতির পথ"
        className="grid w-full grid-cols-3 rounded-2xl sm:max-w-2xl"
      >
        {paths.map(({ value, label, icon: Icon }) => (
          <TabsTrigger
            key={value}
            value={value}
            className="min-h-14 min-w-0 flex-col gap-1 rounded-xl px-1 text-xs sm:flex-row sm:gap-2 sm:text-sm"
          >
            <Icon aria-hidden="true" />
            {label}
          </TabsTrigger>
        ))}
      </TabsList>
      {paths.map(
        ({
          value,
          icon: Icon,
          title,
          description,
          tags,
          href,
          action,
          steps,
        }) => (
          <TabsContent value={value} key={value} className="m-0">
            <Card className="relative isolate gap-0 p-6 sm:p-9 lg:p-12">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 -z-10 bg-radial-[at_100%_0%] from-accent/60 via-transparent to-transparent"
              />
              <div className="grid gap-9 lg:grid-cols-[1.1fr_0.9fr] lg:gap-16">
                <CardHeader className="gap-5 px-0">
                  <span className="flex size-14 items-center justify-center rounded-2xl bg-accent text-accent-foreground">
                    <Icon className="size-7" aria-hidden="true" />
                  </span>
                  <CardTitle
                    role="heading"
                    aria-level={3}
                    className="text-2xl leading-snug sm:text-3xl"
                  >
                    {title}
                  </CardTitle>
                  <CardDescription className="max-w-xl text-base leading-loose">
                    {description}
                  </CardDescription>
                  <div className="flex flex-wrap gap-2">
                    {tags.map((tag) => (
                      <Badge key={tag} variant="secondary">
                        {tag}
                      </Badge>
                    ))}
                  </div>
                  <Button
                    asChild
                    size="lg"
                    className="mt-2 h-auto min-h-12 w-fit max-w-full py-3 whitespace-normal"
                  >
                    <Link href={href}>
                      {action}
                      <ArrowRight data-icon="inline-end" />
                    </Link>
                  </Button>
                </CardHeader>
                <CardContent className="flex flex-col justify-center gap-5 rounded-2xl border border-border/70 bg-background/60 p-5 sm:p-7">
                  <p className="text-sm font-medium text-primary">
                    শুরুটা হতে পারে এভাবেই
                  </p>
                  <ol className="flex flex-col gap-5">
                    {steps.map((step, index) => (
                      <li key={step} className="flex items-center gap-3">
                        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-card text-sm text-primary">
                          {["০১", "০২", "০৩"][index]}
                        </span>
                        <span className="text-base leading-relaxed">
                          {step}
                        </span>
                        <Check
                          className="ml-auto size-4 shrink-0 text-primary"
                          aria-hidden="true"
                        />
                      </li>
                    ))}
                  </ol>
                  <p className="border-t border-border pt-4 text-sm leading-loose text-muted-foreground">
                    নিজের গতিতে এগোন। প্রয়োজন হলে আগের বিষয়েও ফিরে আসুন।
                  </p>
                </CardContent>
              </div>
            </Card>
          </TabsContent>
        )
      )}
    </Tabs>
  )
}

export function LandingSubjectSearch() {
  return (
    <div className="mt-6 rounded-3xl border border-border/70 p-5 sm:p-8">
      <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
        <div>
          <h3 className="text-xl font-medium">আজ কী শিখতে চান?</h3>
          <p className="mt-2 text-sm leading-loose text-muted-foreground">
            একটি বিষয় লিখে খুঁজুন, অথবা নিচ থেকে বেছে নিন।
          </p>
        </div>
        <form
          action="/quick-practice"
          className="flex w-full gap-2 lg:max-w-md"
        >
          <label htmlFor="landing-subject" className="sr-only">
            অনুশীলনের বিষয় খুঁজুন
          </label>
          <Input
            id="landing-subject"
            name="q"
            placeholder="যেমন: বাংলা, English, আইসিটি"
            required
            className="min-w-0 flex-1"
          />
          <Button type="submit" size="icon" aria-label="বিষয় খুঁজুন">
            <Search />
          </Button>
        </form>
      </div>
      <nav
        aria-label="জনপ্রিয় অনুশীলনের বিষয়"
        className="mt-5 flex flex-wrap gap-2"
      >
        {[
          ["বাংলা", "বাংলা"],
          ["English", "English"],
          ["গণিত", "গাণিতিক"],
          ["ICT", "আইসিটি"],
          ["পদার্থবিজ্ঞান", "পদার্থবিজ্ঞান"],
          ["রসায়ন", "রসায়ন"],
          ["জীববিজ্ঞান", "জীববিজ্ঞান"],
        ].map(([label, query]) => (
          <Button key={query} asChild variant="outline" size="sm">
            <Link href={`/quick-practice?q=${encodeURIComponent(query!)}`}>
              {label}
            </Link>
          </Button>
        ))}
      </nav>
    </div>
  )
}
