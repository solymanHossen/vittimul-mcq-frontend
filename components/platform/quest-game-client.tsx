"use client"

import {
  CARD_SURFACE_CLASS,
  CARD_INTERACTIVE_CLASS,
} from "@/components/ui/card-styles"
import { useEffect, useMemo, useRef, useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import api, { ApiError } from "@/lib/api"
import { queryKeys } from "@/lib/query-client"
import { getSubjectVisual } from "@/lib/subject-icons"
import { playQuestSound } from "@/lib/quest-sound"
import { cn } from "@/lib/utils"
import { useWorkspaceCategory } from "@/components/platform/workspace-category-context"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { EmptyState } from "@/components/ui/empty-state"
import { FilterSearchInput } from "@/components/ui/filter-toolbar"
import { PageHeader } from "@/components/ui/page-header"
import { Progress } from "@/components/ui/progress"
import { Separator } from "@/components/ui/separator"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import type {
  QuestAnswerFeedback,
  QuestCompleteSummary,
  QuestHintResponse,
  QuestOverviewResponse,
  QuestQuestionClient,
  QuestRescueStartResponse,
  QuestRescueVerifyResponse,
  QuestStageId,
  QuestStartResponse,
  QuestSubjectCard,
  QuestSubjectRank,
  QuestTopicNode,
} from "@/types/quest"
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  Crown,
  Flame,
  Heart,
  HeartCrack,
  Lightbulb,
  Lock,
  Play,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Star,
  Swords,
  Trophy,
  Volume2,
  VolumeX,
  XCircle,
} from "lucide-react"

type ModeSelection = "AUTO" | QuestStageId

const MODE_OPTIONS: Array<{ id: ModeSelection; label: string }> = [
  { id: "AUTO", label: "Auto" },
  { id: "LEARN", label: "Learn" },
  { id: "PRACTICE", label: "Practice" },
  { id: "BLITZ", label: "Blitz" },
  { id: "BOSS", label: "Boss" },
]

const STAGE_LABELS: Record<QuestStageId, string> = {
  LEARN: "Learn",
  PRACTICE: "Practice",
  BLITZ: "Speed Blitz",
  BOSS: "Boss Fight",
}

const RANK_LABELS: Record<
  QuestSubjectRank,
  { label: string; variant: "outline" | "secondary" | "warning" | "accent" }
> = {
  BRONZE: { label: "Bronze", variant: "outline" },
  SILVER: { label: "Silver", variant: "secondary" },
  GOLD: { label: "Gold", variant: "warning" },
  GRANDMASTER: { label: "Master", variant: "accent" },
}

const SOUND_STORAGE_KEY = "vittimul:quest-sound"

const V3_QUEST_TONES = [
  {
    chartVar: "var(--chart-1)",
    iconClass: "text-accent-text",
    barClass: "bg-chart-1",
    badgeVariant: "accent" as const,
  },
  {
    chartVar: "var(--chart-2)",
    iconClass: "text-success",
    barClass: "bg-chart-2",
    badgeVariant: "success" as const,
  },
  {
    chartVar: "var(--chart-3)",
    iconClass: "text-warning",
    barClass: "bg-chart-3",
    badgeVariant: "warning" as const,
  },
  {
    chartVar: "var(--chart-4)",
    iconClass: "text-success",
    barClass: "bg-chart-4",
    badgeVariant: "success" as const,
  },
  {
    chartVar: "var(--chart-5)",
    iconClass: "text-destructive-text",
    barClass: "bg-chart-5",
    badgeVariant: "destructive" as const,
  },
]

interface RecordedAnswer {
  questionId: string
  optionKey: "A" | "B" | "C" | "D" | null
  timeSpentSec: number
}

interface RescueState {
  questions: QuestQuestionClient[]
  answers: Record<string, "A" | "B" | "C" | "D">
  verifying: boolean
  result: QuestRescueVerifyResponse | null
}

function loadInitialSoundPref(): boolean {
  if (typeof window === "undefined") return true
  try {
    return window.localStorage.getItem(SOUND_STORAGE_KEY) !== "off"
  } catch {
    return true
  }
}

function StarRow({
  count,
  size = "sm",
}: {
  count: 0 | 1 | 2 | 3
  size?: "sm" | "md"
}) {
  const iconClass = size === "md" ? "size-6" : "size-4"
  return (
    <span
      className="inline-flex items-center gap-0.5"
      aria-label={`${count} of 3 stars`}
    >
      {[1, 2, 3].map((n) => (
        <Star
          key={n}
          className={cn(
            iconClass,
            n <= count
              ? "fill-warning text-warning"
              : "text-muted-foreground/25"
          )}
          aria-hidden="true"
        />
      ))}
    </span>
  )
}

