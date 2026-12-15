"use client"

import Link from "next/link"
import {
  ArrowRight,
  BookOpen,
  BriefcaseBusiness,
  CirclePlay,
  GraduationCap,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"

const GOALS = [
  {
    value: "career",
    label: "চাকরি",
    icon: BriefcaseBusiness,
    description:
      "BCS, ব্যাংক বা শিক্ষক নিয়োগ—পরীক্ষা দিয়ে নিজের প্রস্তুতি যাচাই করুন।",
    href: "/exams",
    action: "পরীক্ষাগুলো দেখুন",
  },
  {
    value: "admission",
    label: "ভর্তি",
    icon: GraduationCap,
    description:
      "বিশ্ববিদ্যালয়, মেডিকেল ও ডেন্টালের প্রশ্ন খুঁজুন। ব্যাখ্যাসহ অনুশীলনে এগিয়ে যান।",
    href: "/question-bank",
    action: "প্রশ্নব্যাংক দেখুন",
  },
  {
    value: "learning",
    label: "নতুন শেখা",
    icon: BookOpen,
    description:
      "ভাষা, সাহিত্য, গণিত বা বিজ্ঞান—অধ্যায় ও শিক্ষাসামগ্রী দিয়ে নতুন কিছু শিখুন।",
    href: "/study-materials",
    action: "বিষয়গুলো ঘুরে দেখুন",
  },
]

export function HeroGoalExplorer() {
  return (
    <div className="mt-7 max-w-lg rounded-3xl bg-linear-to-br from-card via-card to-primary/[0.06] p-5 shadow-sm sm:p-6">
      <p
        id="hero-goal-label"
        className="mb-3 text-xs font-medium text-muted-foreground sm:text-sm"
      >
        আজ কোন পথে এগোতে চান?
      </p>

      <Tabs defaultValue="career" className="gap-3.5">
        <TabsList
          aria-labelledby="hero-goal-label"
          className="grid w-full grid-cols-3 rounded-full bg-secondary/75 p-1"
        >
          {GOALS.map(({ value, label, icon: Icon }) => (
            <TabsTrigger
              key={value}
              value={value}
              className="min-h-10 min-w-0 gap-1.5 rounded-full px-2 text-xs font-medium sm:text-sm"
            >
              <Icon
                className="hidden size-3.5 shrink-0 min-[420px]:block"
                aria-hidden="true"
              />
              <span className="truncate">{label}</span>
            </TabsTrigger>
          ))}
        </TabsList>

        {GOALS.map(({ value, description, href, action }) => (
          <TabsContent key={value} value={value} className="m-0 pt-0.5">
            <p className="min-h-12 text-sm leading-relaxed text-muted-foreground">
              {description}
            </p>
            <div className="mt-4 flex flex-col gap-2.5 min-[440px]:flex-row min-[440px]:items-center">
              <Button
                asChild
                size="lg"
                className="h-11 rounded-full border-0 bg-linear-to-br from-primary to-primary/85 px-6 text-sm font-medium text-primary-foreground shadow-xs transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:-translate-y-0.5 hover:shadow-md active:scale-[0.98]"
              >
                <Link href={href}>
                  {action}
                  <ArrowRight className="size-4" data-icon="inline-end" />
                </Link>
              </Button>
              <Button
                asChild
                variant="ghost"
                size="lg"
                className="h-11 rounded-full bg-secondary/75 px-5 text-sm font-medium text-foreground transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:-translate-y-0.5 hover:bg-primary/[0.1] hover:text-primary active:scale-[0.98]"
              >
                <Link href="#live-demo">
                  <CirclePlay className="size-4" data-icon="inline-start" />
                  নমুনা MCQ দেখুন
                </Link>
              </Button>
            </div>
          </TabsContent>
        ))}
      </Tabs>
    </div>
  )
}
