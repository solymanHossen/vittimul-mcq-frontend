"use client"

import Link from "next/link"
import {
  ArrowRight,
  BriefcaseBusiness,
  CirclePlay,
  GraduationCap,
  BookOpen,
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
    <div className="mt-7 max-w-lg">
      <p id="hero-goal-label" className="mb-3 text-sm font-medium">
        আজ কোন পথে এগোতে চান?
      </p>
      <Tabs defaultValue="career" className="gap-4">
        <TabsList
          aria-labelledby="hero-goal-label"
          className="grid w-full grid-cols-3"
        >
          {GOALS.map(({ value, label, icon: Icon }) => (
            <TabsTrigger
              key={value}
              value={value}
              className="min-h-11 min-w-0 gap-2 px-2"
            >
              <Icon className="hidden min-[420px]:block" aria-hidden="true" />
              {label}
            </TabsTrigger>
          ))}
        </TabsList>
        {GOALS.map(({ value, description, href, action }) => (
          <TabsContent key={value} value={value} className="m-0">
            <p className="min-h-18 text-sm leading-loose text-muted-foreground sm:min-h-14 md:min-h-20 lg:min-h-14">
              {description}
            </p>
            <div className="mt-4 flex flex-col gap-2 min-[480px]:flex-row md:flex-col xl:flex-row">
              <Button asChild size="lg" className="h-14 px-6">
                <Link href={href}>
                  {action}
                  <ArrowRight data-icon="inline-end" />
                </Link>
              </Button>
              <Button asChild variant="ghost" size="lg" className="h-14 px-4">
                <Link href="#live-demo">
                  <CirclePlay data-icon="inline-start" />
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