export function QuestGameClient() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const queryClient = useQueryClient()
  const { selectedCode } = useWorkspaceCategory()

  const selectedSubjectId = searchParams.get("subject")
  const [selectedMode, setSelectedMode] = useState<ModeSelection>("AUTO")
  const [subjectSearch, setSubjectSearch] = useState("")
  const [soundEnabled, setSoundEnabled] = useState<boolean>(
    loadInitialSoundPref
  )

  // Active gameplay state
  const [startingTopicId, setStartingTopicId] = useState<string | null>(null)
  const [activeRun, setActiveRun] = useState<QuestStartResponse | null>(null)
  const [currentIndex, setCurrentIndex] = useState(0)
  const [recordedAnswers, setRecordedAnswers] = useState<RecordedAnswer[]>([])
  const [selectedKey, setSelectedKey] = useState<
    "A" | "B" | "C" | "D" | null
  >(null)
  const [timedOutCurrent, setTimedOutCurrent] = useState(false)
  const [feedback, setFeedback] = useState<QuestAnswerFeedback | null>(null)
  const [submittingAnswer, setSubmittingAnswer] = useState(false)
  const [completingRun, setCompletingRun] = useState(false)

  // Gameplay meters
  const [combo, setCombo] = useState(0)
  const [hearts, setHearts] = useState<number | null>(null)
  const [bossHp, setBossHp] = useState<number | null>(null)
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null)
  const questionStartMsRef = useRef<number>(0)

  // Lifelines
  const [fiftyFiftyLeft, setFiftyFiftyLeft] = useState(1)
  const [mnemonicHintLeft, setMnemonicHintLeft] = useState(1)
  const [eliminatedKeys, setEliminatedKeys] = useState<
    Array<"A" | "B" | "C" | "D">
  >([])
  const [activeHintText, setActiveHintText] = useState<string | null>(null)
  const [loadingHint, setLoadingHint] = useState<
    "FIFTY_FIFTY" | "MNEMONIC" | null
  >(null)

  // Mistake Rescue state
  const [rescueUsed, setRescueUsed] = useState(false)
  const [rescueState, setRescueState] = useState<RescueState | null>(null)
  const [startingRescue, setStartingRescue] = useState(false)

  // Completed run summary
  const [runSummary, setRunSummary] = useState<QuestCompleteSummary | null>(
    null
  )

  const toggleSound = () => {
    setSoundEnabled((prev) => {
      const next = !prev
      try {
        window.localStorage.setItem(SOUND_STORAGE_KEY, next ? "on" : "off")
      } catch {
        // Ignore storage restrictions
      }
      return next
    })
  }

  const overviewQuery = useQuery({
    queryKey: queryKeys.quest.overview({
      subjectId: selectedSubjectId,
      category: selectedCode,
    }),
    queryFn: async ({ signal }) => {
      const params = new URLSearchParams()
      if (selectedSubjectId) params.set("subjectId", selectedSubjectId)
      if (selectedCode && selectedCode !== "ALL") {
        params.set("category", selectedCode)
      }
      const qs = params.toString()
      const res = await api.get<QuestOverviewResponse>(
        `/quest${qs ? `?${qs}` : ""}`,
        { signal }
      )
      return res.data
    },
    staleTime: 30 * 1000,
  })

  const overview = overviewQuery.data
  const subjects = useMemo(
    () => overview?.subjects ?? [],
    [overview?.subjects]
  )
  const topics = useMemo(() => overview?.topics ?? [], [overview?.topics])
  const activeSubject = overview?.activeSubject ?? null
  const summary = overview?.summary

  const filteredSubjects = useMemo(() => {
    const q = subjectSearch.trim().toLowerCase()
    if (!q) return subjects
    return subjects.filter((s) => s.name.toLowerCase().includes(q))
  }, [subjects, subjectSearch])

  const selectSubject = (subjectId: string | null) => {
    setSelectedMode("AUTO")
    setActiveRun(null)
    setRunSummary(null)
    setRescueState(null)
    const nextUrl = subjectId
      ? `/quest?subject=${encodeURIComponent(subjectId)}`
      : "/quest"
    router.push(nextUrl, { scroll: false })
  }

  const handleStartStage = async (
    subjectId: string,
    topicId: string,
    stage: QuestStageId,
    defendShield = false
  ) => {
    setStartingTopicId(topicId)
    try {
      const res = await api.post<QuestStartResponse>("/quest", {
        action: "START",
        subjectId,
        topicId,
        stage,
        defendShield,
      })
      const data = res.data
      setActiveRun(data)
      setRunSummary(null)
      setCurrentIndex(0)
      setRecordedAnswers([])
      setSelectedKey(null)
      setTimedOutCurrent(false)
      setFeedback(null)
      setCombo(0)
      setHearts(data.maxHearts)
      setBossHp(data.bossMaxHp)
      setSecondsLeft(data.timePerQuestionSec)
      setFiftyFiftyLeft(data.lifelines.fiftyFifty)
      setMnemonicHintLeft(data.lifelines.mnemonicHint)
      setEliminatedKeys([])
      setActiveHintText(null)
      setRescueUsed(false)
      setRescueState(null)
    } catch (err) {
      toast.error(
        err instanceof ApiError
          ? err.message
          : "Could not start this stage right now."
      )
    } finally {
      setStartingTopicId(null)
    }
  }

  const finishRun = async (
    run: QuestStartResponse,
    finalAnswers: RecordedAnswer[]
  ) => {
    setCompletingRun(true)
    try {
      const res = await api.post<QuestCompleteSummary>("/quest", {
        action: "COMPLETE",
        questToken: run.questToken,
        answers: finalAnswers,
      })
      setRunSummary(res.data)
      setActiveRun(null)
      setRescueState(null)
      if (res.data.bossDefeated || res.data.shieldRestored || res.data.passed) {
        playQuestSound("victory", soundEnabled)
      }
      void queryClient.invalidateQueries({ queryKey: queryKeys.quest.all })
      void queryClient.invalidateQueries({
        queryKey: queryKeys.curriculum.all,
      })
      void queryClient.invalidateQueries({
        queryKey: queryKeys.workspaceSummary(true),
      })
      void queryClient.invalidateQueries({
        queryKey: queryKeys.workspaceSummary(false),
      })
      void queryClient.invalidateQueries({
        queryKey: queryKeys.leaderboard.all,
      })
      void queryClient.invalidateQueries({ queryKey: queryKeys.reviews.all })
      window.dispatchEvent(new Event("vittimul:workspace-updated"))
    } catch (err) {
      toast.error(
        err instanceof ApiError
          ? err.message
          : "Failed to save your quest results."
      )
    } finally {
      setCompletingRun(false)
    }
  }

  const currentQuestion: QuestQuestionClient | null = activeRun
    ? (activeRun.questions[currentIndex] ?? null)
    : null

  const handleSelectOption = async (optionKey: "A" | "B" | "C" | "D") => {
    if (
      !activeRun ||
      !currentQuestion ||
      feedback ||
      timedOutCurrent ||
      submittingAnswer ||
      eliminatedKeys.includes(optionKey)
    ) {
      return
    }

    const elapsedSec = Math.max(
      1,
      Math.round((Date.now() - questionStartMsRef.current) / 1000)
    )
    setSelectedKey(optionKey)
    setSubmittingAnswer(true)

    try {
      const res = await api.post<QuestAnswerFeedback>("/quest", {
        action: "ANSWER",
        questToken: activeRun.questToken,
        questionId: currentQuestion.id,
        optionKey,
      })
      const fb = res.data
      setFeedback(fb)
      setRecordedAnswers((prev) => [
        ...prev.filter((a) => a.questionId !== currentQuestion.id),
        {
          questionId: currentQuestion.id,
          optionKey,
          timeSpentSec: elapsedSec,
        },
      ])

      if (fb.isCorrect) {
        const nextCombo = combo + 1
        setCombo(nextCombo)
        if (bossHp !== null) {
          setBossHp((hp) => (hp !== null ? Math.max(0, hp - 1) : null))
        }
        playQuestSound(nextCombo >= 3 ? "combo" : "correct", soundEnabled)
      } else {
        setCombo(0)
        if (hearts !== null) {
          setHearts((h) => (h !== null ? Math.max(0, h - 1) : null))
        }
        playQuestSound("wrong", soundEnabled)
      }
    } catch (err) {
      setSelectedKey(null)
      toast.error(
        err instanceof ApiError
          ? err.message
          : "Could not check your answer."
      )
    } finally {
      setSubmittingAnswer(false)
    }
  }

  const handleUseLifeline = async (hintType: "FIFTY_FIFTY" | "MNEMONIC") => {
    if (!activeRun || !currentQuestion || feedback || timedOutCurrent) return
    if (hintType === "FIFTY_FIFTY" && fiftyFiftyLeft <= 0) return
    if (hintType === "MNEMONIC" && mnemonicHintLeft <= 0) return

    setLoadingHint(hintType)
    try {
      const res = await api.post<QuestHintResponse>("/quest", {
        action: "HINT",
        questToken: activeRun.questToken,
        questionId: currentQuestion.id,
        hintType,
      })
      if (hintType === "FIFTY_FIFTY" && res.data.eliminatedKeys) {
        setEliminatedKeys(res.data.eliminatedKeys)
        setFiftyFiftyLeft((n) => Math.max(0, n - 1))
      } else if (hintType === "MNEMONIC" && res.data.hintText) {
        setActiveHintText(res.data.hintText)
        setMnemonicHintLeft((n) => Math.max(0, n - 1))
      }
      playQuestSound("hint", soundEnabled)
    } catch (err) {
      toast.error(
        err instanceof ApiError ? err.message : "Lifeline unavailable."
      )
    } finally {
      setLoadingHint(null)
    }
  }

  const handleStartRescue = async () => {
    if (!activeRun || rescueUsed) return
    setStartingRescue(true)
    try {
      const res = await api.post<QuestRescueStartResponse>("/quest", {
        action: "RESCUE_START",
        questToken: activeRun.questToken,
      })
      setRescueUsed(true)
      setRescueState({
        questions: res.data.rescueQuestions,
        answers: {},
        verifying: false,
        result: null,
      })
    } catch (err) {
      toast.error(
        err instanceof ApiError
          ? err.message
          : "Rescue drill unavailable for this run."
      )
      await finishRun(activeRun, recordedAnswers)
    } finally {
      setStartingRescue(false)
    }
  }

  const handleVerifyRescue = async () => {
    if (!activeRun || !rescueState) return
    const payload = rescueState.questions
      .map((q) => {
        const key = rescueState.answers[q.id]
        return key ? { questionId: q.id, optionKey: key } : null
      })
      .filter(
        (x): x is { questionId: string; optionKey: "A" | "B" | "C" | "D" } =>
          Boolean(x)
      )

    if (payload.length < rescueState.questions.length) {
      toast.error("Answer all rescue questions first.")
      return
    }

    setRescueState((prev) => (prev ? { ...prev, verifying: true } : prev))
    try {
      const res = await api.post<QuestRescueVerifyResponse>("/quest", {
        action: "RESCUE_VERIFY",
        questToken: activeRun.questToken,
        answers: payload,
      })
      setRescueState((prev) =>
        prev ? { ...prev, verifying: false, result: res.data } : prev
      )
      if (res.data.healed) {
        setHearts(1)
        playQuestSound("heal", soundEnabled)
      } else {
        playQuestSound("wrong", soundEnabled)
      }
    } catch (err) {
      setRescueState((prev) => (prev ? { ...prev, verifying: false } : prev))
      toast.error(
        err instanceof ApiError ? err.message : "Could not verify rescue."
      )
    }
  }

  const advanceToNextQuestion = async () => {
    if (!activeRun) return
    const isLast = currentIndex + 1 >= activeRun.questions.length

    if (hearts !== null && hearts <= 0) {
      if (!rescueUsed && !isLast) {
        await handleStartRescue()
        return
      }
      await finishRun(activeRun, recordedAnswers)
      return
    }

    if (isLast) {
      await finishRun(activeRun, recordedAnswers)
      return
    }

    setCurrentIndex((i) => i + 1)
    setSelectedKey(null)
    setTimedOutCurrent(false)
    setFeedback(null)
    setEliminatedKeys([])
    setActiveHintText(null)
    setSecondsLeft(activeRun.timePerQuestionSec)
  }

  const handleResumeAfterRescue = () => {
    if (!activeRun || !rescueState?.result) return
    if (!rescueState.result.healed) {
      void finishRun(activeRun, recordedAnswers)
      return
    }
    setRescueState(null)
    const isLast = currentIndex + 1 >= activeRun.questions.length
    if (isLast) {
      void finishRun(activeRun, recordedAnswers)
      return
    }
    setCurrentIndex((i) => i + 1)
    setSelectedKey(null)
    setTimedOutCurrent(false)
    setFeedback(null)
    setEliminatedKeys([])
    setActiveHintText(null)
    setSecondsLeft(activeRun.timePerQuestionSec)
  }

  useEffect(() => {
    if (activeRun) {
      questionStartMsRef.current = Date.now()
    }
  }, [activeRun, currentIndex])

  const keyHandlersRef = useRef({
    onSelectOption: handleSelectOption,
    onAdvance: advanceToNextQuestion,
  })
  useEffect(() => {
    keyHandlersRef.current = {
      onSelectOption: handleSelectOption,
      onAdvance: advanceToNextQuestion,
    }
  })

  // Per-question countdown timer for Blitz & Boss stages
  const secondsLeftRef = useRef<number | null>(secondsLeft)
  useEffect(() => {
    secondsLeftRef.current = secondsLeft
  }, [secondsLeft])

  useEffect(() => {
    if (
      !activeRun ||
      !currentQuestion ||
      activeRun.timePerQuestionSec === null ||
      feedback ||
      timedOutCurrent ||
      submittingAnswer ||
      rescueState !== null
    ) {
      return
    }

    let handledTimeout = false
    const initialSec =
      secondsLeftRef.current ?? activeRun.timePerQuestionSec ?? 20
    const deadlineMs = Date.now() + initialSec * 1000

    const timer = window.setInterval(() => {
      const rem = Math.max(0, Math.ceil((deadlineMs - Date.now()) / 1000))
      setSecondsLeft(rem)
      if (rem <= 0 && !handledTimeout) {
        handledTimeout = true
        window.clearInterval(timer)
        setTimedOutCurrent(true)
        setCombo(0)
        setHearts((h) => (h !== null ? Math.max(0, h - 1) : null))
        setRecordedAnswers((ans) => [
          ...ans.filter((a) => a.questionId !== currentQuestion.id),
          {
            questionId: currentQuestion.id,
            optionKey: null,
            timeSpentSec: activeRun.timePerQuestionSec ?? 20,
          },
        ])
        playQuestSound("wrong", soundEnabled)
      }
    }, 250)

    return () => window.clearInterval(timer)
  }, [
    activeRun,
    currentQuestion,
    feedback,
    rescueState,
    soundEnabled,
    submittingAnswer,
    timedOutCurrent,
  ])

  // Keyboard shortcuts during gameplay (1-4 / A-D to answer, Enter for next)
  useEffect(() => {
    if (!activeRun || rescueState !== null) return
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return
      }
      if (event.metaKey || event.ctrlKey || event.altKey) return

      const key = event.key.toUpperCase()
      if (!feedback && !timedOutCurrent) {
        const digitMap: Record<string, "A" | "B" | "C" | "D"> = {
          "1": "A",
          "2": "B",
          "3": "C",
          "4": "D",
          A: "A",
          B: "B",
          C: "C",
          D: "D",
        }
        const opt = digitMap[key]
        if (opt && currentQuestion?.options.some((o) => o.optionKey === opt)) {
          event.preventDefault()
          void keyHandlersRef.current.onSelectOption(opt)
        }
      } else if (key === "ENTER" && !completingRun && !startingRescue) {
        event.preventDefault()
        void keyHandlersRef.current.onAdvance()
      }
    }

    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [
    activeRun,
    completingRun,
    currentQuestion,
    feedback,
    rescueState,
    startingRescue,
    timedOutCurrent,
  ])

  // ============================================================================
  // VIEW 1: FOCUSED GAMEPLAY ARENA
  // ============================================================================
  if (activeRun && currentQuestion) {
    const totalQuestions = activeRun.questions.length
    const progressPercent = Math.round(
      ((currentIndex + (feedback || timedOutCurrent ? 1 : 0)) /
        Math.max(1, totalQuestions)) *
        100
    )
    const isFever = combo >= 5
    const isAnswered = Boolean(feedback || timedOutCurrent)
    const isOutOfHearts = hearts !== null && hearts <= 0
    const isLastQuestion = currentIndex + 1 >= totalQuestions
    const stageLabel = activeRun.defendShield
      ? "Shield Defense"
      : STAGE_LABELS[activeRun.stage]

    return (
      <div className="mx-auto flex w-full max-w-3xl min-w-0 flex-col gap-5">
        {/* Clean Minimal Top Bar */}
        <div className={cn(CARD_SURFACE_CLASS, "flex flex-col gap-3 p-4 sm:p-5")}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <Button
                type="button"
                variant="outline"
                size="icon-sm"
                aria-label="Exit stage"
                onClick={() => {
                  setActiveRun(null)
                  setRescueState(null)
                }}
              >
                <ArrowLeft aria-hidden="true" />
              </Button>
              <div className="min-w-0">
                <p className="truncate font-display text-base font-extrabold text-foreground">
                  {activeRun.topicName}
                </p>
                <p className="text-xs font-bold text-accent-text">
                  {stageLabel}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {combo >= 2 && (
                <Badge
                  variant={isFever ? "warning" : "accent"}
                  className="px-2.5 py-1 text-xs font-extrabold tabular-nums"
                >
                  <Flame className="size-3.5" aria-hidden="true" />
                  {isFever ? `${combo}x FEVER` : `${combo}x`}
                </Badge>
              )}

              {activeRun.maxHearts !== null && hearts !== null && (
                <div
                  className="inline-flex items-center gap-1 rounded-full border border-border bg-muted/50 px-3 py-1.5"
                  aria-label={`${hearts} of ${activeRun.maxHearts} hearts`}
                >
                  {Array.from({ length: activeRun.maxHearts }).map((_, idx) => (
                    <Heart
                      key={idx}
                      className={cn(
                        "size-4",
                        idx < hearts
                          ? "fill-destructive text-destructive"
                          : "text-muted-foreground/25"
                      )}
                      aria-hidden="true"
                    />
                  ))}
                </div>
              )}

              {secondsLeft !== null && (
                <Badge
                  variant={
                    secondsLeft <= 5
                      ? "destructive"
                      : secondsLeft <= 10
                        ? "warning"
                        : "secondary"
                  }
                  className="px-2.5 py-1 text-xs font-extrabold tabular-nums"
                >
                  <Clock className="size-3.5" aria-hidden="true" />
                  {secondsLeft}s
                </Badge>
              )}

              <Button
                type="button"
                variant="outline"
                size="icon-sm"
                onClick={toggleSound}
                aria-label={soundEnabled ? "Mute sounds" : "Enable sounds"}
              >
                {soundEnabled ? (
                  <Volume2 aria-hidden="true" />
                ) : (
                  <VolumeX aria-hidden="true" />
                )}
              </Button>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Progress
              value={progressPercent}
              max={100}
              label="Stage progress"
              className="h-2 flex-1"
            />
            <span className="shrink-0 text-sm font-extrabold text-foreground tabular-nums">
              {currentIndex + 1}/{totalQuestions}
            </span>
          </div>
        </div>

        {/* Boss HP Bar */}
        {activeRun.bossMaxHp !== null && bossHp !== null && (
          <div className="flex flex-col gap-2 rounded-[20px] border border-destructive/30 bg-destructive-subtle/40 px-5 py-4">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-sm font-extrabold text-destructive-text">
                <Swords className="size-4" aria-hidden="true" />
                Boss HP
              </span>
              <span className="text-sm font-extrabold text-destructive-text tabular-nums">
                {bossHp} / {activeRun.bossMaxHp}
              </span>
            </div>
            <Progress
              value={Math.round((bossHp / activeRun.bossMaxHp) * 100)}
              max={100}
              label="Boss health"
              className="h-2.5"
              indicatorClassName="bg-destructive"
            />
          </div>
        )}

        {/* Mistake Rescue Panel */}
        {rescueState ? (
          <section
            aria-label="Mistake Rescue"
            className={cn(
              CARD_SURFACE_CLASS,
              "flex flex-col gap-5 border-warning/40 p-5"
            )}
          >
            <div className="flex items-center gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-warning-subtle text-warning">
                <HeartCrack className="size-5" aria-hidden="true" />
              </span>
              <div>
                <h2 className="font-display text-xl font-extrabold text-foreground">
                  Heal +1 Heart
                </h2>
                <p className="text-sm font-semibold text-muted-foreground">
                  Get {rescueState.questions.length} right to keep playing
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-4">
              {rescueState.questions.map((rq, idx) => {
                const fb = rescueState.result?.feedback.find(
                  (f) => f.questionId === rq.id
                )
                const picked = rescueState.answers[rq.id]
                return (
                  <div
                    key={rq.id}
                    className="flex flex-col gap-3 rounded-xl border border-border bg-muted/25 p-4"
                  >
                    <p className="text-base leading-snug font-extrabold text-foreground">
                      {idx + 1}. {rq.statement}
                    </p>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {rq.options.map((opt) => {
                        const isPicked = picked === opt.optionKey
                        const isCorrectOpt =
                          fb && fb.correctOptionKey === opt.optionKey
                        const isWrongPicked =
                          fb && isPicked && !fb.isCorrect
                        return (
                          <button
                            key={opt.optionKey}
                            type="button"
                            disabled={Boolean(rescueState.result)}
                            onClick={() =>
                              setRescueState((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      answers: {
                                        ...prev.answers,
                                        [rq.id]: opt.optionKey,
                                      },
                                    }
                                  : prev
                              )
                            }
                            className={cn(
                              "flex items-center gap-3 rounded-xl border px-3.5 py-3 text-left text-base font-bold transition-colors",
                              isCorrectOpt
                                ? "border-success bg-success-subtle text-success"
                                : isWrongPicked
                                  ? "border-destructive bg-destructive-subtle text-destructive-text"
                                  : isPicked
                                    ? "border-primary bg-accent text-accent-text"
                                    : "border-border bg-surface-elevated text-foreground hover:border-primary/40"
                            )}
                          >
                            <span className="flex size-7 shrink-0 items-center justify-center rounded-lg border border-current/25 text-xs font-extrabold">
                              {opt.optionKey}
                            </span>
                            <span className="min-w-0 flex-1">{opt.text}</span>
                          </button>
                        )
                      })}
                    </div>
                    {fb?.explanation && (
                      <p className="text-sm leading-relaxed font-medium text-muted-foreground">
                        {fb.explanation}
                      </p>
                    )}
                  </div>
                )
              })}
            </div>

            {rescueState.result ? (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p
                  className={cn(
                    "text-base font-extrabold",
                    rescueState.result.healed
                      ? "text-success"
                      : "text-destructive-text"
                  )}
                >
                  {rescueState.result.healed
                    ? "+1 Heart Healed!"
                    : `${rescueState.result.correctCount}/${rescueState.result.totalCount} Correct`}
                </p>
                <Button
                  type="button"
                  onClick={handleResumeAfterRescue}
                  className="h-11 px-6 text-base font-extrabold"
                >
                  {rescueState.result.healed ? "Continue" : "See Results"}
                  <ArrowRight data-icon="inline-end" aria-hidden="true" />
                </Button>
              </div>
            ) : (
              <div className="flex items-center justify-end gap-2.5">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => void finishRun(activeRun, recordedAnswers)}
                  className="px-4 font-bold"
                >
                  End Run
                </Button>
                <Button
                  type="button"
                  disabled={rescueState.verifying}
                  onClick={() => void handleVerifyRescue()}
                  className="px-5 font-extrabold"
                >
                  {rescueState.verifying && <Spinner data-icon="inline-start" />}
                  Check &amp; Heal
                </Button>
              </div>
            )}
          </section>
        ) : (
          /* Big, Bold, Ultra-Clean Question Card */
          <section
            aria-label="Current question"
            className={cn(CARD_SURFACE_CLASS, "flex flex-col gap-5 p-5 sm:p-7")}
          >
            {currentQuestion.isConfusionTrap && (
              <div>
                <Badge variant="warning">
                  <AlertTriangle className="size-3.5" aria-hidden="true" />
                  Trap Question
                </Badge>
              </div>
            )}

            <h2 className="font-display text-xl leading-snug font-extrabold tracking-tight text-foreground sm:text-2xl">
              {currentQuestion.statement}
            </h2>

            {activeHintText && !isAnswered && (
              <div className="flex items-start gap-2.5 rounded-xl border border-primary/25 bg-accent/50 px-4 py-3 text-sm leading-relaxed font-bold text-accent-text">
                <Lightbulb
                  className="mt-0.5 size-4 shrink-0"
                  aria-hidden="true"
                />
                <span>{activeHintText}</span>
              </div>
            )}

            <div className="grid grid-cols-1 gap-3">
              {currentQuestion.options.map((opt) => {
                const isEliminated = eliminatedKeys.includes(opt.optionKey)
                const isSelected = selectedKey === opt.optionKey
                const isCorrectOpt =
                  feedback && feedback.correctOptionKey === opt.optionKey
                const isWrongSelected =
                  feedback && isSelected && !feedback.isCorrect

                return (
                  <button
                    key={opt.optionKey}
                    type="button"
                    disabled={isAnswered || submittingAnswer || isEliminated}
                    onClick={() => void handleSelectOption(opt.optionKey)}
                    className={cn(
                      "group flex w-full items-center gap-3.5 rounded-xl border px-4 py-4 text-left text-base font-bold transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:text-lg",
                      isCorrectOpt
                        ? "border-success bg-success-subtle text-success"
                        : isWrongSelected
                          ? "border-destructive bg-destructive-subtle text-destructive-text"
                          : isEliminated
                            ? "cursor-not-allowed border-border/50 bg-muted/30 text-muted-foreground/45 line-through"
                            : isSelected
                              ? "border-primary bg-accent text-accent-text"
                              : "cursor-pointer border-border bg-background/70 text-foreground hover:border-primary/50 hover:bg-muted/50"
                    )}
                  >
                    <span
                      className={cn(
                        "flex size-9 shrink-0 items-center justify-center rounded-lg border text-sm font-extrabold",
                        isCorrectOpt
                          ? "border-success/40 bg-surface-elevated text-success"
                          : isWrongSelected
                            ? "border-destructive/40 bg-surface-elevated text-destructive-text"
                            : "border-border bg-surface-elevated text-muted-foreground group-hover:border-primary/40 group-hover:text-foreground"
                      )}
                    >
                      {opt.optionKey}
                    </span>
                    <span className="min-w-0 flex-1 leading-snug">
                      {opt.text}
                    </span>
                    {isCorrectOpt && (
                      <CheckCircle2
                        className="size-6 shrink-0 text-success"
                        aria-hidden="true"
                      />
                    )}
                    {isWrongSelected && (
                      <XCircle
                        className="size-6 shrink-0 text-destructive-text"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                )
              })}
            </div>

            {/* Quiet Lifeline Row (Before Answering Only) */}
            {!isAnswered && (fiftyFiftyLeft > 0 || mnemonicHintLeft > 0) && (
              <div className="flex items-center justify-end gap-2 pt-1">
                {fiftyFiftyLeft > 0 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={eliminatedKeys.length > 0 || loadingHint !== null}
                    onClick={() => void handleUseLifeline("FIFTY_FIFTY")}
                    className="font-bold text-muted-foreground hover:text-foreground"
                  >
                    {loadingHint === "FIFTY_FIFTY" ? (
                      <Spinner data-icon="inline-start" />
                    ) : (
                      <Sparkles data-icon="inline-start" aria-hidden="true" />
                    )}
                    50/50
                  </Button>
                )}
                {mnemonicHintLeft > 0 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={Boolean(activeHintText) || loadingHint !== null}
                    onClick={() => void handleUseLifeline("MNEMONIC")}
                    className="font-bold text-muted-foreground hover:text-foreground"
                  >
                    {loadingHint === "MNEMONIC" ? (
                      <Spinner data-icon="inline-start" />
                    ) : (
                      <Lightbulb data-icon="inline-start" aria-hidden="true" />
                    )}
                    Hint
                  </Button>
                )}
              </div>
            )}

            {/* Instant Clean Learning Feedback */}
            {isAnswered && (
              <div
                className={cn(
                  "flex flex-col gap-3.5 rounded-xl border p-4 sm:p-5",
                  feedback?.isCorrect
                    ? "border-success/35 bg-success-subtle/40"
                    : "border-destructive/30 bg-destructive-subtle/40"
                )}
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p
                    className={cn(
                      "flex items-center gap-2 text-base font-extrabold sm:text-lg",
                      feedback?.isCorrect
                        ? "text-success"
                        : "text-destructive-text"
                    )}
                  >
                    {feedback?.isCorrect ? (
                      <CheckCircle2 className="size-5" aria-hidden="true" />
                    ) : (
                      <XCircle className="size-5" aria-hidden="true" />
                    )}
                    {timedOutCurrent ? (
                      "Time's Up"
                    ) : feedback?.isCorrect ? (
                      <span className="inline-flex items-center gap-2">
                        <span>Correct</span>
                        {combo >= 2 && (
                          <Badge variant="success" className="tabular-nums">
                            {combo}x combo
                          </Badge>
                        )}
                      </span>
                    ) : (
                      `Answer: ${feedback?.correctOptionKey}`
                    )}
                  </p>

                  <Button
                    type="button"
                    disabled={completingRun || startingRescue}
                    onClick={() => void advanceToNextQuestion()}
                    className="h-11 px-6 text-base font-extrabold"
                  >
                    {(completingRun || startingRescue) && (
                      <Spinner data-icon="inline-start" />
                    )}
                    {isOutOfHearts && !rescueUsed && !isLastQuestion
                      ? "Heal Heart"
                      : isLastQuestion || isOutOfHearts
                        ? "Finish"
                        : "Next"}
                    <ArrowRight data-icon="inline-end" aria-hidden="true" />
                  </Button>
                </div>

                {feedback?.explanation && (
                  <p className="text-base leading-relaxed font-medium text-foreground">
                    {feedback.explanation}
                  </p>
                )}

                {feedback?.mnemonic && (
                  <p className="rounded-xl border border-primary/20 bg-surface-elevated px-3.5 py-2.5 text-sm leading-relaxed font-bold text-accent-text">
                    Trick: {feedback.mnemonic}
                  </p>
                )}

                {feedback?.confusionNote && (
                  <p className="rounded-xl border border-warning/30 bg-surface-elevated px-3.5 py-2.5 text-sm leading-relaxed font-bold text-warning">
                    {feedback.confusionTitle ?? "Note"}: {feedback.confusionNote}
                  </p>
                )}
              </div>
            )}
          </section>
        )}
      </div>
    )
  }

  // ============================================================================
  // VIEW 2: CLEAN BOLD RUN SUMMARY
  // ============================================================================
  if (runSummary) {
    const headline = runSummary.bossDefeated
      ? "Topic Conquered!"
      : runSummary.shieldRestored
        ? "Shield Restored!"
        : runSummary.passed
          ? `${STAGE_LABELS[runSummary.stage]} Complete!`
          : "Keep Practicing!"

    return (
      <div className="mx-auto flex w-full max-w-3xl min-w-0 flex-col gap-5">
        <section
          className={cn(CARD_SURFACE_CLASS, "flex flex-col gap-6 p-5 sm:p-7")}
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <span
                className={cn(
                  "flex size-10 shrink-0 items-center justify-center rounded-xl",
                  runSummary.passed
                    ? "bg-success-subtle text-success"
                    : "bg-warning-subtle text-warning"
                )}
              >
                {runSummary.bossDefeated ? (
                  <Crown className="size-5" aria-hidden="true" />
                ) : runSummary.shieldRestored ? (
                  <ShieldCheck className="size-5" aria-hidden="true" />
                ) : (
                  <Trophy className="size-5" aria-hidden="true" />
                )}
              </span>
              <div>
                <p className="text-sm font-bold text-muted-foreground">
                  {runSummary.topicName}
                </p>
                <h2 className="font-display text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
                  {headline}
                </h2>
              </div>
            </div>
            <StarRow count={runSummary.starsEarned} size="md" />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-xl border border-border bg-muted/30 p-4 text-center">
              <p className="font-display text-2xl font-extrabold text-foreground tabular-nums sm:text-3xl">
                {runSummary.accuracyPercent}%
              </p>
              <p className="mt-1 text-sm font-bold text-muted-foreground">
                Accuracy
              </p>
            </div>

            <div className="rounded-xl border border-border bg-muted/30 p-4 text-center">
              <p className="font-display text-2xl font-extrabold text-accent-text tabular-nums sm:text-3xl">
                +{runSummary.xpEarned}
              </p>
              <p className="mt-1 text-sm font-bold text-muted-foreground">XP</p>
            </div>

            <div className="rounded-xl border border-border bg-muted/30 p-4 text-center">
              <p className="font-display text-2xl font-extrabold text-success tabular-nums sm:text-3xl">
                {runSummary.updatedMasteryScore}%
              </p>
              <p className="mt-1 text-sm font-bold text-muted-foreground">
                Mastery
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {runSummary.nextRecommendedStage ? (
              <Button
                type="button"
                onClick={() =>
                  void handleStartStage(
                    runSummary.subjectId,
                    runSummary.topicId,
                    runSummary.nextRecommendedStage!
                  )
                }
                disabled={startingTopicId !== null}
                className="h-11 flex-1 px-6 text-base font-extrabold sm:flex-none"
              >
                <Play data-icon="inline-start" aria-hidden="true" />
                Next: {STAGE_LABELS[runSummary.nextRecommendedStage]}
              </Button>
            ) : (
              <Button
                type="button"
                onClick={() =>
                  void handleStartStage(
                    runSummary.subjectId,
                    runSummary.topicId,
                    runSummary.stage,
                    runSummary.defendShield
                  )
                }
                disabled={startingTopicId !== null}
                className="h-11 flex-1 px-6 text-base font-extrabold sm:flex-none"
              >
                <RotateCcw data-icon="inline-start" aria-hidden="true" />
                Play Again
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              onClick={() => setRunSummary(null)}
              className="h-11 px-5 text-base font-bold"
            >
              Topic Map
            </Button>
          </div>
        </section>

        {/* Clean Answer Review */}
        <section
          className={cn(CARD_SURFACE_CLASS, "flex flex-col gap-3 p-5")}
        >
          <h3 className="font-display text-lg font-extrabold text-foreground">
            Review
          </h3>
          <Separator />
          <div className="flex flex-col gap-3">
            {runSummary.reviewItems.map((item, idx) => (
              <div
                key={item.questionId}
                className={cn(
                  "flex flex-col gap-2 rounded-xl border p-4",
                  item.isCorrect
                    ? "border-border bg-muted/20"
                    : "border-destructive/30 bg-destructive-subtle/30"
                )}
              >
                <div className="flex items-start justify-between gap-3">
                  <p className="text-base leading-snug font-extrabold text-foreground">
                    {idx + 1}. {item.statement}
                  </p>
                  {item.isCorrect ? (
                    <CheckCircle2
                      className="mt-0.5 size-5 shrink-0 text-success"
                      aria-hidden="true"
                    />
                  ) : (
                    <XCircle
                      className="mt-0.5 size-5 shrink-0 text-destructive-text"
                      aria-hidden="true"
                    />
                  )}
                </div>
                <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm font-bold text-muted-foreground">
                  <span>
                    Correct:{" "}
                    <span className="text-success">
                      Option {item.correctOptionKey}
                    </span>
                  </span>
                  {!item.isCorrect && (
                    <span>
                      You picked{" "}
                      <span className="text-destructive-text">
                        {item.selectedOptionKey ?? "None"}
                      </span>
                    </span>
                  )}
                </p>
                {item.explanation && (
                  <p className="text-sm leading-relaxed font-medium text-muted-foreground">
                    {item.explanation}
                  </p>
                )}
              </div>
            ))}
          </div>
        </section>
      </div>
    )
  }

  // ============================================================================
  // LOADING / ERROR STATES
  // ============================================================================
  if (overviewQuery.isLoading) {
    return (
      <div className="flex w-full min-w-0 flex-col gap-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-col gap-2">
            <Skeleton className="h-8 w-44 rounded-full" />
            <Skeleton className="h-4 w-72 rounded-full" />
          </div>
          <div className="flex items-center gap-2">
            <Skeleton className="h-9 w-28 rounded-full" />
            <Skeleton className="h-9 w-24 rounded-full" />
            <Skeleton className="h-9 w-24 rounded-full" />
          </div>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <Skeleton key={idx} className="h-48 rounded-[20px]" />
          ))}
        </div>
      </div>
    )
  }

  if (overviewQuery.isError) {
    return (
      <Alert variant="destructive" className="rounded-[20px]">
        <AlertTitle className="text-base font-extrabold">
          Could not load Subject Quest
        </AlertTitle>
        <AlertDescription className="mt-2 flex flex-wrap items-center justify-between gap-3 text-sm font-semibold">
          <span>
            {overviewQuery.error instanceof ApiError
              ? overviewQuery.error.message
              : "Please try again."}
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void overviewQuery.refetch()}
            className="font-bold"
          >
            <RefreshCw data-icon="inline-start" aria-hidden="true" />
            Retry
          </Button>
        </AlertDescription>
      </Alert>
    )
  }

  // ============================================================================
  // VIEW 3: SUBJECT TOPIC PATH (CLEAN, BOLD, 1 BUTTON PER TOPIC)
  // ============================================================================
  if (activeSubject) {
    const visual = getSubjectVisual(activeSubject.slug || activeSubject.name)
    const SubjectIcon = visual.icon
    const rankMeta = RANK_LABELS[activeSubject.rank]

    return (
      <div className="mx-auto flex w-full max-w-4xl min-w-0 flex-col gap-5">
        <PageHeader
          title={activeSubject.name}
          subtitle={`${activeSubject.conqueredCount}/${activeSubject.topicCount} Topics Mastered`}
          icon={
            <span className="flex size-10 items-center justify-center rounded-xl bg-accent text-accent-text">
              <SubjectIcon className="size-5" aria-hidden="true" />
            </span>
          }
          badge={
            <Badge variant={rankMeta.variant}>{rankMeta.label}</Badge>
          }
          actions={
            <div className="flex items-center gap-2.5">
              <span className="font-display text-2xl font-extrabold text-foreground tabular-nums">
                {activeSubject.masteryPercent}%
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => selectSubject(null)}
              >
                <ArrowLeft data-icon="inline-start" aria-hidden="true" />
                Subjects
              </Button>
              <Button
                type="button"
                variant="outline"
                size="icon-sm"
                onClick={toggleSound}
                aria-label={soundEnabled ? "Mute sounds" : "Enable sounds"}
              >
                {soundEnabled ? (
                  <Volume2 aria-hidden="true" />
                ) : (
                  <VolumeX aria-hidden="true" />
                )}
              </Button>
            </div>
          }
        />

        <Progress
          value={activeSubject.masteryPercent}
          max={100}
          label={`${activeSubject.name} mastery`}
          className="h-2"
        />

        {/* Single Clean Pill Mode Bar */}
        <div
          role="radiogroup"
          aria-label="Select game mode"
          className="inline-flex w-fit max-w-full flex-wrap items-center gap-1 rounded-full border border-border/70 bg-muted/75 p-1"
        >
          {MODE_OPTIONS.map((mode) => {
            const active = selectedMode === mode.id
            return (
              <button
                key={mode.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setSelectedMode(mode.id)}
                className={cn(
                  "cursor-pointer rounded-full px-4 py-1.5 text-xs font-bold transition-colors sm:text-[13px]",
                  active
                    ? "bg-surface-elevated font-extrabold text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                {mode.label}
              </button>
            )
          })}
        </div>

        {/* Clean Single-Action Topic Path */}
        {topics.length === 0 ? (
          <EmptyState
            className={cn(CARD_SURFACE_CLASS, "border-dashed")}
            title="No topics yet"
            description="Topics will appear here once published."
            action={
              <Button
                type="button"
                variant="outline"
                onClick={() => selectSubject(null)}
                className="font-bold"
              >
                All Subjects
              </Button>
            }
          />
        ) : (
          <ol className="flex flex-col gap-3">
            {topics.map((topic: QuestTopicNode, idx: number) => {
              const isLocked = topic.status === "LOCKED"
              const isConquered = topic.status === "CONQUERED"
              const isShieldWeak = topic.status === "SHIELD_WEAK"

              const effectiveDefend =
                selectedMode === "AUTO" && isShieldWeak
              const effectiveStage: QuestStageId = isLocked
                ? "LEARN"
                : selectedMode === "AUTO"
                  ? effectiveDefend
                    ? "BLITZ"
                    : topic.recommendedStage
                  : selectedMode

              const actionLabel = effectiveDefend
                ? "Defend"
                : isLocked
                  ? "Learn"
                  : STAGE_LABELS[effectiveStage]

              const isStarting = startingTopicId === topic.id

              return (
                <li
                  key={topic.id}
                  className={cn(
                    CARD_SURFACE_CLASS,
                    "flex flex-col gap-4 p-4 transition-colors sm:flex-row sm:items-center sm:justify-between sm:p-5",
                    isShieldWeak
                      ? "border-warning/45"
                      : isConquered
                        ? "border-success/35"
                        : "hover:border-primary/35"
                  )}
                >
                  <div className="flex min-w-0 items-center gap-4">
                    <span
                      className={cn(
                        "flex size-10 shrink-0 items-center justify-center rounded-xl text-sm font-extrabold tabular-nums",
                        isConquered
                          ? "bg-success-subtle text-success"
                          : isShieldWeak
                            ? "bg-warning-subtle text-warning"
                            : isLocked
                              ? "bg-muted text-muted-foreground"
                              : "bg-accent text-accent-text"
                      )}
                    >
                      {isConquered ? (
                        <ShieldCheck className="size-5" aria-hidden="true" />
                      ) : isShieldWeak ? (
                        <ShieldAlert className="size-5" aria-hidden="true" />
                      ) : isLocked ? (
                        <Lock className="size-5" aria-hidden="true" />
                      ) : (
                        idx + 1
                      )}
                    </span>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <h2 className="truncate font-display text-base font-extrabold tracking-tight text-foreground sm:text-lg">
                          {topic.name}
                        </h2>
                        <StarRow count={topic.stars} />
                      </div>

                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-bold text-muted-foreground tabular-nums sm:text-sm">
                        <span className="text-foreground">
                          {topic.masteryScore}%
                        </span>
                        <span>{topic.questionCount} Qs</span>
                        {isShieldWeak && (
                          <span className="text-warning">
                            {topic.dueCount} due
                          </span>
                        )}
                        {isLocked && topic.prerequisiteNames.length > 0 && (
                          <span>After {topic.prerequisiteNames[0]}</span>
                        )}
                      </div>
                    </div>
                  </div>

                  <Button
                    type="button"
                    variant={
                      effectiveDefend
                        ? "warning"
                        : isLocked || isConquered
                          ? "outline"
                          : "default"
                    }
                    disabled={
                      startingTopicId !== null || topic.questionCount === 0
                    }
                    onClick={() =>
                      void handleStartStage(
                        activeSubject.id,
                        topic.id,
                        effectiveStage,
                        effectiveDefend
                      )
                    }
                    className="shrink-0 px-5 font-extrabold sm:min-w-32"
                  >
                    {isStarting ? (
                      <Spinner data-icon="inline-start" />
                    ) : effectiveStage === "BOSS" ? (
                      <Swords data-icon="inline-start" aria-hidden="true" />
                    ) : (
                      <Play data-icon="inline-start" aria-hidden="true" />
                    )}
                    {actionLabel}
                  </Button>
                </li>
              )
            })}
          </ol>
        )}
      </div>
    )
  }

  // ============================================================================
  // VIEW 4: ULTRA-CLEAN SUBJECT HUB (MATCHING 08.PNG)
  // ============================================================================
  const firstWeakSubject = subjects.find((s) => s.shieldWeakCount > 0)
  const unfinishedSubjects = [...subjects]
    .filter((s) => s.conqueredCount < s.topicCount)
    .sort((a, b) => a.masteryPercent - b.masteryPercent)
  const dailyQuestSubject =
    unfinishedSubjects[0] ?? firstWeakSubject ?? subjects[0] ?? null
  const remainingXpRuns = summary
    ? Math.max(0, summary.dailyXpCapRuns - summary.dailyRunsUsed)
    : null
  const xpRunsPct =
    summary && summary.dailyXpCapRuns > 0
      ? Math.min(
          100,
          Math.round((summary.dailyRunsUsed / summary.dailyXpCapRuns) * 100)
        )
      : 0

  return (
    <div className="flex w-full min-w-0 flex-col gap-5">
      <PageHeader
        title="Subject Quest"
        subtitle="Choose a subject, protect your hearts, and unlock mastery levels."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {summary && (
              <>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-destructive-subtle px-3.5 py-1.5 text-xs font-extrabold text-destructive-text tabular-nums">
                  <Heart className="size-3.5 fill-current" aria-hidden="true" />
                  {remainingXpRuns} / {summary.dailyXpCapRuns} XP Runs
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-warning-subtle px-3.5 py-1.5 text-xs font-extrabold text-warning tabular-nums">
                  <Flame className="size-3.5" aria-hidden="true" />
                  {summary.streakDays}d Streak
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-accent px-3.5 py-1.5 text-xs font-extrabold text-accent-text tabular-nums">
                  <Star className="size-3.5 fill-current" aria-hidden="true" />
                  {summary.totalXp.toLocaleString()} XP
                </span>
              </>
            )}
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              onClick={toggleSound}
              aria-label={soundEnabled ? "Mute sounds" : "Enable sounds"}
              className="rounded-full"
            >
              {soundEnabled ? (
                <Volume2 aria-hidden="true" />
              ) : (
                <VolumeX aria-hidden="true" />
              )}
            </Button>
          </div>
        }
      />

      {summary && dailyQuestSubject && (
        <section
          aria-label="Daily quest"
          className="flex flex-col gap-3.5 rounded-[20px] border border-primary/40 bg-accent/15 p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-5"
        >
          <div className="flex min-w-0 flex-1 items-center gap-3.5">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-warning-subtle text-warning">
              <Trophy className="size-5" aria-hidden="true" />
            </span>
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <Badge
                  variant="warning"
                  className="px-2 py-0 text-[10px] font-extrabold tracking-wide uppercase"
                >
                  Daily Quest
                </Badge>
                <h2 className="truncate font-display text-base font-extrabold tracking-tight text-foreground sm:text-lg">
                  {dailyQuestSubject.shieldWeakCount > 0
                    ? `Defend ${dailyQuestSubject.name} shield today`
                    : dailyQuestSubject.conqueredCount <
                        dailyQuestSubject.topicCount
                      ? `Complete 1 ${dailyQuestSubject.name} level today`
                      : `Practice ${dailyQuestSubject.name} to stay sharp`}
                </h2>
              </div>
              <div className="flex items-center gap-3">
                <Progress
                  value={xpRunsPct}
                  max={100}
                  label="Daily XP runs progress"
                  className="h-2 max-w-2xl flex-1"
                  indicatorClassName="bg-warning"
                />
                <span className="shrink-0 text-xs font-bold text-muted-foreground tabular-nums">
                  {summary.dailyRunsUsed} / {summary.dailyXpCapRuns} runs
                </span>
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <Badge
              variant={remainingXpRuns === 0 ? "outline" : "success"}
              className="tabular-nums"
            >
              {remainingXpRuns === 0
                ? "Cap reached"
                : `${remainingXpRuns} left`}
            </Badge>
            <Button
              type="button"
              size="sm"
              className="font-bold"
              onClick={() => selectSubject(dailyQuestSubject.id)}
            >
              <Play data-icon="inline-start" aria-hidden="true" />
              Continue
            </Button>
          </div>
        </section>
      )}

      {/* Search Bar & Mastery Count (shown cleanly when needed) */}
      {(subjects.length > 4 || summary) && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          {summary && (
            <p className="text-xs font-bold text-muted-foreground tabular-nums sm:text-sm">
              {summary.conqueredTopics}/{summary.totalTopics} Topics Mastered
            </p>
          )}
          {subjects.length > 4 && (
            <div className="w-full sm:w-64">
              <FilterSearchInput
                value={subjectSearch}
                onChange={setSubjectSearch}
                placeholder="Search subject..."
                ariaLabel="Search subject"
                className="rounded-xl"
              />
            </div>
          )}
        </div>
      )}

      {/* Shield Defense Alert (Only When Needed) */}
      {firstWeakSubject && summary && summary.dueShields > 0 && (
        <button
          type="button"
          onClick={() => selectSubject(firstWeakSubject.id)}
          className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-[20px] border border-warning/35 bg-warning-subtle/50 px-5 py-3.5 text-left transition-colors hover:bg-warning-subtle/75"
        >
          <span className="flex items-center gap-2.5 text-sm font-extrabold text-warning sm:text-base">
            <ShieldAlert className="size-5 shrink-0" aria-hidden="true" />
            Defend {summary.dueShields}{" "}
            {summary.dueShields === 1 ? "Shield" : "Shields"}
          </span>
          <ArrowRight className="size-5 text-warning" aria-hidden="true" />
        </button>
      )}

      {/* Clean Clickable Subject Cards (3-column v3 grid) */}
      {filteredSubjects.length === 0 ? (
        <EmptyState
          className={cn(CARD_SURFACE_CLASS, "border-dashed")}
          title="No subjects found"
          description="Try another search term or switch category."
          action={
            subjectSearch ? (
              <Button
                type="button"
                variant="outline"
                onClick={() => setSubjectSearch("")}
                className="font-bold"
              >
                Clear Search
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filteredSubjects.map((subject: QuestSubjectCard, idx: number) => {
            const visual = getSubjectVisual(subject.slug || subject.name)
            const SubjectIcon = visual.icon
            const rankMeta = RANK_LABELS[subject.rank]
            const tone = V3_QUEST_TONES[idx % V3_QUEST_TONES.length]!
            const isFeatured =
              idx === 0 || subject.shieldWeakCount > 0

            return (
              <article
                key={subject.id}
                className={cn(
                  CARD_SURFACE_CLASS,
                  CARD_INTERACTIVE_CLASS,
                  "flex min-w-0 flex-col justify-between gap-4 p-5"
                )}
              >
                <div className="flex flex-col gap-3.5">
                  <div className="flex items-start justify-between gap-3">
                    <span
                      className={cn(
                        "flex size-10 shrink-0 items-center justify-center rounded-xl",
                        tone.iconClass
                      )}
                      style={{
                        backgroundColor: `color-mix(in oklch, ${tone.chartVar} 14%, transparent)`,
                      }}
                    >
                      <SubjectIcon className="size-5" aria-hidden="true" />
                    </span>
                    <Badge variant={tone.badgeVariant}>
                      <Star className="size-3" aria-hidden="true" />
                      {rankMeta.label}
                    </Badge>
                  </div>

                  <div className="min-w-0">
                    <h2 className="truncate font-display text-lg font-extrabold tracking-tight text-foreground">
                      {subject.name}
                    </h2>
                    <p className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs font-semibold text-muted-foreground tabular-nums">
                      <span>
                        {subject.conqueredCount}/{subject.topicCount} Topics
                      </span>
                      <span>{subject.masteryPercent}% mastery</span>
                      {subject.shieldWeakCount > 0 && (
                        <span className="font-bold text-warning">
                          {subject.shieldWeakCount} due
                        </span>
                      )}
                    </p>
                  </div>
                </div>

                <div className="mt-auto flex flex-col gap-3.5">
                  <div className="flex items-center gap-3">
                    <Progress
                      value={subject.masteryPercent}
                      max={100}
                      label={`${subject.name} mastery`}
                      className="h-2 flex-1"
                      indicatorClassName={tone.barClass}
                    />
                    <span
                      className={cn(
                        "shrink-0 text-xs font-extrabold tabular-nums",
                        tone.iconClass
                      )}
                    >
                      {subject.masteryPercent}%
                    </span>
                  </div>
                  <Button
                    type="button"
                    variant={isFeatured ? "default" : "outline"}
                    onClick={() => selectSubject(subject.id)}
                    className={cn(
                      "w-full font-bold",
                      !isFeatured &&
                        "border-border/70 bg-muted/70 text-foreground hover:border-primary/40 hover:bg-muted"
                    )}
                  >
                    <Play data-icon="inline-start" aria-hidden="true" />
                    Play Level
                  </Button>
                </div>
              </article>
            )
          })}
        </div>
      )}
    </div>
  )
}
