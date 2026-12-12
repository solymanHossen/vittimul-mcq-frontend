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
        aria-label="Loading scheduled exams"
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
        title={
          failed
            ? "The schedule is taking a moment."
            : "Your next challenge is on its way."
        }
        description={
          failed
            ? "You can still explore the platform and return to the exam catalog shortly."
            : "Published live tests will appear here. In the meantime, try a practice question or explore your exam track."
        }
        action={
          <Button asChild variant="outline">
            <Link href="/exams">
              Explore exams
              <ArrowRight data-icon="inline-end" />
            </Link>
          </Button>
        }
      />
    )
  return (
    <div className="grid gap-5 md:grid-cols-3">
      {exams.map((exam) => (
        <Card key={exam.id} className="h-full">
          <CardHeader>
            <Badge variant="secondary" className="w-fit">
              {exam.categoryName || exam.targetTrack}
            </Badge>
            <CardTitle className="mt-3 text-2xl study-copy">
              {exam.title}
            </CardTitle>
            <CardDescription className="text-base">
              {exam.questionIds.length} questions · {exam.durationMin} minutes
            </CardDescription>
          </CardHeader>
          <CardContent className="flex-1">
            <p className="text-base leading-relaxed text-muted-foreground">
              {exam.startsAtMs
                ? new Intl.DateTimeFormat("en-BD", {
                    dateStyle: "medium",
                    timeStyle: "short",
                    timeZone: "Asia/Dhaka",
                  }).format(exam.startsAtMs) + " (Dhaka)"
                : "Available for practice"}
            </p>
          </CardContent>
          <CardFooter>
            <Button asChild size="lg" className="w-full">
              <Link href={`/exams/${exam.id}`}>
                View exam
                <ArrowRight data-icon="inline-end" />
              </Link>
            </Button>
          </CardFooter>
        </Card>
      ))}
    </div>
  )
}
