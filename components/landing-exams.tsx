"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { ArrowRight, CalendarDays } from "lucide-react"
import api from "@/lib/api"
import type { Exam } from "@/types/domain"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  CardFooter,
} from "@/components/ui/card"
import { EmptyState } from "@/components/ui/empty-state"
import { Skeleton } from "@/components/ui/skeleton"

const bn = new Intl.NumberFormat("bn-BD")
const trackLabels: Record<string, string> = {
  BCS: "বিসিএস",
  BANK: "ব্যাংক নিয়োগ",
  PRIMARY: "প্রাথমিক শিক্ষক",
  NTRCA: "শিক্ষক নিবন্ধন",
  ADMISSION: "ভর্তি প্রস্তুতি",
  OTHER: "বিষয়ভিত্তিক প্রস্তুতি",
}

export function LandingExams() {
  const [exams, setExams] = useState<Exam[]>([])
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let active = true
    api
      .get<{ exams: Exam[] }>("/exams?type=LIVE_MODEL_TEST")
      .then(({ data }) => {
        if (active)
          setExams(
            data.exams
              .filter((exam) => !exam.endsAtMs || exam.endsAtMs > Date.now())
              .slice(0, 3)
          )
      })
      .catch(() => {
        if (active) setFailed(true)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])
  if (loading)
    return (
      <div
        className="grid gap-5 md:grid-cols-3"
        lang="bn"
        aria-label="পরীক্ষার সময়সূচি লোড হচ্ছে"
      >
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-64 rounded-3xl" />
        ))}
      </div>
    )
  if (!exams.length)
    return (
      <EmptyState
        icon={<CalendarDays />}
        title={failed ? "সময়সূচি এখন লোড করা যাচ্ছে না" : "নতুন পরীক্ষার অপেক্ষায়"}
        description={
          failed
            ? "কিছুক্ষণ পরে আবার দেখুন। এর মধ্যে প্রশ্নব্যাংক থেকে অনুশীলন শুরু করতে পারেন।"
            : "প্রকাশিত লাইভ পরীক্ষার সময়সূচি এখানে দেখা যাবে। ততক্ষণে বিষয়ভিত্তিক প্রশ্ন ও অনুশীলন দিয়ে প্রস্তুতি এগিয়ে নিন।"
        }
        action={
          <Button asChild variant="outline">
            <Link href="/exams">
              সব পরীক্ষা দেখুন
              <ArrowRight data-icon="inline-end" />
            </Link>
          </Button>
        }
      />
    )
  return (
    <div lang="bn" className="grid gap-5 md:grid-cols-3">
      {exams.map((exam) => (
        <Card key={exam.id} className="h-full rounded-3xl">
          <CardHeader>
            <Badge variant="secondary" className="w-fit">
              {exam.categoryName ||
                trackLabels[exam.targetTrack] ||
                exam.targetTrack}
            </Badge>
            <CardTitle
              role="heading"
              aria-level={3}
              className="mt-3 text-xl leading-relaxed"
            >
              {exam.title}
            </CardTitle>
            <CardDescription className="text-base">
              {bn.format(exam.questionIds.length)}টি প্রশ্ন ·{" "}
              {bn.format(exam.durationMin)} মিনিট
            </CardDescription>
          </CardHeader>
          <CardContent className="flex-1">
            <p className="text-base leading-relaxed text-muted-foreground">
              {exam.startsAtMs
                ? new Intl.DateTimeFormat("bn-BD", {
                    dateStyle: "medium",
                    timeStyle: "short",
                    timeZone: "Asia/Dhaka",
                  }).format(exam.startsAtMs) + " (ঢাকা সময়)"
                : "অনুশীলনের জন্য উন্মুক্ত"}
            </p>
          </CardContent>
          <CardFooter>
            <Button asChild size="lg" className="w-full">
              <Link href={`/exams/${exam.id}`}>
                পরীক্ষার বিস্তারিত
                <ArrowRight data-icon="inline-end" />
              </Link>
            </Button>
          </CardFooter>
        </Card>
      ))}
    </div>
  )
}
