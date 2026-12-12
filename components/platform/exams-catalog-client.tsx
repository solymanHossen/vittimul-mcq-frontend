"use client"

import { useMemo, useState } from "react"
import Link from "next/link"
import { formatCentiMarks } from "@/lib/engine/scoring"
import type { Exam } from "@/types/domain"
import { Button } from "@/components/ui/button"
import { PageHeader } from "@/components/ui/page-header"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { EmptyState } from "@/components/ui/empty-state"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { ArrowRight, Calendar, Clock, Radio, Search } from "lucide-react"

interface ExamsCatalogClientProps {
  exams: Exam[]
}

type ExamTab = "LIVE" | "UPCOMING" | "ALL"

export function ExamsCatalogClient({ exams }: ExamsCatalogClientProps) {
  const [tab, setTab] = useState<ExamTab>("LIVE")
  const [search, setSearch] = useState("")
  const [remindedIds, setRemindedIds] = useState<string[]>([])
  const [nowMs] = useState(() => Date.now())

  const upcomingExams = useMemo(
    () =>
      exams.filter(
        (e) => typeof e.startsAtMs === "number" && e.startsAtMs > nowMs
      ),
    [exams, nowMs]
  )

  const liveExams = useMemo(
    () =>
      exams.filter(
        (e) =>
          e.type === "LIVE_MODEL_TEST" &&
          !(typeof e.startsAtMs === "number" && e.startsAtMs > nowMs)
      ),
    [exams, nowMs]
  )

  const displayedExams = useMemo(() => {
    const q = search.trim().toLowerCase()
    const base =
      tab === "LIVE" ? liveExams : tab === "UPCOMING" ? upcomingExams : exams
    return base.filter(
      (e) =>
        !q ||
        e.title.toLowerCase().includes(q) ||
        e.targetTrack.toLowerCase().includes(q) ||
        (e.categoryName ?? "").toLowerCase().includes(q) ||
        e.type.toLowerCase().includes(q)
    )
  }, [exams, liveExams, upcomingExams, tab, search])

  const toggleReminder = (id: string) => {
    setRemindedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    )
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Exams"
        title="Find your next challenge."
        description="Choose a live test, explore upcoming exams, or practice at your own pace."
      >
        <div className="flex flex-wrap gap-2">
          <Badge variant="secondary">{liveExams.length} live</Badge>
          <Badge variant="outline">{upcomingExams.length} upcoming</Badge>
          <Badge variant="outline">{exams.length} available</Badge>
        </div>
      </PageHeader>
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <Tabs value={tab} onValueChange={(v) => setTab(v as ExamTab)}>
          <TabsList className="h-auto max-w-full flex-wrap justify-start rounded-3xl p-1.5">
            <TabsTrigger
              value="LIVE"
              className="gap-2 rounded-full px-4 py-2.5 text-sm font-medium"
            >
              <span className="size-1.5 rounded-full bg-current" />
              Live exams
              <Badge
                variant="secondary"
                className="rounded-full px-1.5 py-0 text-xs"
              >
                {liveExams.length}
              </Badge>
            </TabsTrigger>
            <TabsTrigger
              value="UPCOMING"
              className="gap-2 rounded-full px-4 py-2.5 text-sm font-medium"
            >
              Upcoming
              <Badge
                variant="secondary"
                className="rounded-full px-1.5 py-0 text-xs"
              >
                {upcomingExams.length}
              </Badge>
            </TabsTrigger>
            <TabsTrigger
              value="ALL"
              className="gap-2 rounded-full px-4 py-2.5 text-sm font-medium"
            >
              All modules
              <Badge
                variant="secondary"
                className="rounded-full px-1.5 py-0 text-xs"
              >
                {exams.length}
              </Badge>
            </TabsTrigger>
          </TabsList>
        </Tabs>

        <div className="relative w-full sm:w-80">
          <Search className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search exams or categories..."
            aria-label="Search live exams"
            className="h-11 rounded-full bg-card pl-11"
          />
        </div>
      </div>

      {displayedExams.length === 0 ? (
        <EmptyState
          icon={
            tab === "UPCOMING" ? (
              <Calendar className="size-5" />
            ) : (
              <Radio className="size-5" />
            )
          }
          title={
            tab === "UPCOMING"
              ? "No upcoming exams scheduled"
              : "No exams match your search"
          }
          description={
            tab === "UPCOMING"
              ? "Your next challenge is on its way. Check back soon, or explore the available practice tests."
              : "Try clearing your search or switching tabs to explore all available modules."
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
          {displayedExams.map((exam) => {
            const isUpcoming =
              typeof exam.startsAtMs === "number" && exam.startsAtMs > nowMs
            const reminded = remindedIds.includes(exam.id)
            const categoryLabel = exam.categoryName ?? exam.targetTrack
            return (
              <Card
                key={exam.id}
                className="flex flex-col justify-between rounded-3xl"
              >
                <CardHeader>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <Badge variant="outline" className="rounded-full text-xs">
                        {categoryLabel}
                      </Badge>
                      <Badge
                        variant={isUpcoming ? "secondary" : "default"}
                        className="rounded-full text-xs"
                      >
                        {isUpcoming
                          ? "Upcoming"
                          : exam.type === "LIVE_MODEL_TEST"
                            ? "Live"
                            : "Practice"}
                      </Badge>
                    </div>
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground">
                      <Clock className="size-3.5" />
                      {exam.durationMin} min
                    </span>
                  </div>
                  <CardTitle className="pt-2 text-lg leading-snug">
                    {exam.title}
                  </CardTitle>
                  <CardDescription>
                    {exam.questionIds.length} Questions · +
                    {formatCentiMarks(exam.marksPerCorrectCenti)} / -
                    {formatCentiMarks(exam.negativeMarkCenti)} marking
                    {isUpcoming && exam.startsAtMs
                      ? ` · Starts ${new Date(exam.startsAtMs).toLocaleString()}`
                      : ""}
                  </CardDescription>
                </CardHeader>

                <CardContent className="pt-0" />

                <CardFooter>
                  {isUpcoming ? (
                    <Button
                      type="button"
                      variant={reminded ? "secondary" : "outline"}
                      className="w-full rounded-full"
                      onClick={() => toggleReminder(exam.id)}
                    >
                      <Calendar className="size-4" />
                      {reminded ? "Marked for this visit" : "Mark for later"}
                    </Button>
                  ) : (
                    <Button asChild className="w-full rounded-full">
                      <Link href={`/exams/${exam.id}`}>
                        Start Exam <ArrowRight className="size-4" />
                      </Link>
                    </Button>
                  )}
                </CardFooter>
              </Card>
            )
          })}
        </div>
      )}
    </div>
  )
}
