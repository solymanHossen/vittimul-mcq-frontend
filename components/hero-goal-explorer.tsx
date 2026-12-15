"use client"

import { useState } from "react"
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
    tag: "BCS · Bank · NTRCA",
    icon: BriefcaseBusiness,
    description:
      "BCS, ব্যাংক বা শিক্ষক নিয়োগ—পরীক্ষা দিয়ে নিজের প্রস্তুতি যাচাই করুন।",
    href: "/exams",
    action: "পরীক্ষাগুলো দেখুন",
  },
  {
    value: "admission",
    label: "ভর্তি",
    tag: "DU · Medical · GST",
    icon: GraduationCap,
    description:
      "বিশ্ববিদ্যালয়, মেডিকেল ও ডেন্টালের প্রশ্ন খুঁজুন। ব্যাখ্যাসহ অনুশীলনে এগিয়ে যান।",
    href: "/question-bank",
    action: "প্রশ্নব্যাংক দেখুন",
  },
  {
    value: "learning",
    label: "নতুন শেখা",
    tag: "Chapters · Notes",
    icon: BookOpen,
    description:
      "ভাষা, সাহিত্য, গণিত বা বিজ্ঞান—অধ্যায় ও শিক্ষাসামগ্রী দিয়ে নতুন কিছু শিখুন।",
    href: "/study-materials",
    action: "বিষয়গুলো ঘুরে দেখুন",
  },
] as const

export function HeroGoalExplorer() {
  const [activeGoal, setActiveGoal] = useState<string>("career")
  const current = GOALS.find((goal) => goal.value === activeGoal) ?? GOALS[0]

  return (
    <div className="relative mt-7 max-w-[33rem] overflow-hidden rounded-[28px] bg-linear-to-br from-card via-card to-primary/[0.07] p-5 shadow-[0_14px_40px_rgba(11,87,208,0.08),0_2px_10px_rgba(15,23,42,0.04)] sm:p-6 dark:shadow-[0_16px_44px_rgba(0,0,0,0.4)]">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-16 -right-16 size-44 rounded-full bg-radial from-primary/[0.1] to-transparent"
      />

      <div className="relative mb-3.5 flex flex-wrap items-center justify-between gap-2">
        <p
          id="hero-goal-label"
          className="text-xs font-semibold text-foreground/80 sm:text-[13.5px]"
        >
          আজ কোন পথে এগোতে চান?
        </p>
        <span
          lang="en"
          className="rounded-full bg-primary/[0.08] px-2.5 py-0.5 text-[11px] font-semibold tracking-tight text-primary"
        >
          {current.tag}
        </span>
      </div>

      <Tabs
        value={activeGoal}
        onValueChange={setActiveGoal}
        className="relative gap-4"
      >
        <TabsList
          aria-labelledby="hero-goal-label"
          className="grid w-full grid-cols-3 rounded-full bg-secondary/80 p-1.5"
        >
          {GOALS.map(({ value, label, icon: Icon }) => (
            <TabsTrigger
              key={value}
              value={value}
              className="min-h-10 min-w-0 gap-1.5 rounded-full px-2 text-xs font-medium text-muted-foreground transition-all duration-200 hover:text-foreground data-[state=active]:bg-card data-[state=active]:font-semibold data-[state=active]:text-primary data-[state=active]:shadow-[0_2px_10px_rgba(11,87,208,0.14)] sm:text-[13.5px]"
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
          <TabsContent
            key={value}
            value={value}
            className="m-0 pt-0.5 animate-in fade-in-0 duration-200"
          >
            <p className="min-h-12 text-sm leading-[1.78] text-muted-foreground sm:text-[14.5px]">
              {description}
            </p>
            <div className="mt-4 flex flex-col gap-2.5 min-[480px]:flex-row min-[480px]:flex-wrap min-[480px]:items-center">
              <Button
                asChild
                size="lg"
                className="group/btn h-12 rounded-full border-0 bg-linear-to-r from-[#0b57d0] via-[#1a73e8] to-[#3b82f6] px-7 text-sm font-semibold text-white shadow-[0_8px_24px_rgba(11,87,208,0.3)] transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:-translate-y-0.5 hover:shadow-[0_12px_30px_rgba(11,87,208,0.42)] active:scale-[0.98] dark:from-primary dark:via-[#8ab4f8] dark:to-[#c2d8fc] dark:text-[#062e6f]"
              >
                <Link href={href}>
                  {action}
                  <ArrowRight
                    className="size-4 transition-transform duration-200 group-hover/btn:translate-x-0.5"
                    data-icon="inline-end"
                  />
                </Link>
              </Button>
              <Button
                asChild
                variant="ghost"
                size="lg"
                className="h-12 rounded-full bg-secondary/80 px-5.5 text-sm font-medium text-foreground transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:-translate-y-0.5 hover:bg-primary/[0.1] hover:text-primary active:scale-[0.98]"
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
