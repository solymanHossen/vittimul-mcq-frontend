"use client"

import { useMemo, useState } from "react"
import Link from "next/link"
import { formatCentiMarks } from "@/lib/engine/scoring"
import type { Exam, TargetTrack } from "@/types/domain"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { EmptyState } from "@/components/ui/empty-state"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { ArrowRight, Calendar, Clock, Radio, Search } from "lucide-react"

interface ExamsCatalogClientProps {
  exams: Exam[]
}

type ExamTab = "LIVE" | "UPCOMING" | "ALL"

const UPCOMING_SCHEDULE = [
  {
    id: "up_1",
    title: "48th BCS Full-Length Grand Model Test #02",
    track: "BCS" as TargetTrack,
    startsIn: "Tomorrow · 9:00 PM",
    questionCount: 200,
    durationMin: 120,
    negativeMark: "0.50",
  },
  {
    id: "up_2",
    title: "DU Science Unit-A Weekly Merit Sprint",
    track: "GENERAL" as TargetTrack,
    startsIn: "Friday · 8:00 PM",
    questionCount: 60,
    durationMin: 45,
    negativeMark: "0.25",
  },
] as const

export function ExamsCatalogClient({ exams }: ExamsCatalogClientProps) {
  const [tab, setTab] = useState<ExamTab>("LIVE")
  const [search, setSearch] = useState("")
  const [remindedIds, setRemindedIds] = useState<string[]>([])

  const liveExams = useMemo(
    () => exams.filter((e) => e.type === "LIVE_MODEL_TEST"),
    [exams]
  )

  const displayedExams = useMemo(() => {
    const q = search.trim().toLowerCase()
    const base = tab === "LIVE" ? liveExams : exams
    return base.filter(
      (e) =>
        !q ||
        e.title.toLowerCase().includes(q) ||
        e.targetTrack.toLowerCase().includes(q) ||
        e.type.toLowerCase().includes(q)
    )
  }, [exams, liveExams, tab, search])

  const filteredUpcoming = useMemo(() => {
    const q = search.trim().toLowerCase()
    return UPCOMING_SCHEDULE.filter(
      (item) =>
        !q ||
        item.title.toLowerCase().includes(q) ||
        item.track.toLowerCase().includes(q)
    )
  }, [search])

  const toggleReminder = (id: string) => {
    setRemindedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        {/* Segmented Pill Tabs matching screenshot #3 business logic */}
        <div
          role="tablist"
          aria-label="Exam status filter"
          className="inline-flex w-fit items-center gap-1 rounded-full border border-border bg-secondary/60 p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === "LIVE"}
            onClick={() => setTab("LIVE")}
            className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition-colors ${
              tab === "LIVE"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <span className="h-1.5 w-1.5 rounded-full bg-current" />
            Live exams
            <span className="rounded-full bg-background/20 px-1.5 py-0.5 text-[10px]">
              {liveExams.length}
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={tab === "UPCOMING"}
            onClick={() => setTab("UPCOMING")}
            className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition-colors ${
              tab === "UPCOMING"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Upcoming exams
            <span className="rounded-full bg-background/20 px-1.5 py-0.5 text-[10px]">
              {UPCOMING_SCHEDULE.length}
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={tab === "ALL"}
            onClick={() => setTab("ALL")}
            className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition-colors ${
              tab === "ALL"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            All modules
            <span className="rounded-full bg-background/20 px-1.5 py-0.5 text-[10px]">
              {exams.length}
            </span>
          </button>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search exams..."
            aria-label="Search live exams"
            className="h-10 rounded-full pl-11"
          />
        </div>
      </div>

      {tab === "UPCOMING" ? (
        filteredUpcoming.length === 0 ? (
          <EmptyState
            icon={<Calendar className="h-5 w-5" />}
            title="No upcoming exams match your search"
            description="Clear your search to see scheduled live tests."
          />
        ) : (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {filteredUpcoming.map((item) => {
              const reminded = remindedIds.includes(item.id)
              return (
                <Card key={item.id} className="rounded-3xl">
                  <CardHeader>
                    <div className="flex items-center justify-between gap-2">
                      <Badge variant="outline" className="rounded-full">
                        {item.track}
                      </Badge>
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                        <Clock className="h-3.5 w-3.5" />
                        {item.startsIn}
                      </span>
                    </div>
                    <CardTitle className="pt-2 text-lg">{item.title}</CardTitle>
                    <CardDescription>
                      {item.questionCount} Questions · {item.durationMin} mins ·
                      - {item.negativeMark} negative marking
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <Button
                      type="button"
                      variant={reminded ? "secondary" : "outline"}
                      className="w-full rounded-full"
                      onClick={() => toggleReminder(item.id)}
                    >
                      {reminded ? "Reminder Set" : "Notify Me When Live"}
                    </Button>
                  </CardContent>
                </Card>
              )
            })}
          </div>
        )
      ) : displayedExams.length === 0 ? (
        <EmptyState
          icon={<Radio className="h-5 w-5" />}
          title="No live exams at the moment."
          description="Check the upcoming tab for scheduled exams or switch to All modules."
          action={
            <Button
              variant="outline"
              className="rounded-full"
              onClick={() => {
                setTab("ALL")
                setSearch("")
              }}
            >
              Browse All Modules
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {displayedExams.map((exam) => (
            <Card key={exam.id} className="flex flex-col justify-between rounded-3xl">
              <CardHeader>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="secondary" className="rounded-full">
                    {exam.type.replaceAll("_", " ")}
                  </Badge>
                  <Badge variant="outline" className="rounded-full">
                    {exam.targetTrack}
                  </Badge>
                </div>
                <CardTitle className="pt-2 text-lg">{exam.title}</CardTitle>
                <CardDescription>
                  {exam.questionIds.length} Questions · {exam.durationMin} mins ·
                  +{formatCentiMarks(exam.marksPerCorrectCenti)} / -
                  {formatCentiMarks(exam.negativeMarkCenti)}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Link href={`/exams/${exam.id}`}>
                  <Button size="lg" className="w-full rounded-full">
                    Start Exam
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
