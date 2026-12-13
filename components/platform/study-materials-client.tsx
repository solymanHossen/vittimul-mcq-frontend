"use client"

import { useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import api from "@/lib/api"
import type {
  ConfusionGroup,
  Exam,
  Subject,
  Topic,
  TopicMastery,
  TopicPrerequisite,
  VideoLesson,
} from "@/types/domain"
import { Button } from "@/components/ui/button"
import { PageHeader } from "@/components/ui/page-header"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Progress } from "@/components/ui/progress"
import { Skeleton } from "@/components/ui/skeleton"
import { EmptyState } from "@/components/ui/empty-state"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  PlayCircle,
  Search,
  Layers,
  GitBranch,
  AlertCircle,
} from "lucide-react"

interface CurriculumPayload {
  subjects: Subject[]
  topics: Topic[]
  prerequisites: TopicPrerequisite[]
  videos: VideoLesson[]
  confusionGroups: ConfusionGroup[]
  topicMastery: TopicMastery[]
}

export function StudyMaterialsClient() {
  const router = useRouter()
  const [data, setData] = useState<CurriculumPayload | null>(null)
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState("")
  const [selectedSubjectId, setSelectedSubjectId] = useState<string | null>(
    null
  )
  const [launchingId, setLaunchingId] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    async function load() {
      try {
        const res = await api.get<CurriculumPayload>("/curriculum")
        if (active) setData(res.data)
      } catch {
        if (active) setData(null)
      } finally {
        if (active) setLoading(false)
      }
    }
    void load()
    return () => {
      active = false
    }
  }, [])

  const subjects = useMemo(() => {
    if (!data) return []
    const q = search.trim().toLowerCase()
    return data.subjects
      .map((subject) => {
        const subjectTopics = data.topics.filter(
          (t) => t.subjectId === subject.id
        )
        const topicIds = new Set(subjectTopics.map((t) => t.id))
        const masteryItems = data.topicMastery.filter((m) =>
          topicIds.has(m.topicId)
        )
        const avgMastery =
          masteryItems.length > 0
            ? Math.round(
                masteryItems.reduce((s, m) => s + m.masteryScore, 0) /
                  masteryItems.length
              )
            : 0
        const videoCount = data.videos.filter((v) =>
          topicIds.has(v.topicId)
        ).length
        return {
          ...subject,
          topics: subjectTopics,
          avgMastery,
          videoCount,
        }
      })
      .filter(
        (s) =>
          !q ||
          s.name.toLowerCase().includes(q) ||
          s.topics.some(
            (t) =>
              t.name.toLowerCase().includes(q) ||
              t.description.toLowerCase().includes(q)
          )
      )
  }, [data, search])

  const selectedSubject = useMemo(
    () => subjects.find((s) => s.id === selectedSubjectId) ?? null,
    [subjects, selectedSubjectId]
  )

  const handlePracticeTopic = async (topic: Topic) => {
    setLaunchingId(topic.id)
    try {
      const res = await api.post<{ exam: Exam }>("/exams", {
        mode: "CUSTOM_PRACTICE",
        topicId: topic.id,
        maxQuestions: 10,
        title: `${topic.name} — Study Practice`,
      })
      router.push(`/exams/${res.data.exam.id}`)
    } finally {
      setLaunchingId(null)
    }
  }

  if (loading) {
    return (
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <Skeleton key={i} className="h-48 w-full rounded-3xl" />
        ))}
      </div>
    )
  }

  if (!data) {
    return (
      <EmptyState
        icon={<BookOpen className="h-5 w-5" />}
        title="Unable to load study materials"
        description="Please refresh the page to reload your curriculum."
      />
    )
  }

  if (selectedSubject) {
    const topicById = new Map(data.topics.map((t) => [t.id, t]))
    const masteryByTopic = new Map(
      data.topicMastery.map((m) => [m.topicId, m.masteryScore])
    )

    return (
      <div className="flex flex-col gap-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <PageHeader
            eyebrow="Chapters & notes"
            title={selectedSubject.name}
            description={`${selectedSubject.topics.length} chapters to explore · ${selectedSubject.avgMastery}% overall completion`}
          />

          <Button
            type="button"
            variant="outline"
            className="w-fit rounded-full"
            onClick={() => setSelectedSubjectId(null)}
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Subjects
          </Button>
        </div>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {selectedSubject.topics.map((topic) => {
            const mastery = masteryByTopic.get(topic.id) ?? 0
            const prereqs = data.prerequisites
              .filter((p) => p.topicId === topic.id)
              .map((p) => topicById.get(p.prerequisiteId)?.name)
              .filter(Boolean)
            const topicVideos = data.videos.filter(
              (v) => v.topicId === topic.id
            )

            return (
              <Card
                key={topic.id}
                className="flex flex-col justify-between rounded-3xl"
              >
                <CardHeader className="flex flex-col gap-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-secondary text-foreground">
                        <Layers className="h-4 w-4" />
                      </span>
                      <div>
                        <CardTitle className="text-base font-medium">
                          {topic.name}
                        </CardTitle>
                        <CardDescription className="text-sm">
                          Chapter {topic.order} · {mastery}% mastered
                        </CardDescription>
                      </div>
                    </div>
                    <Badge
                      variant="outline"
                      className="rounded-full font-mono text-xs"
                    >
                      {mastery}%
                    </Badge>
                  </div>

                  <p className="text-sm study-copy text-muted-foreground">
                    {topic.description}
                  </p>

                  <Progress
                    value={mastery}
                    label={`${topic.name} completion`}
                  />
                </CardHeader>

                <CardContent className="flex flex-col gap-4">
                  {prereqs.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      <GitBranch className="h-3.5 w-3.5" />
                      <span>Prerequisite:</span>
                      {prereqs.map((name) => (
                        <Badge
                          key={name}
                          variant="secondary"
                          className="rounded-full"
                        >
                          {name}
                        </Badge>
                      ))}
                    </div>
                  )}

                  {topicVideos.length > 0 && (
                    <div className="flex flex-col gap-1.5 rounded-2xl border border-border bg-secondary/40 p-3">
                      {topicVideos.map((vid) => (
                        <div
                          key={vid.id}
                          className="flex items-center justify-between gap-2 text-xs"
                        >
                          <span className="flex items-center gap-2 font-medium text-foreground">
                            <PlayCircle className="h-3.5 w-3.5 shrink-0" />
                            <span className="line-clamp-1">{vid.title}</span>
                          </span>
                          <span className="shrink-0 font-mono text-muted-foreground">
                            {Math.round(vid.durationSec / 60)}m
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  <Button
                    type="button"
                    className="w-full rounded-full"
                    disabled={launchingId !== null}
                    onClick={() => void handlePracticeTopic(topic)}
                  >
                    {launchingId === topic.id
                      ? "Preparing Session..."
                      : "Practice Chapter"}
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </CardContent>
              </Card>
            )
          })}
        </div>

        {data.confusionGroups.length > 0 && (
          <Card className="rounded-3xl">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <AlertCircle className="h-4 w-4" />
                High-Yield Confusion Notes
              </CardTitle>
              <CardDescription>
                Frequently mixed-up concepts to review alongside your chapters.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {data.confusionGroups.map((cg) => (
                <div
                  key={cg.id}
                  className="rounded-2xl border border-border bg-secondary/40 p-4"
                >
                  <p className="text-sm font-medium text-foreground">
                    {cg.title}
                  </p>
                  <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                    {cg.comparisonNote}
                  </p>
                </div>
              ))}
            </CardContent>
          </Card>
        )}
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Study materials"
        title="Make every topic a little clearer."
        description="Explore subjects, follow chapters, and keep useful notes close to your practice."
      />
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="relative flex w-full max-w-md items-center gap-2">
          <Search className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search subjects or chapters..."
            aria-label="Search study materials"
            className="h-11 rounded-full pl-11"
          />
        </div>
        <Badge
          variant="secondary"
          className="w-fit rounded-full px-3.5 py-1.5 text-xs"
        >
          {subjects.length} Subjects · {data.topics.length} Chapters
        </Badge>
      </div>

      {subjects.length === 0 ? (
        <EmptyState
          icon={<Search className="h-5 w-5" />}
          title="No subjects match your search"
          description="Try searching with a broader keyword."
          action={
            <Button
              variant="outline"
              className="rounded-full"
              onClick={() => setSearch("")}
            >
              Clear Search
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {subjects.map((subject) => (
            <Button
              key={subject.id}
              type="button"
              variant="outline"
              onClick={() => setSelectedSubjectId(subject.id)}
              className="group h-auto flex-col items-stretch justify-between rounded-3xl border-border/80 bg-card p-6 text-left whitespace-normal shadow-none transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/30 hover:bg-card hover:shadow-sm"
            >
              <div className="flex flex-col gap-4">
                <div className="flex items-center justify-between">
                  <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-secondary text-foreground transition-colors duration-200 group-hover:bg-primary group-hover:text-primary-foreground">
                    <BookOpen className="h-5 w-5" />
                  </span>
                  {subject.videoCount > 0 && (
                    <Badge variant="outline" className="rounded-full text-xs">
                      {subject.videoCount} Video
                      {subject.videoCount > 1 ? "s" : ""}
                    </Badge>
                  )}
                </div>

                <div>
                  <h2 className="text-base font-medium tracking-tight text-foreground">
                    {subject.name}
                  </h2>
                  <p className="mt-1 text-xs font-normal text-muted-foreground">
                    {subject.topics.length}{" "}
                    {subject.topics.length === 1 ? "Topic" : "Topics"} ·
                    Structured Notes &amp; MCQs
                  </p>
                </div>
              </div>

              <div className="mt-6 flex flex-col gap-2">
                <Progress
                  value={subject.avgMastery}
                  label={`${subject.name} progress`}
                />
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-foreground">
                    {subject.avgMastery}% Completed
                  </span>
                  <span className="inline-flex items-center gap-1 font-normal text-muted-foreground group-hover:text-foreground">
                    Open
                    <ArrowRight className="h-3.5 w-3.5" />
                  </span>
                </div>
              </div>
            </Button>
          ))}
        </div>
      )}
    </div>
  )
}
