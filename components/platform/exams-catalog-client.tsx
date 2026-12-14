"use client"

import { useMemo, useState } from "react"
import Link from "next/link"
import { formatCentiMarks } from "@/lib/engine/scoring"
import type { Exam } from "@/types/domain"
import { Button } from "@/components/ui/button"
import { PageHeader } from "@/components/ui/page-header"
import { SearchInput } from "@/components/ui/search-input"
import { Badge } from "@/components/ui/badge"
import { EmptyState } from "@/components/ui/empty-state"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  Card,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { ArrowRight, Calendar, Clock, Radio } from "lucide-react"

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
    <div className="flex min-w-0 flex-col gap-6 sm:gap-8">
      <PageHeader title="Live Exams" />
      <div className="flex flex-col justify-between gap-4 xl:flex-row xl:items-center">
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
              All exams
              <Badge
                variant="secondary"
                className="rounded-full px-1.5 py-0 text-xs"
              >
                {exams.length}
              </Badge>
            </TabsTrigger>
          </TabsList>
        </Tabs>

        <SearchInput
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search exams or categories..."
          aria-label="Search live exams"
          containerClassName="w-full xl:max-w-80"
        />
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
              ? "Explore the available practice tests."
              : "Clear your search or switch tabs."
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-2 2xl:grid-cols-3">
          {displayedExams.map((exam) => {
            const isUpcoming =
              typeof exam.startsAtMs === "number" && exam.startsAtMs > nowMs
            const reminded = remindedIds.includes(exam.id)
            const categoryLabel = exam.categoryName ?? exam.targetTrack
            return (
              <Card
                key={exam.id}
                className="flex min-w-0 flex-col justify-between rounded-3xl border-border/50"
              >
                <CardHeader>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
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

                <CardFooter>
                  {isUpcoming ? (
                    <Button
                      type="button"
                      variant={reminded ? "secondary" : "outline"}
                      className="w-full rounded-full"
                      onClick={() => toggleReminder(exam.id)}
                      aria-pressed={reminded}
                    >
                      <Calendar data-icon="inline-start" />
                      {reminded ? "Marked for later" : "Mark for later"}
                    </Button>
                  ) : (
                    <Button asChild className="w-full rounded-full">
                      <Link href={`/exams/${exam.id}`}>
                        Start Exam <ArrowRight data-icon="inline-end" />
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
