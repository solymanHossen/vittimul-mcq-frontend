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
        <div className={cn(CARD_SURFACE_CLASS, "flex flex-col gap-3 p-4")} >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <Button
                type="button"
                variant="outline"
                size="icon-sm"
                aria-label="Exit stage"
                onClick={() => {
                  setActiveRun(null)
                  setRescueState(null)
                }}
                className="size-9 rounded-md"
              >
                <ArrowLeft className="size-4" aria-hidden="true" />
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
                  className="gap-1 px-2.5 py-1 text-sm font-extrabold tabular-nums"
                >
                  <Flame className="size-4" aria-hidden="true" />
                  {isFever ? `${combo}x FEVER` : `${combo}x`}
                </Badge>
              )}

              {activeRun.maxHearts !== null && hearts !== null && (
                <div
                  className="inline-flex items-center gap-1 rounded-md border border-border bg-muted/40 px-2.5 py-1.5"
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
                  className="gap-1 px-2.5 py-1 text-sm font-extrabold tabular-nums"
                >
                  <Clock className="size-4" aria-hidden="true" />
                  {secondsLeft}s
                </Badge>
              )}

              <Button
                type="button"
                variant="outline"
                size="icon-sm"
                onClick={toggleSound}
                aria-label={soundEnabled ? "Mute sounds" : "Enable sounds"}
                className="size-9 rounded-md"
              >
                {soundEnabled ? (
                  <Volume2 className="size-4" aria-hidden="true" />
                ) : (
                  <VolumeX className="size-4" aria-hidden="true" />
                )}
              </Button>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Progress
              value={progressPercent}
              max={100}
              label="Stage progress"
              className="h-2.5 flex-1"
            />
            <span className="shrink-0 text-sm font-extrabold text-foreground tabular-nums">
              {currentIndex + 1}/{totalQuestions}
            </span>
          </div>
        </div>

        {/* Boss HP Bar */}
        {activeRun.bossMaxHp !== null && bossHp !== null && (
          <div className="flex flex-col gap-2 rounded-lg border border-destructive/30 bg-destructive-subtle/40 px-4 py-3.5">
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
              className="h-3"
            />
          </div>
        )}

        {/* Mistake Rescue Panel */}
        {rescueState ? (
          <section
            aria-label="Mistake Rescue"
            className={cn(
              CARD_SURFACE_CLASS,
              "flex flex-col gap-5 border-warning/40 p-4"
            )}
          >
            <div className="flex items-center gap-3">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-md bg-warning-subtle text-warning">
                <HeartCrack className="size-6" aria-hidden="true" />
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
                    className="flex flex-col gap-3 rounded-md border border-border bg-muted/25 p-4"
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
                              "flex items-center gap-3 rounded-md border px-3.5 py-3 text-left text-base font-bold transition-colors",
                              isCorrectOpt
                                ? "border-success bg-success-subtle text-success"
                                : isWrongPicked
                                  ? "border-destructive bg-destructive-subtle text-destructive-text"
                                  : isPicked
                                    ? "border-primary bg-accent text-accent-text"
                                    : "border-border bg-surface-elevated text-foreground hover:border-primary/40"
                            )}
                          >
                            <span className="flex size-7 shrink-0 items-center justify-center rounded-sm border border-current/25 text-xs font-extrabold">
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
                  className="h-11 rounded-md px-6 text-base font-extrabold"
                >
                  {rescueState.result.healed ? "Continue" : "See Results"}
                  <ArrowRight className="size-4" aria-hidden="true" />
                </Button>
              </div>
            ) : (
              <div className="flex items-center justify-end gap-2.5">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => void finishRun(activeRun, recordedAnswers)}
                  className="h-10 rounded-md px-4 text-sm font-bold"
                >
                  End Run
                </Button>
                <Button
                  type="button"
                  disabled={rescueState.verifying}
                  onClick={() => void handleVerifyRescue()}
                  className="h-10 rounded-md px-5 text-sm font-extrabold"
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
            className={cn(CARD_SURFACE_CLASS, "flex flex-col gap-5 p-4 sm:p-7")}
          >
            {currentQuestion.isConfusionTrap && (
              <div>
                <Badge
                  variant="warning"
                  className="gap-1.5 px-2.5 py-1 text-xs font-extrabold"
                >
                  <AlertTriangle className="size-3.5" aria-hidden="true" />
                  Trap Question
                </Badge>
              </div>
            )}

            <h2 className="font-display text-xl leading-snug font-extrabold tracking-tight text-foreground sm:text-2xl">
              {currentQuestion.statement}
            </h2>

            {activeHintText && !isAnswered && (
              <div className="flex items-start gap-2.5 rounded-md border border-primary/25 bg-accent/50 px-4 py-3 text-sm leading-relaxed font-bold text-accent-text">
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
                      "group flex w-full items-center gap-3.5 rounded-md border px-4 py-4 text-left text-base font-bold transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:text-lg",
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
                        "flex size-9 shrink-0 items-center justify-center rounded-sm border text-sm font-extrabold",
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
                    className="h-9 gap-1.5 rounded-md px-3 text-sm font-bold text-muted-foreground hover:text-foreground"
                  >
                    {loadingHint === "FIFTY_FIFTY" ? (
                      <Spinner />
                    ) : (
                      <Sparkles className="size-4" aria-hidden="true" />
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
                    className="h-9 gap-1.5 rounded-md px-3 text-sm font-bold text-muted-foreground hover:text-foreground"
                  >
                    {loadingHint === "MNEMONIC" ? (
                      <Spinner />
                    ) : (
                      <Lightbulb className="size-4" aria-hidden="true" />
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
                  "flex flex-col gap-3.5 rounded-md border p-4 sm:p-5",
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
                    {timedOutCurrent
                      ? "Time's Up"
                      : feedback?.isCorrect
                        ? combo >= 2
                          ? `Correct · ${combo}x`
                          : "Correct"
                        : `Answer: ${feedback?.correctOptionKey}`}
                  </p>

                  <Button
                    type="button"
                    disabled={completingRun || startingRescue}
                    onClick={() => void advanceToNextQuestion()}
                    className="h-11 rounded-md px-6 text-base font-extrabold"
                  >
                    {(completingRun || startingRescue) && (
                      <Spinner data-icon="inline-start" />
                    )}
                    {isOutOfHearts && !rescueUsed && !isLastQuestion
                      ? "Heal Heart"
                      : isLastQuestion || isOutOfHearts
                        ? "Finish"
                        : "Next"}
                    <ArrowRight className="size-4" aria-hidden="true" />
                  </Button>
                </div>

                {feedback?.explanation && (
                  <p className="text-base leading-relaxed font-medium text-foreground">
                    {feedback.explanation}
                  </p>
                )}

                {feedback?.mnemonic && (
                  <p className="rounded-md border border-primary/20 bg-surface-elevated px-3.5 py-2.5 text-sm leading-relaxed font-bold text-accent-text">
                    Trick: {feedback.mnemonic}
                  </p>
                )}

                {feedback?.confusionNote && (
                  <p className="rounded-md border border-warning/30 bg-surface-elevated px-3.5 py-2.5 text-sm leading-relaxed font-bold text-warning">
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
          className={cn(CARD_SURFACE_CLASS, "flex flex-col gap-6 p-4 sm:p-7")}
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <span
                className={cn(
                  "flex size-12 shrink-0 items-center justify-center rounded-md",
                  runSummary.passed
                    ? "bg-success-subtle text-success"
                    : "bg-warning-subtle text-warning"
                )}
              >
                {runSummary.bossDefeated ? (
                  <Crown className="size-6" aria-hidden="true" />
                ) : runSummary.shieldRestored ? (
                  <ShieldCheck className="size-6" aria-hidden="true" />
                ) : (
                  <Trophy className="size-6" aria-hidden="true" />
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
            <div className="rounded-md border border-border bg-muted/30 p-4 text-center">
              <p className="font-display text-2xl font-extrabold text-foreground tabular-nums sm:text-3xl">
                {runSummary.accuracyPercent}%
              </p>
              <p className="mt-1 text-sm font-bold text-muted-foreground">
                Accuracy
              </p>
            </div>

            <div className="rounded-md border border-border bg-muted/30 p-4 text-center">
              <p className="font-display text-2xl font-extrabold text-accent-text tabular-nums sm:text-3xl">
                +{runSummary.xpEarned}
              </p>
              <p className="mt-1 text-sm font-bold text-muted-foreground">XP</p>
            </div>

            <div className="rounded-md border border-border bg-muted/30 p-4 text-center">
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
                className="h-11 flex-1 rounded-md px-6 text-base font-extrabold sm:flex-none"
              >
                <Play className="size-4" aria-hidden="true" />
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
                className="h-11 flex-1 rounded-md px-6 text-base font-extrabold sm:flex-none"
              >
                <RotateCcw className="size-4" aria-hidden="true" />
                Play Again
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              onClick={() => setRunSummary(null)}
              className="h-11 rounded-md px-5 text-base font-bold"
            >
              Topic Map
            </Button>
          </div>
        </section>

        {/* Clean Answer Review */}
        <section
          className={cn(CARD_SURFACE_CLASS, "flex flex-col gap-3 p-4 sm:p-5")}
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
                  "flex flex-col gap-2 rounded-md border p-4",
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
                <p className="text-sm font-bold text-muted-foreground">
                  Correct:{" "}
                  <span className="text-success">
                    Option {item.correctOptionKey}
                  </span>
                  {!item.isCorrect && (
                    <>
                      {" "}
                      · You picked{" "}
                      <span className="text-destructive-text">
                        {item.selectedOptionKey ?? "None"}
                      </span>
                    </>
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
        <Skeleton className="h-14 w-64 rounded-lg" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Skeleton className="h-40 rounded-lg" />
          <Skeleton className="h-40 rounded-lg" />
          <Skeleton className="h-40 rounded-lg" />
        </div>
      </div>
    )
  }

  if (overviewQuery.isError) {
    return (
      <Alert variant="destructive" className="rounded-lg">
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
            className="rounded-md font-bold"
          >
            <RefreshCw className="size-4" aria-hidden="true" />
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
        {/* Clean Bold Subject Header */}
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <Button
                type="button"
                variant="outline"
                size="icon-sm"
                aria-label="Back to subjects"
                onClick={() => selectSubject(null)}
                className="size-10 rounded-md"
              >
                <ArrowLeft className="size-4" aria-hidden="true" />
              </Button>
              <span
                className={cn(
                  "flex size-11 shrink-0 items-center justify-center rounded-md",
                  visual.iconToneClass
                )}
              >
                <SubjectIcon className="size-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="truncate font-display text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
                    {activeSubject.name}
                  </h1>
                  <Badge variant={rankMeta.variant} className="text-xs font-extrabold">
                    {rankMeta.label}
                  </Badge>
                </div>
                <p className="text-sm font-bold text-muted-foreground tabular-nums">
                  {activeSubject.conqueredCount}/{activeSubject.topicCount}{" "}
                  Topics Mastered
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <span className="font-display text-2xl font-extrabold text-foreground tabular-nums">
                {activeSubject.masteryPercent}%
              </span>
              <Button
                type="button"
                variant="outline"
                size="icon-sm"
                onClick={toggleSound}
                aria-label={soundEnabled ? "Mute sounds" : "Enable sounds"}
                className="size-10 rounded-md"
              >
                {soundEnabled ? (
                  <Volume2 className="size-4" aria-hidden="true" />
                ) : (
                  <VolumeX className="size-4" aria-hidden="true" />
                )}
              </Button>
            </div>
          </div>

          <Progress
            value={activeSubject.masteryPercent}
            max={100}
            label={`${activeSubject.name} mastery`}
            className="h-2.5"
          />

          {/* Single Clean Mode Bar */}
          <div
            role="radiogroup"
            aria-label="Select game mode"
            className="inline-flex w-fit max-w-full flex-wrap items-center gap-1 rounded-lg border border-border bg-muted/50 p-1"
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
                    "cursor-pointer rounded-md px-3.5 py-1.5 text-sm font-extrabold transition-colors",
                    active
                      ? "bg-surface-elevated text-foreground shadow-2xs"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  {mode.label}
                </button>
              )
            })}
          </div>
        </div>

        {/* Clean Single-Action Topic Path */}
        {topics.length === 0 ? (
          <EmptyState
            title="No topics yet"
            description="Topics will appear here once published."
            action={
              <Button
                type="button"
                variant="outline"
                onClick={() => selectSubject(null)}
                className="rounded-md font-bold"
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
                    "flex flex-col gap-4 rounded-lg border bg-surface-elevated p-4 shadow-2xs transition-colors sm:flex-row sm:items-center sm:justify-between sm:p-5",
                    isShieldWeak
                      ? "border-warning/45"
                      : isConquered
                        ? "border-success/35"
                        : "border-border hover:border-primary/40"
                  )}
                >
                  <div className="flex min-w-0 items-center gap-4">
                    <span
                      className={cn(
                        "flex size-11 shrink-0 items-center justify-center rounded-md text-base font-extrabold tabular-nums",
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
                        <h2 className="truncate font-display text-lg font-extrabold tracking-tight text-foreground">
                          {topic.name}
                        </h2>
                        <StarRow count={topic.stars} />
                      </div>

                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm font-bold text-muted-foreground tabular-nums">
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
                    className="h-10 shrink-0 rounded-md px-5 text-sm font-extrabold sm:min-w-32"
                  >
                    {isStarting ? (
                      <Spinner data-icon="inline-start" />
                    ) : effectiveStage === "BOSS" ? (
                      <Swords className="size-4" aria-hidden="true" />
                    ) : (
                      <Play className="size-4" aria-hidden="true" />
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
  // VIEW 4: ULTRA-CLEAN SUBJECT HUB
  // ============================================================================
  const firstWeakSubject = subjects.find((s) => s.shieldWeakCount > 0)

  return (
    <div className="flex w-full min-w-0 flex-col gap-5">
      {/* Bold Minimal Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
            Choose a Subject
          </h1>
          {summary && (
            <p className="mt-1 text-sm font-bold text-muted-foreground tabular-nums">
              {summary.conqueredTopics}/{summary.totalTopics} Topics Mastered
            </p>
          )}
        </div>

        <div className="flex items-center gap-2">
          {subjects.length > 4 && (
            <div className="w-52 sm:w-64">
              <FilterSearchInput
                value={subjectSearch}
                onChange={setSubjectSearch}
                placeholder="Search subject..."
                ariaLabel="Search subject"
              />
            </div>
          )}
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            onClick={toggleSound}
            aria-label={soundEnabled ? "Mute sounds" : "Enable sounds"}
            className="size-10 rounded-md"
          >
            {soundEnabled ? (
              <Volume2 className="size-4" aria-hidden="true" />
            ) : (
              <VolumeX className="size-4" aria-hidden="true" />
            )}
          </Button>
        </div>
      </div>

      {/* Shield Defense Alert (Only When Needed) */}
      {firstWeakSubject && summary && summary.dueShields > 0 && (
        <button
          type="button"
          onClick={() => selectSubject(firstWeakSubject.id)}
          className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-lg border border-warning/40 bg-warning-subtle/40 px-4 py-3.5 text-left transition-colors hover:bg-warning-subtle/60"
        >
          <span className="flex items-center gap-2.5 text-base font-extrabold text-warning">
            <ShieldAlert className="size-5 shrink-0" aria-hidden="true" />
            Defend {summary.dueShields}{" "}
            {summary.dueShields === 1 ? "Shield" : "Shields"}
          </span>
          <ArrowRight className="size-5 text-warning" aria-hidden="true" />
        </button>
      )}

      {/* Clean Clickable Subject Cards */}
      {filteredSubjects.length === 0 ? (
        <EmptyState
          title="No subjects found"
          description="Try another search term or switch category."
          action={
            subjectSearch ? (
              <Button
                type="button"
                variant="outline"
                onClick={() => setSubjectSearch("")}
                className="rounded-md font-bold"
              >
                Clear Search
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filteredSubjects.map((subject: QuestSubjectCard) => {
            const visual = getSubjectVisual(subject.slug || subject.name)
            const SubjectIcon = visual.icon
            const rankMeta = RANK_LABELS[subject.rank]

            return (
              <button
                key={subject.id}
                type="button"
                onClick={() => selectSubject(subject.id)}
                className={cn(
                  CARD_SURFACE_CLASS,
                  CARD_INTERACTIVE_CLASS,
                  "group flex w-full cursor-pointer flex-col justify-between gap-5 p-4 text-left transition-colors hover:bg-muted/20 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:p-5"
                )}
              >
                <div className="flex items-start justify-between gap-3">
                  <span
                    className={cn(
                      "flex size-12 shrink-0 items-center justify-center rounded-md",
                      visual.iconToneClass
                    )}
                  >
                    <SubjectIcon className="size-6" aria-hidden="true" />
                  </span>
                  <Badge
                    variant={rankMeta.variant}
                    className="px-2.5 py-0.5 text-xs font-extrabold"
                  >
                    {rankMeta.label}
                  </Badge>
                </div>

                <div className="min-w-0">
                  <h2 className="truncate font-display text-lg font-extrabold tracking-tight text-foreground sm:text-xl">
                    {subject.name}
                  </h2>
                  <p className="mt-1 text-sm font-bold text-muted-foreground tabular-nums">
                    {subject.conqueredCount}/{subject.topicCount} Topics
                    {subject.shieldWeakCount > 0 && (
                      <span className="ml-2 text-warning">
                        · {subject.shieldWeakCount} due
                      </span>
                    )}
                  </p>
                </div>

                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <span className="font-display text-xl font-extrabold text-foreground tabular-nums">
                      {subject.masteryPercent}%
                    </span>
                    <ArrowRight
                      className="size-5 text-muted-foreground transition-transform duration-150 group-hover:translate-x-1 group-hover:text-foreground"
                      aria-hidden="true"
                    />
                  </div>
                  <Progress
                    value={subject.masteryPercent}
                    max={100}
                    label={`${subject.name} mastery`}
                    className="h-2.5"
                  />
                </div>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
