"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import { useQueryClient } from "@tanstack/react-query"
import api, { ApiError } from "@/lib/api"
import { queryKeys } from "@/lib/query-client"
import { cn } from "@/lib/utils"
import { CategoryBrandIcon } from "@/lib/category-icons"
import { useQuestionBookmarks } from "@/hooks/use-question-bookmarks"
import { FavoriteQuestionButton } from "@/components/platform/favorite-question-button"
import { AddToDeckButton } from "@/components/platform/add-to-deck-button"
import { YouTubeLessonPlayer } from "@/components/platform/youtube-lesson-player"
import {
  AskAiQuestionButton,
  PlayQuestionAudioButton,
  PrintableOmrDialog,
  QuestionAnalyticsButton,
  ReadingComfortPopover,
  ReportQuestionButton,
} from "@/components/platform/question-tools"
import {
  AudioStudyPlayer,
  type AudioQuestionItem,
} from "@/components/platform/audio-study-player"
import {
  formatOptionKeyLabel,
  formatQuestionNumber,
  readingFontClass,
  readingSurfaceClass,
} from "@/lib/bangla"
import { useWorkspaceStore } from "@/stores/use-workspace-store"
import { SafeRichText } from "@/components/ui/safe-rich-text"
import { formatCentiMarks, recordOptionSelection } from "@/lib/engine/scoring"
import { formatResultCountdown } from "@/lib/live-exam-policy"
import type {
  ExamAttempt,
  ExamMeritList,
  ExamModeType,
  ExamVideoGateInfo,
  GradedAttemptQuestion,
  LiveAttemptQuestion,
  OptionKey,
  QuestionCrowdStats,
  SealedAttemptReceipt,
  SubjectMarkSheetRow,
  UserVideoProgressSummary,
} from "@/types/domain"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { PageHeader } from "@/components/ui/page-header"
import {
  FilterField,
  FilterPopover,
  FilterSearchInput,
  FilterSegmentGroup,
  FilterToolbar,
  type ActiveFilterChip,
  type FilterSegmentOption,
} from "@/components/ui/filter-toolbar"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { Progress } from "@/components/ui/progress"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { Switch } from "@/components/ui/switch"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  ArrowLeft,
  ArrowRight,
  Bell,
  Check,
  CheckCircle2,
  Clock,
  Database,
  FileText,
  FilterX,
  Lock,
  Maximize2,
  Minimize2,
  PlayCircle,
  Printer,
  RefreshCw,
  ShieldCheck,
  SlidersHorizontal,
  Target,
  Timer,
  Trophy,
  Unlock,
  Users,
  X,
} from "lucide-react"

interface StartAttemptResponse {
  attempt: {
    id: string
    examId: string
    examTitle: string
    examMode?: ExamModeType
    durationMin: number
    marksPerCorrectCenti: number
    negativeMarkCenti: number
    expiresAtMs: number
    questions: LiveAttemptQuestion[]
  }
}

interface ReviewOptionItem {
  optionKey: string
  label: string
  isCorrect: boolean
}

interface ReviewQuestionItem extends GradedAttemptQuestion {
  statement?: string
  explanation?: string
  subjectName?: string
  options?: ReviewOptionItem[]
  crowdStats?: QuestionCrowdStats
}

interface PublishedSubmitResponse {
  resultPublished?: true
  resultReleaseAtMs?: number | null
  participantCount?: number
  attempt: ExamAttempt & {
    subjectMarkSheet?: SubjectMarkSheetRow[]
    gradedQuestions?: GradedAttemptQuestion[]
    review?: ReviewQuestionItem[]
  }
  meritList?: ExamMeritList | null
  explanations?: Record<
    string,
    {
      statement: string
      explanation: string
      correctOptionKey: string
      options?: ReviewOptionItem[]
    }
  >
}

interface SealedSubmitResponse {
  resultPublished: false
  resultReleaseAtMs: number
  participantCount: number
  attempt: SealedAttemptReceipt
  meritList?: null
  explanations?: Record<string, never>
}

export type SubmitAttemptResponse =
  | PublishedSubmitResponse
  | SealedSubmitResponse

type ResultFilter = "ALL" | "CORRECT" | "WRONG" | "SKIPPED"
type LiveQuestionFilter = "ALL" | "UNANSWERED" | "ANSWERED" | "SAVED"

const LIVE_FILTER_LABELS: Record<LiveQuestionFilter, string> = {
  ALL: "All",
  UNANSWERED: "Unanswered",
  ANSWERED: "Answered",
  SAVED: "Saved",
}

export function ExamRoomClient({
  examId,
  challengeId,
  initialExamMode = "IN_APP",
  examCategory,
  initialVideoGate = null,
  initialResult = null,
}: {
  examId: string
  challengeId?: string
  initialExamMode?: ExamModeType
  examCategory?: {
    name: string
    code: string
    brandColor: string
    brandIcon: string
  }
  initialVideoGate?: ExamVideoGateInfo | null
  initialResult?: SubmitAttemptResponse | null
}) {
  const queryClient = useQueryClient()
  const optionLabelStyle = useWorkspaceStore((s) => s.optionLabelStyle)
  const readingTheme = useWorkspaceStore((s) => s.readingTheme)
  const readingFontScale = useWorkspaceStore((s) => s.readingFontScale)
  const [selectedExamMode, setSelectedExamMode] =
    useState<ExamModeType>(initialExamMode)
  const [marksPerCorrectCenti, setMarksPerCorrectCenti] = useState<number>(
    initialVideoGate?.marksPerCorrectCenti ?? 100
  )
  const [negativeMarkCenti, setNegativeMarkCenti] = useState<number>(
    initialVideoGate?.negativeMarkCenti ?? 50
  )
  const [markingBannerDismissed, setMarkingBannerDismissed] = useState(false)
  const [omrSheetOpen, setOmrSheetOpen] = useState(false)
  const [audioQueue, setAudioQueue] = useState<AudioQuestionItem[] | null>(null)
  const [audioStartIndex, setAudioStartIndex] = useState(0)
  const [videoGate, setVideoGate] = useState<ExamVideoGateInfo | null>(
    initialVideoGate
  )
  const shouldShowPreExamVideo = Boolean(
    !initialResult &&
      initialVideoGate?.videoLesson &&
      !initialVideoGate.hasActiveAttempt
  )
  const [examLaunched, setExamLaunched] = useState(
    !shouldShowPreExamVideo && !initialResult
  )
  const [startingFromGate, setStartingFromGate] = useState(false)
  const [rewatchDialogOpen, setRewatchDialogOpen] = useState(false)
  const [checkingResult, setCheckingResult] = useState(false)
  const [releaseNowMs, setReleaseNowMs] = useState<number | null>(null)

  const [attemptId, setAttemptId] = useState<string | null>(
    initialResult?.attempt.id ?? null
  )
  const [expiresAtMs, setExpiresAtMs] = useState<number | null>(null)
  const [examTitle, setExamTitle] = useState(
    initialResult?.attempt.examTitle ?? initialVideoGate?.examTitle ?? ""
  )
  const [questions, setQuestions] = useState<LiveAttemptQuestion[]>([])
  const [activeIdx, setActiveIdx] = useState(0)
  const [remainingSec, setRemainingSec] = useState(0)
  const [tabSwitches, setTabSwitches] = useState(0)
  const [loading, setLoading] = useState(
    !shouldShowPreExamVideo && !initialResult
  )
  const [submitting, setSubmitting] = useState(false)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [error, setError] = useState("")
  const [result, setResult] = useState<SubmitAttemptResponse | null>(
    initialResult
  )
  const [resultFilter, setResultFilter] = useState<ResultFilter>("ALL")
  const [resultSearch, setResultSearch] = useState("")
  const [resultConfidence, setResultConfidence] = useState<
    "ALL" | "SURE" | "GUESSED"
  >("ALL")
  const [resultSavedOnly, setResultSavedOnly] = useState(false)
  const [showExplanations, setShowExplanations] = useState(true)
  const [resultPopoverOpen, setResultPopoverOpen] = useState(false)
  const [liveFilter, setLiveFilter] = useState<LiveQuestionFilter>("ALL")
  const [filterPopoverOpen, setFilterPopoverOpen] = useState(false)
  const autoSubmittedRef = useRef(false)
  const autoUnlockedRef = useRef(false)
  const activeIdxRef = useRef(activeIdx)
  useEffect(() => {
    activeIdxRef.current = activeIdx
  }, [activeIdx])

  const hydrateAttemptQuestions = useCallback(
    (id: string, serverQuestions: LiveAttemptQuestion[]) => {
      if (typeof window === "undefined") return serverQuestions
      try {
        const raw = window.sessionStorage.getItem(`vittimul:exam-draft:${id}`)
        if (!raw) return serverQuestions
        const parsed = JSON.parse(raw) as Record<
          string,
          Pick<
            LiveAttemptQuestion,
            | "selectedOptionKey"
            | "firstSelectedOptionKey"
            | "eliminatedOptionKeys"
            | "confidence"
            | "timeSpentSec"
            | "changedCount"
          >
        >
        return serverQuestions.map((q) => {
          const saved = parsed[q.questionId]
          if (!saved || q.selectedOptionKey !== null) return q
          return {
            ...q,
            selectedOptionKey: saved.selectedOptionKey ?? q.selectedOptionKey,
            firstSelectedOptionKey:
              saved.firstSelectedOptionKey ?? q.firstSelectedOptionKey,
            eliminatedOptionKeys: Array.isArray(saved.eliminatedOptionKeys)
              ? saved.eliminatedOptionKeys
              : q.eliminatedOptionKeys,
            confidence: saved.confidence ?? q.confidence,
            timeSpentSec: Math.max(q.timeSpentSec, saved.timeSpentSec ?? 0),
            changedCount: Math.max(q.changedCount, saved.changedCount ?? 0),
          }
        })
      } catch {
        return serverQuestions
      }
    },
    []
  )
  const { isBookmarked, toggleBookmark } = useQuestionBookmarks({
    enabled:
      !loading &&
      (questions.length > 0 ||
        (result !== null && result.resultPublished !== false)),
  })

  const fetchExamResult = useCallback(async () => {
    setCheckingResult(true)
    setError("")
    try {
      const { data } = await api.get<SubmitAttemptResponse>(
        `/exams/${examId}/result`
      )
      setResult(data)
      setAttemptId(data.attempt.id)
      setExamTitle(data.attempt.examTitle)
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Unable to check exam result right now."
      )
    } finally {
      setCheckingResult(false)
    }
  }, [examId])

  const handleStartExamClick = useCallback(async () => {
    setStartingFromGate(true)
    setError("")
    try {
      const { data } = await api.post<StartAttemptResponse>(
        `/exams/${examId}/attempts`,
        {
          ...(challengeId ? { challengeId } : {}),
          examMode: selectedExamMode,
        }
      )
      setAttemptId(data.attempt.id)
      setExpiresAtMs(data.attempt.expiresAtMs)
      setExamTitle(data.attempt.examTitle)
      if (typeof data.attempt.marksPerCorrectCenti === "number") {
        setMarksPerCorrectCenti(data.attempt.marksPerCorrectCenti)
      }
      if (typeof data.attempt.negativeMarkCenti === "number") {
        setNegativeMarkCenti(data.attempt.negativeMarkCenti)
      }
      if (data.attempt.examMode) {
        setSelectedExamMode(data.attempt.examMode)
      }
      setQuestions(
        hydrateAttemptQuestions(data.attempt.id, data.attempt.questions)
      )
      setRemainingSec(
        Math.max(
          1,
          Math.ceil((data.attempt.expiresAtMs - Date.now()) / 1000)
        )
      )
      setExamLaunched(true)
    } catch (err) {
      if (
        err instanceof ApiError &&
        err.code === "LIVE_EXAM_ALREADY_SUBMITTED"
      ) {
        await fetchExamResult()
      } else if (
        err instanceof ApiError &&
        err.code === "VIDEO_PREREQUISITE_REQUIRED"
      ) {
        try {
          const gateRes = await api.get<{ gate: ExamVideoGateInfo }>(
            `/exams/${examId}/video-gate${challengeId ? `?challengeId=${encodeURIComponent(challengeId)}` : ""}`
          )
          setVideoGate(gateRes.data.gate)
        } catch {
          setError(err.message)
        }
        setExamLaunched(false)
      } else {
        setError(
          err instanceof ApiError ? err.message : "Failed to start exam."
        )
      }
    } finally {
      setStartingFromGate(false)
    }
  }, [
    examId,
    challengeId,
    selectedExamMode,
    fetchExamResult,
    hydrateAttemptQuestions,
  ])

  useEffect(() => {
    if (!examLaunched || attemptId || result) return
    let active = true
    async function startInitial() {
      try {
        const { data } = await api.post<StartAttemptResponse>(
          `/exams/${examId}/attempts`,
          challengeId || selectedExamMode === "OMR"
            ? {
                ...(challengeId ? { challengeId } : {}),
                ...(selectedExamMode === "OMR" ? { examMode: "OMR" } : {}),
              }
            : undefined
        )
        if (!active) return
        setAttemptId(data.attempt.id)
        setExpiresAtMs(data.attempt.expiresAtMs)
        setExamTitle(data.attempt.examTitle)
        if (typeof data.attempt.marksPerCorrectCenti === "number") {
          setMarksPerCorrectCenti(data.attempt.marksPerCorrectCenti)
        }
        if (typeof data.attempt.negativeMarkCenti === "number") {
          setNegativeMarkCenti(data.attempt.negativeMarkCenti)
        }
        if (data.attempt.examMode) {
          setSelectedExamMode(data.attempt.examMode)
        }
        setQuestions(
          hydrateAttemptQuestions(data.attempt.id, data.attempt.questions)
        )
        setRemainingSec(
          Math.max(
            1,
            Math.ceil((data.attempt.expiresAtMs - Date.now()) / 1000)
          )
        )
      } catch (err) {
        if (!active) return
        if (
          err instanceof ApiError &&
          err.code === "LIVE_EXAM_ALREADY_SUBMITTED"
        ) {
          try {
            const res = await api.get<SubmitAttemptResponse>(
              `/exams/${examId}/result`
            )
            if (active) {
              setResult(res.data)
              setAttemptId(res.data.attempt.id)
              setExamTitle(res.data.attempt.examTitle)
            }
          } catch {
            if (active) setError(err.message)
          }
        } else if (
          err instanceof ApiError &&
          err.code === "VIDEO_PREREQUISITE_REQUIRED"
        ) {
          try {
            const gateRes = await api.get<{ gate: ExamVideoGateInfo }>(
              `/exams/${examId}/video-gate${challengeId ? `?challengeId=${encodeURIComponent(challengeId)}` : ""}`
            )
            if (active) setVideoGate(gateRes.data.gate)
          } catch {
            if (active) setError(err.message)
          }
          setExamLaunched(false)
        } else {
          setError(
            err instanceof ApiError ? err.message : "Failed to start exam."
          )
        }
      } finally {
        if (active) setLoading(false)
      }
    }
    void startInitial()
    return () => {
      active = false
    }
  }, [
    examLaunched,
    attemptId,
    result,
    examId,
    challengeId,
    selectedExamMode,
    hydrateAttemptQuestions,
  ])

  // Live countdown ticker & automatic result unlock when Live Exam closes
  const sealedReleaseAtMs =
    result && result.resultPublished === false ? result.resultReleaseAtMs : null

  useEffect(() => {
    if (!sealedReleaseAtMs) {
      autoUnlockedRef.current = false
      return
    }
    const tick = () => {
      const now = Date.now()
      setReleaseNowMs(now)
      if (now >= sealedReleaseAtMs && !autoUnlockedRef.current) {
        autoUnlockedRef.current = true
        void fetchExamResult()
      }
    }
    tick()
    const interval = setInterval(tick, 1000)
    return () => clearInterval(interval)
  }, [sealedReleaseAtMs, fetchExamResult])

  const handleVideoProgressUpdate = useCallback(
    (nextProgress: UserVideoProgressSummary) => {
      setVideoGate((prev) => {
        if (!prev) return prev
        const unlocked =
          !prev.requireVideoBeforeExam ||
          prev.hasActiveAttempt ||
          nextProgress.watchPercent >= prev.minVideoWatchPercent
        return {
          ...prev,
          progress: nextProgress,
          canStartExam: unlocked,
        }
      })
    },
    []
  )

  // Track visibility / tab switches during live exam
  useEffect(() => {
    if (!attemptId || result) return
    const onVisibility = () => {
      if (document.hidden) {
        setTabSwitches((prev) => prev + 1)
      }
    }
    document.addEventListener("visibilitychange", onVisibility)
    return () => document.removeEventListener("visibilitychange", onVisibility)
  }, [attemptId, result])

  // Sync native browser fullscreen exits (e.g. pressing Esc)
  useEffect(() => {
    const onFullscreenChange = () => {
      const nativeActive = Boolean(document.fullscreenElement)
      if (!nativeActive) {
        setIsFullscreen(false)
      }
    }
    document.addEventListener("fullscreenchange", onFullscreenChange)
    return () => {
      document.removeEventListener("fullscreenchange", onFullscreenChange)
    }
  }, [])

  // Lock body scroll while immersive fullscreen overlay is active
  useEffect(() => {
    if (!isFullscreen) return
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = "hidden"
    return () => {
      document.body.style.overflow = previousOverflow
    }
  }, [isFullscreen])

  const exitNativeFullscreen = useCallback(async () => {
    try {
      if (document.fullscreenElement && document.exitFullscreen) {
        await document.exitFullscreen()
      }
    } catch {
      // ignore if browser blocks or unsupported
    }
  }, [])

  const toggleFullscreen = useCallback(async () => {
    if (isFullscreen) {
      setIsFullscreen(false)
      await exitNativeFullscreen()
      return
    }
    setIsFullscreen(true)
    try {
      const el = document.documentElement
      if (!document.fullscreenElement && el.requestFullscreen) {
        await el.requestFullscreen()
      }
    } catch {
      // Immersive CSS fullscreen overlay remains active even if native API is restricted
    }
  }, [isFullscreen, exitNativeFullscreen])

  const performSubmit = useCallback(
    async (status: "SUBMITTED" | "AUTO_SUBMITTED" = "SUBMITTED") => {
      if (!attemptId || submitting) return
      setSubmitting(true)
      setConfirmOpen(false)
      setError("")
      try {
        const { data } = await api.post<SubmitAttemptResponse>(
          `/attempts/${attemptId}/submit`,
          {
            status,
            tabSwitchCount: tabSwitches,
            answers: questions.map((q) => ({
              questionId: q.questionId,
              selectedOptionKey: q.selectedOptionKey,
              firstSelectedOptionKey: q.firstSelectedOptionKey,
              eliminatedOptionKeys: q.eliminatedOptionKeys,
              confidence: q.confidence,
              timeSpentSec: q.timeSpentSec,
              changedCount: q.changedCount,
            })),
          }
        )
        setIsFullscreen(false)
        await exitNativeFullscreen()
        try {
          window.sessionStorage.removeItem(`vittimul:exam-draft:${attemptId}`)
        } catch {
          // ignore storage errors
        }
        setResult(data)
        void Promise.all([
          queryClient.invalidateQueries({ queryKey: queryKeys.attempts.all }),
          queryClient.invalidateQueries({
            queryKey: queryKeys.workspaceSummary(true),
          }),
          queryClient.invalidateQueries({
            queryKey: queryKeys.workspaceSummary(false),
          }),
          queryClient.invalidateQueries({ queryKey: queryKeys.curriculum.all }),
          queryClient.invalidateQueries({ queryKey: queryKeys.reviews.all }),
          queryClient.invalidateQueries({ queryKey: queryKeys.results.all }),
          queryClient.invalidateQueries({ queryKey: queryKeys.mistakes.all }),
          queryClient.invalidateQueries({ queryKey: queryKeys.routine.all }),
          queryClient.invalidateQueries({ queryKey: queryKeys.exams.all }),
          queryClient.invalidateQueries({ queryKey: queryKeys.archive.all }),
          queryClient.invalidateQueries({ queryKey: queryKeys.leaderboard.all }),
          queryClient.invalidateQueries({ queryKey: queryKeys.challenges.all }),
        ])
      } catch (err) {
        setError(
          err instanceof ApiError ? err.message : "Failed to submit exam."
        )
      } finally {
        setSubmitting(false)
      }
    },
    [
      attemptId,
      submitting,
      tabSwitches,
      questions,
      exitNativeFullscreen,
      queryClient,
    ]
  )

  const performSubmitRef = useRef(performSubmit)
  const questionsLengthRef = useRef(questions.length)
  useEffect(() => {
    performSubmitRef.current = performSubmit
  }, [performSubmit])
  useEffect(() => {
    questionsLengthRef.current = questions.length
  }, [questions.length])

  // Persist in-progress answer drafts to sessionStorage so accidental refresh never loses work
  useEffect(() => {
    if (!attemptId || result || questions.length === 0) return
    try {
      const draft: Record<
        string,
        Pick<
          LiveAttemptQuestion,
          | "selectedOptionKey"
          | "firstSelectedOptionKey"
          | "eliminatedOptionKeys"
          | "confidence"
          | "timeSpentSec"
          | "changedCount"
        >
      > = {}
      for (const q of questions) {
        if (
          q.selectedOptionKey !== null ||
          q.eliminatedOptionKeys.length > 0 ||
          q.timeSpentSec > 0
        ) {
          draft[q.questionId] = {
            selectedOptionKey: q.selectedOptionKey,
            firstSelectedOptionKey: q.firstSelectedOptionKey,
            eliminatedOptionKeys: q.eliminatedOptionKeys,
            confidence: q.confidence,
            timeSpentSec: q.timeSpentSec,
            changedCount: q.changedCount,
          }
        }
      }
      window.sessionStorage.setItem(
        `vittimul:exam-draft:${attemptId}`,
        JSON.stringify(draft)
      )
    } catch {
      // ignore storage quota/restrictions
    }
  }, [attemptId, result, questions])

  // Warn before closing or navigating away while an exam attempt is active
  useEffect(() => {
    if (!attemptId || result || submitting) return
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ""
    }
    window.addEventListener("beforeunload", onBeforeUnload)
    return () => window.removeEventListener("beforeunload", onBeforeUnload)
  }, [attemptId, result, submitting])

  // Drift-free countdown timer derived from expiresAtMs + per-question time tracker + auto-submit
  useEffect(() => {
    if (!attemptId || !expiresAtMs || result) return

    const syncClock = (incrementQuestionSec: boolean) => {
      const nextRemaining = Math.max(
        0,
        Math.ceil((expiresAtMs - Date.now()) / 1000)
      )
      setRemainingSec(nextRemaining)

      if (nextRemaining <= 0) {
        if (!autoSubmittedRef.current && questionsLengthRef.current > 0) {
          autoSubmittedRef.current = true
          void performSubmitRef.current("AUTO_SUBMITTED")
        }
        return
      }

      if (incrementQuestionSec) {
        const currentActiveIdx = activeIdxRef.current
        setQuestions((prev) =>
          prev.map((q, idx) =>
            idx === currentActiveIdx
              ? { ...q, timeSpentSec: q.timeSpentSec + 1 }
              : q
          )
        )
      }
    }

    syncClock(false)
    const timer = window.setInterval(() => syncClock(true), 1000)
    return () => window.clearInterval(timer)
  }, [attemptId, expiresAtMs, result])

  const selectOptionForQuestion = useCallback(
    (qIndex: number, key: OptionKey) => {
      setActiveIdx(qIndex)
      setQuestions((prev) =>
        prev.map((q, idx) =>
          idx === qIndex ? recordOptionSelection(q, key) : q
        )
      )
    },
    []
  )

  const jumpToQuestion = useCallback((idx: number) => {
    setActiveIdx(idx)
    const el = document.getElementById(`exam-question-${idx}`)
    if (el && typeof el.scrollIntoView === "function") {
      el.scrollIntoView({ behavior: "smooth", block: "center" })
    }
  }, [])

  const answeredCount = useMemo(
    () => questions.filter((q) => q.selectedOptionKey !== null).length,
    [questions]
  )
  const savedCount = useMemo(
    () => questions.filter((q) => isBookmarked(q.questionId)).length,
    [questions, isBookmarked]
  )
  const unansweredCount = Math.max(0, questions.length - answeredCount)

  const visibleQuestions = useMemo(
    () =>
      questions
        .map((question, originalIdx) => ({ question, originalIdx }))
        .filter(({ question }) => {
          if (liveFilter === "UNANSWERED")
            return question.selectedOptionKey === null
          if (liveFilter === "ANSWERED")
            return question.selectedOptionKey !== null
          if (liveFilter === "SAVED") return isBookmarked(question.questionId)
          return true
        }),
    [questions, liveFilter, isBookmarked]
  )

  const handleRequestSubmit = () => {
    if (unansweredCount === 0) {
      void performSubmit("SUBMITTED")
      return
    }
    setConfirmOpen(true)
  }

  const jumpToFirstUnanswered = () => {
    setConfirmOpen(false)
    setLiveFilter("UNANSWERED")
    const firstIdx = questions.findIndex((q) => q.selectedOptionKey === null)
    if (firstIdx >= 0) {
      setTimeout(() => jumpToQuestion(firstIdx), 50)
    }
  }

  if (loading) {
    return (
      <div
        className="mx-auto flex w-full max-w-2xl flex-col gap-3"
        role="status"
        aria-label="Loading exam"
        aria-busy="true"
      >
        <div className="overflow-hidden rounded-lg border border-border/60 bg-surface-elevated shadow-2xs">
          <div className="flex items-center justify-between border-b border-border/50 px-5 py-3">
            <Skeleton className="h-4 w-48 rounded-sm" />
            <div className="flex items-center gap-2">
              <Skeleton className="h-7 w-14 rounded-md" />
              <Skeleton className="h-8 w-20 rounded-md" />
            </div>
          </div>
          <div className="divide-y divide-border/50">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="flex flex-col gap-3 px-5 py-6 sm:px-7">
                <Skeleton className="h-5 w-4/5 rounded-sm" />
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <Skeleton className="h-10 rounded-md" />
                  <Skeleton className="h-10 rounded-md" />
                  <Skeleton className="h-10 rounded-md" />
                  <Skeleton className="h-10 rounded-md" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    )
  }

  /* Pre-Exam YouTube Video Lesson Classroom Gateway */
  if (!examLaunched && videoGate?.videoLesson && !attemptId) {
    const lesson = videoGate.videoLesson
    const watchPct = videoGate.progress?.watchPercent ?? 0
    const requiredPct = videoGate.minVideoWatchPercent
    const isGated = videoGate.requireVideoBeforeExam
    const canStart = videoGate.canStartExam
    const remainingPct = Math.max(0, requiredPct - watchPct)

    return (
      <div className="mx-auto flex w-full max-w-5xl min-w-0 flex-col gap-3.5">
        <PageHeader
          title={videoGate.examTitle}
          subtitle="ভিডিও ক্লাসটি মনোযোগ দিয়ে দেখুন ও শুনুন, তারপর MCQ পরীক্ষায় অংশগ্রহণ করুন।"
          icon={<PlayCircle aria-hidden="true" />}
          badge={
            examCategory ? (
              <Badge className="gap-1.5 rounded-sm border border-category-badge-bg/25 bg-category-badge-subtle px-2 py-0.5 text-xs font-extrabold text-category-badge-subtle-fg">
                <CategoryBrandIcon
                  iconKey={examCategory.brandIcon}
                  className="size-3.5"
                />
                {examCategory.name}
              </Badge>
            ) : undefined
          }
          actions={
            <Button
              asChild
              variant="outline"
              size="sm"
              className="h-9 rounded-md font-bold"
            >
              <Link href="/exams">
                <ArrowLeft data-icon="inline-start" aria-hidden="true" />
                Back to Exams
              </Link>
            </Button>
          }
        />

        {/* 2-Step Watch → Exam Flow Indicator */}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <div
            className={cn(
              "flex items-center gap-3 rounded-lg border px-3.5 py-2.5 shadow-2xs",
              watchPct >= requiredPct
                ? "border-success/35 bg-success-subtle/60"
                : "border-primary/35 bg-accent/55"
            )}
          >
            <span
              className={cn(
                "flex size-8 shrink-0 items-center justify-center rounded-md text-xs font-extrabold tabular-nums",
                watchPct >= requiredPct
                  ? "bg-success text-success-subtle"
                  : "bg-primary text-primary-foreground"
              )}
            >
              {watchPct >= requiredPct ? (
                <Check className="size-4" aria-hidden="true" />
              ) : (
                "01"
              )}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-extrabold text-foreground">
                Step 1: Watch YouTube Lesson
              </p>
              <p className="truncate text-xs font-bold text-muted-foreground tabular-nums">
                {watchPct >= requiredPct
                  ? `Completed (${watchPct}%)`
                  : isGated
                    ? `${watchPct}% watched · Need ${requiredPct}% to unlock`
                    : `${watchPct}% watched · Recommended before exam`}
              </p>
            </div>
          </div>

          <div
            className={cn(
              "flex items-center gap-3 rounded-lg border px-3.5 py-2.5 shadow-2xs",
              canStart
                ? "border-success/35 bg-surface-elevated"
                : "border-border bg-muted/40"
            )}
          >
            <span
              className={cn(
                "flex size-8 shrink-0 items-center justify-center rounded-md text-xs font-extrabold tabular-nums",
                canStart
                  ? "bg-success-subtle text-success"
                  : "bg-muted text-muted-foreground"
              )}
            >
              {canStart ? (
                <Unlock className="size-4" aria-hidden="true" />
              ) : (
                <Lock className="size-4" aria-hidden="true" />
              )}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-extrabold text-foreground">
                Step 2: Take MCQ Exam
              </p>
              <p className="truncate text-xs font-bold text-muted-foreground">
                {canStart
                  ? "Unlocked — Ready whenever you are!"
                  : `Locked until you watch ${requiredPct}% of the lesson`}
              </p>
            </div>
          </div>
        </div>

        {error && (
          <Alert variant="destructive" role="alert">
            <AlertDescription className="font-bold">{error}</AlertDescription>
          </Alert>
        )}

        <div className="grid grid-cols-1 items-start gap-3.5 lg:grid-cols-12">
          {/* Left: Interactive YouTube Video Classroom */}
          <div className="flex min-w-0 flex-col gap-3 lg:col-span-8">
            <Card className="rounded-lg border border-border bg-surface-elevated py-3 shadow-2xs">
              <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 px-3.5 sm:px-4">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-accent text-accent-text">
                    <PlayCircle className="size-4.5" aria-hidden="true" />
                  </span>
                  <CardTitle className="truncate font-display text-base font-extrabold tracking-tight text-foreground sm:text-lg">
                    <h2>{lesson.title}</h2>
                  </CardTitle>
                </div>
                <Badge
                  variant={isGated ? "warning" : "accent"}
                  className="shrink-0 rounded-sm px-2 py-0.5 text-xs font-extrabold"
                >
                  {isGated ? `Watch ${requiredPct}% Required` : "Video Lesson"}
                </Badge>
              </CardHeader>
              <CardContent className="px-3.5 sm:px-4">
                <YouTubeLessonPlayer
                  video={lesson}
                  initialProgress={videoGate.progress}
                  requiredWatchPercent={requiredPct}
                  requireWatch={isGated}
                  onProgressChange={handleVideoProgressUpdate}
                />
              </CardContent>
            </Card>
          </div>

          {/* Right: Exam Brief & Unlock Action Card */}
          <Card className="flex flex-col gap-3 rounded-lg border border-border bg-surface-elevated py-3 shadow-2xs lg:col-span-4">
            <CardHeader className="px-3.5 sm:px-4">
              <CardTitle className="font-display text-base font-extrabold tracking-tight text-foreground sm:text-lg">
                <h2>Exam Readiness</h2>
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-3 px-3.5 sm:px-4">
              <div className="grid grid-cols-2 gap-2 tabular-nums">
                <div className="rounded-md border border-border bg-muted/35 p-2.5">
                  <p className="text-xs font-bold text-muted-foreground">
                    Questions
                  </p>
                  <p className="mt-0.5 flex items-center gap-1.5 text-lg font-extrabold text-foreground">
                    <FileText
                      className="size-4 text-accent-text"
                      aria-hidden="true"
                    />
                    {videoGate.questionCount}
                  </p>
                </div>
                <div className="rounded-md border border-border bg-muted/35 p-2.5">
                  <p className="text-xs font-bold text-muted-foreground">
                    Duration
                  </p>
                  <p className="mt-0.5 flex items-center gap-1.5 text-lg font-extrabold text-foreground">
                    <Clock
                      className="size-4 text-accent-text"
                      aria-hidden="true"
                    />
                    {videoGate.durationMin}m
                  </p>
                </div>
                <div className="rounded-md border border-border bg-muted/35 p-2.5">
                  <p className="text-xs font-bold text-muted-foreground">
                    Marking
                  </p>
                  <p className="mt-0.5 text-sm font-extrabold text-foreground">
                    +{formatCentiMarks(videoGate.marksPerCorrectCenti)} / −
                    {formatCentiMarks(videoGate.negativeMarkCenti)}
                  </p>
                </div>
                <div className="rounded-md border border-border bg-muted/35 p-2.5">
                  <p className="text-xs font-bold text-muted-foreground">
                    Watch Gate
                  </p>
                  <p className="mt-0.5 flex items-center gap-1 text-sm font-extrabold text-foreground">
                    <Target
                      className="size-3.5 text-accent-text"
                      aria-hidden="true"
                    />
                    {isGated ? `${requiredPct}% required` : "Optional"}
                  </p>
                </div>
              </div>

              <div
                className={cn(
                  "rounded-md border px-3 py-2.5 text-xs leading-relaxed font-bold",
                  canStart
                    ? "border-success/30 bg-success-subtle/70 text-success"
                    : "border-warning/30 bg-warning-subtle/70 text-warning"
                )}
              >
                {canStart ? (
                  <p className="flex items-start gap-2">
                    <CheckCircle2
                      className="mt-0.5 size-4 shrink-0"
                      aria-hidden="true"
                    />
                    <span>
                      {watchPct >= requiredPct
                        ? "অভিনন্দন! ভিডিও ক্লাস দেখা সম্পন্ন হয়েছে — এখনই MCQ পরীক্ষা শুরু করতে পারবেন।"
                        : "আপনি আগে ভিডিও ক্লাসটি দেখে নিতে পারেন অথবা সরাসরি MCQ পরীক্ষা শুরু করতে পারেন।"}
                    </span>
                  </p>
                ) : (
                  <p className="flex items-start gap-2">
                    <Lock
                      className="mt-0.5 size-4 shrink-0"
                      aria-hidden="true"
                    />
                    <span>
                      MCQ পরীক্ষা আনলক করতে ভিডিও ক্লাসটির আরও{" "}
                      <strong className="tabular-nums">{remainingPct}%</strong>{" "}
                      দেখুন ও শুনুন।
                    </span>
                  </p>
                )}
              </div>

              {/* In-App vs OMR Exam Mode Choice */}
              {videoGate.supportsOmr !== false && (
                <div className="flex flex-col gap-1.5 rounded-md border border-border bg-muted/30 p-3">
                  <span className="text-xs font-extrabold text-foreground">
                    আপনি কীভাবে পরীক্ষা দিতে চান?
                  </span>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setSelectedExamMode("IN_APP")}
                      className={cn(
                        "rounded-md border px-2.5 py-2 text-left text-xs font-bold transition-colors",
                        selectedExamMode === "IN_APP"
                          ? "border-primary bg-accent text-accent-text"
                          : "border-border bg-surface-elevated text-foreground hover:bg-muted/50"
                      )}
                    >
                      <div>In-App</div>
                      <div className="text-[11px] font-semibold opacity-75">
                        {videoGate.durationMin}m
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedExamMode("OMR")}
                      className={cn(
                        "rounded-md border px-2.5 py-2 text-left text-xs font-bold transition-colors",
                        selectedExamMode === "OMR"
                          ? "border-primary bg-accent text-accent-text"
                          : "border-border bg-surface-elevated text-foreground hover:bg-muted/50"
                      )}
                    >
                      <div>OMR Mode</div>
                      <div className="text-[11px] font-semibold opacity-75">
                        {videoGate.durationMin + (videoGate.omrExtraMin ?? 15)}m
                        (+{videoGate.omrExtraMin ?? 15}m)
                      </div>
                    </button>
                  </div>
                  {selectedExamMode === "OMR" && (
                    <Button
                      type="button"
                      variant="outline"
                      size="xs"
                      onClick={() => setOmrSheetOpen(true)}
                      className="mt-1 h-8 w-full rounded-md text-xs font-bold"
                    >
                      <Printer data-icon="inline-start" aria-hidden="true" />
                      Printable OMR Sheet
                    </Button>
                  )}
                </div>
              )}

              <Button
                type="button"
                size="default"
                disabled={!canStart || startingFromGate}
                onClick={() => void handleStartExamClick()}
                className="h-10 w-full rounded-md text-sm font-extrabold"
              >
                {startingFromGate ? (
                  <>
                    <Spinner data-icon="inline-start" />
                    Starting Exam…
                  </>
                ) : canStart ? (
                  <>
                    Start MCQ Exam
                    <ArrowRight data-icon="inline-end" aria-hidden="true" />
                  </>
                ) : (
                  <>
                    <Lock data-icon="inline-start" aria-hidden="true" />
                    Watch {remainingPct}% More to Unlock
                  </>
                )}
              </Button>
            </CardContent>
          </Card>
        </div>

        <PrintableOmrDialog
          open={omrSheetOpen}
          onOpenChange={setOmrSheetOpen}
          totalQuestions={Math.max(20, videoGate.questionCount || 100)}
          examTitle={videoGate.examTitle || "Vittimul MCQ OMR Sheet"}
        />
      </div>
    )
  }

  if (error && !attemptId) {
    return (
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-3">
        <Alert variant="destructive" role="alert">
          <AlertDescription className="font-bold">{error}</AlertDescription>
        </Alert>
        <Button
          asChild
          variant="outline"
          size="sm"
          className="w-fit rounded-md font-bold"
        >
          <Link href="/exams">
            <ArrowLeft data-icon="inline-start" aria-hidden="true" />
            Back to Exams
          </Link>
        </Button>
      </div>
    )
  }

  /* Sealed Live Exam Waiting Room (Anti-Leak Result Pending View) */
  if (result && result.resultPublished === false) {
    const receipt = result.attempt
    const remainingMs =
      releaseNowMs !== null
        ? Math.max(0, result.resultReleaseAtMs - releaseNowMs)
        : null
    const releaseCountdown =
      remainingMs !== null ? formatResultCountdown(remainingMs) : "••:••"
    const formattedReleaseTime = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Dhaka",
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(result.resultReleaseAtMs))
    const durationMin = Math.floor(receipt.durationSec / 60)
    const durationRemSec = receipt.durationSec % 60
    const durationLabel =
      durationMin > 0 ? `${durationMin}m ${durationRemSec}s` : `${durationRemSec}s`

    return (
      <div className="mx-auto flex w-full max-w-2xl min-w-0 flex-col gap-4 py-2">
        <div className="overflow-hidden rounded-lg border border-border/60 bg-surface-elevated shadow-2xs">
          {/* Header Banner */}
          <div className="flex flex-col items-center gap-3 border-b border-border/50 px-5 py-7 text-center sm:px-8">
            <span className="flex size-12 items-center justify-center rounded-full bg-success-subtle text-success">
              <ShieldCheck
                className="size-6"
                strokeWidth={2.2}
                aria-hidden="true"
              />
            </span>
            <div className="flex flex-col gap-1.5">
              <Badge className="mx-auto w-fit rounded-sm border border-success/30 bg-success-subtle px-2.5 py-0.5 text-xs font-bold text-success">
                Live Exam Submitted · Answers Sealed
              </Badge>
              <h1 className="font-display text-lg font-extrabold tracking-tight text-foreground sm:text-xl">
                {receipt.examTitle}
              </h1>
              <p className="mx-auto max-w-lg text-sm leading-relaxed text-muted-foreground">
                আপনার উত্তরপত্র সফলভাবে জমা হয়েছে। সবার লাইভ পরীক্ষা শেষ না হওয়া
                পর্যন্ত সঠিক উত্তর, ব্যাখ্যা ও মেরিট লিস্ট গোপন রাখা হয়েছে যাতে
                কোনো প্রশ্ন বা উত্তর ফাঁস না হয়।
              </p>
            </div>
          </div>

          {/* Live Result Release Countdown */}
          <div className="flex flex-col items-center gap-2 border-b border-border/50 bg-accent/30 px-5 py-5 text-center sm:px-8">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold tracking-wide text-accent-text uppercase">
              <Lock className="size-3.5" aria-hidden="true" />
              Official Result &amp; Merit List Unlocks In
            </span>
            <p
              aria-label="Time until result publication"
              className="font-display text-3xl font-extrabold tracking-tight text-foreground tabular-nums sm:text-4xl"
            >
              {releaseCountdown}
            </p>
            <p className="text-xs font-semibold text-muted-foreground tabular-nums">
              Publishes at {formattedReleaseTime} (BST) · Unlocks automatically
            </p>
          </div>

          {/* Non-Leaking Submission Receipt */}
          <div className="grid grid-cols-2 divide-x divide-y divide-border/50 text-center sm:grid-cols-4 sm:divide-y-0">
            <div className="px-4 py-4">
              <p className="text-xs font-semibold text-muted-foreground">
                Answered
              </p>
              <p className="mt-1 text-lg font-extrabold text-foreground tabular-nums">
                {receipt.totalAnswered} / {receipt.totalQuestions}
              </p>
            </div>
            <div className="px-4 py-4">
              <p className="text-xs font-semibold text-muted-foreground">
                Skipped
              </p>
              <p className="mt-1 text-lg font-extrabold text-foreground tabular-nums">
                {receipt.totalSkipped}
              </p>
            </div>
            <div className="px-4 py-4">
              <p className="text-xs font-semibold text-muted-foreground">
                Time Taken
              </p>
              <p className="mt-1 text-lg font-extrabold text-foreground tabular-nums">
                {durationLabel}
              </p>
            </div>
            <div className="px-4 py-4">
              <p className="text-xs font-semibold text-muted-foreground">
                Participants
              </p>
              <p className="mt-1 inline-flex items-center justify-center gap-1 text-lg font-extrabold text-foreground tabular-nums">
                <Users className="size-4 text-accent-text" aria-hidden="true" />
                {result.participantCount}
              </p>
            </div>
          </div>

          {error && (
            <div className="border-t border-border/50 px-5 py-3">
              <Alert variant="destructive" role="alert">
                <AlertDescription className="text-sm font-semibold">
                  {error}
                </AlertDescription>
              </Alert>
            </div>
          )}

          {/* Actions */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-border/50 px-5 py-4 sm:px-6">
            <Button
              asChild
              variant="outline"
              size="sm"
              className="h-9 rounded-md text-sm font-bold"
            >
              <Link href="/exams">
                <ArrowLeft data-icon="inline-start" aria-hidden="true" />
                Back to Live Exams
              </Link>
            </Button>

            <Button
              type="button"
              size="sm"
              disabled={checkingResult}
              onClick={() => void fetchExamResult()}
              className="h-9 rounded-md text-sm font-bold"
            >
              <RefreshCw
                data-icon="inline-start"
                className={cn(checkingResult && "animate-spin")}
                aria-hidden="true"
              />
              {checkingResult ? "Checking..." : "Check Result Status"}
            </Button>
          </div>
        </div>
      </div>
    )
  }

  /* Graded Result Summary View */
  if (result) {
    const { attempt, explanations = {}, meritList = null } = result
    const gradedList: ReviewQuestionItem[] =
      Array.isArray(attempt.review) && attempt.review.length > 0
        ? attempt.review
        : Array.isArray(attempt.gradedQuestions)
          ? attempt.gradedQuestions
          : []
    const totalAnswered = attempt.totalCorrect + attempt.totalWrong
    const accuracyPct =
      totalAnswered > 0
        ? Math.round((attempt.totalCorrect / totalAnswered) * 100)
        : 0

    const formatElapsed = (sec: number) => {
      const safe = Math.max(0, Math.round(sec))
      if (safe < 60) return `${safe}s`
      const m = Math.floor(safe / 60)
      const s = safe % 60
      return s > 0 ? `${m}m ${s}s` : `${m}m`
    }

    const searchNeedle = resultSearch.trim().toLowerCase()
    const filteredGraded = gradedList.filter((gq) => {
      if (resultFilter === "CORRECT" && gq.isCorrect !== true) return false
      if (resultFilter === "WRONG" && gq.isCorrect !== false) return false
      if (resultFilter === "SKIPPED" && gq.isCorrect !== null) return false
      if (resultConfidence !== "ALL" && gq.confidence !== resultConfidence) {
        return false
      }
      if (resultSavedOnly && !isBookmarked(gq.questionId)) return false
      if (searchNeedle) {
        const exp = explanations[gq.questionId]
        const statement = (gq.statement || exp?.statement || "").toLowerCase()
        const explanation = (
          gq.explanation ||
          exp?.explanation ||
          ""
        ).toLowerCase()
        const opts = (gq.options ?? exp?.options ?? [])
          .map((o) => o.label.toLowerCase())
          .join(" ")
        if (
          !statement.includes(searchNeedle) &&
          !explanation.includes(searchNeedle) &&
          !opts.includes(searchNeedle)
        ) {
          return false
        }
      }
      return true
    })

    const resultSegments: FilterSegmentOption[] = [
      { value: "ALL", label: "All", count: gradedList.length },
      { value: "CORRECT", label: "Correct", count: attempt.totalCorrect },
      { value: "WRONG", label: "Wrong", count: attempt.totalWrong },
      { value: "SKIPPED", label: "Skipped", count: attempt.totalSkipped },
    ]

    const resultPopoverCount = [
      resultConfidence !== "ALL",
      resultSavedOnly,
      !showExplanations,
    ].filter(Boolean).length

    const resultChips: ActiveFilterChip[] = []
    if (resultConfidence !== "ALL") {
      resultChips.push({
        key: "confidence",
        label: `Confidence: ${resultConfidence === "SURE" ? "Sure" : "Guessed"}`,
        onClear: () => setResultConfidence("ALL"),
      })
    }
    if (resultSavedOnly) {
      resultChips.push({
        key: "saved",
        label: "Saved only",
        onClear: () => setResultSavedOnly(false),
      })
    }
    if (!showExplanations) {
      resultChips.push({
        key: "explanations",
        label: "Explanations hidden",
        onClear: () => setShowExplanations(true),
      })
    }
    if (searchNeedle) {
      resultChips.push({
        key: "search",
        label: `Search: "${resultSearch.trim()}"`,
        onClear: () => setResultSearch(""),
      })
    }

    const resetResultFilters = () => {
      setResultFilter("ALL")
      setResultSearch("")
      setResultConfidence("ALL")
      setResultSavedOnly(false)
      setShowExplanations(true)
    }

    return (
      <div className="mx-auto flex w-full max-w-3xl min-w-0 flex-col gap-4 pb-10">
        {/* Clean Unified Result Summary Card */}
        <section
          aria-label="Exam score summary"
          className="overflow-hidden rounded-lg border border-border/65 bg-surface-elevated shadow-2xs"
        >
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border/50 px-5 py-4">
            <div className="min-w-0 flex-1">
              <h1 className="font-display text-lg leading-snug font-bold tracking-tight text-pretty wrap-anywhere text-foreground sm:text-xl">
                {attempt.examTitle}
              </h1>
              <p className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-semibold text-muted-foreground tabular-nums sm:text-sm">
                <span>{attempt.totalCorrect} right</span>
                <span aria-hidden="true">·</span>
                <span>{attempt.totalWrong} wrong</span>
                <span aria-hidden="true">·</span>
                <span>{attempt.totalSkipped} skipped</span>
                <span aria-hidden="true">·</span>
                <span>{formatElapsed(attempt.durationSec)}</span>
                {attempt.tabSwitchCount > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-warning">
                      {attempt.tabSwitchCount} tab{" "}
                      {attempt.tabSwitchCount === 1 ? "switch" : "switches"}
                    </span>
                  </>
                )}
              </p>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <ReadingComfortPopover compact />
              {videoGate?.videoLesson && (
                <Button
                  type="button"
                  variant="outline-primary"
                  size="sm"
                  onClick={() => setRewatchDialogOpen(true)}
                  className="h-9 rounded-md font-bold"
                >
                  <PlayCircle data-icon="inline-start" aria-hidden="true" />
                  Re-watch
                </Button>
              )}
              <Button
                asChild
                variant="outline"
                size="sm"
                className="h-9 rounded-md font-bold"
              >
                <Link href="/exams">
                  <ArrowLeft data-icon="inline-start" aria-hidden="true" />
                  Back to Exams
                </Link>
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-2 divide-y divide-border/50 sm:grid-cols-4 sm:divide-x sm:divide-y-0">
            <div className="px-5 py-3.5">
              <p className="text-xs font-semibold text-muted-foreground">
                Final Score
              </p>
              <p className="mt-1 font-display text-xl font-extrabold text-accent-text tabular-nums sm:text-2xl">
                {formatCentiMarks(attempt.finalScoreCenti)} pts
              </p>
              <p className="mt-0.5 text-xs font-medium text-muted-foreground tabular-nums">
                {gradedList.length}{" "}
                {gradedList.length === 1 ? "question" : "questions"}
              </p>
            </div>

            <div className="px-5 py-3.5">
              <p className="text-xs font-semibold text-muted-foreground">
                Accuracy
              </p>
              <p
                className={cn(
                  "mt-1 font-display text-xl font-extrabold tabular-nums sm:text-2xl",
                  accuracyPct >= 70 ? "text-success" : "text-warning"
                )}
              >
                {accuracyPct}%
              </p>
              <p className="mt-0.5 text-xs font-medium text-muted-foreground tabular-nums">
                {attempt.totalCorrect}/{totalAnswered} answered
              </p>
            </div>

            <div className="px-5 py-3.5">
              <p className="text-xs font-semibold text-muted-foreground">
                Without Guesses
              </p>
              <p className="mt-1 font-display text-xl font-extrabold text-foreground tabular-nums sm:text-2xl">
                {formatCentiMarks(attempt.whatIfNoGuessScoreCenti)} pts
              </p>
              <p className="mt-0.5 text-xs font-medium text-muted-foreground">
                Sure answers only
              </p>
            </div>

            <div className="px-5 py-3.5">
              <p className="text-xs font-semibold text-muted-foreground">
                Changed Loss
              </p>
              <p
                className={cn(
                  "mt-1 font-display text-xl font-extrabold tabular-nums sm:text-2xl",
                  attempt.secondThoughtLossCenti > 0
                    ? "text-warning"
                    : "text-foreground"
                )}
              >
                {attempt.secondThoughtLossCenti > 0
                  ? `-${formatCentiMarks(attempt.secondThoughtLossCenti)} pts`
                  : "0.00 pts"}
              </p>
              <p className="mt-0.5 text-xs font-medium text-muted-foreground">
                {attempt.secondThoughtLossCenti > 0
                  ? "Switched off right"
                  : "No answer loss"}
              </p>
            </div>
          </div>

          <Progress
            value={accuracyPct}
            label="Exam accuracy"
            className="h-1 rounded-none"
          />
        </section>

        {/* Competitive Cutoff & Rank Benchmark Strip */}
        {meritList && (meritList.cutoffMarkCenti !== undefined || meritList.totalParticipants > 0) && (
          <section
            aria-label="Competitive benchmark"
            className="grid grid-cols-2 gap-3 rounded-lg border border-border/65 bg-surface-elevated p-4 shadow-2xs sm:grid-cols-4"
          >
            <div className="rounded-md bg-muted/40 px-3 py-2.5 text-center">
              <p className="text-xs font-semibold text-muted-foreground">
                মোট পরীক্ষার্থী
              </p>
              <p className="mt-1 font-display text-lg font-extrabold text-foreground tabular-nums">
                {meritList.totalParticipants.toLocaleString()}
              </p>
            </div>
            <div className="rounded-md bg-success-subtle/60 px-3 py-2.5 text-center">
              <p className="text-xs font-semibold text-success">
                উত্তীর্ণ হয়েছে
              </p>
              <p className="mt-1 font-display text-lg font-extrabold text-success tabular-nums">
                {(meritList.passedCount ?? 0).toLocaleString()}
              </p>
            </div>
            <div className="rounded-md bg-accent/60 px-3 py-2.5 text-center">
              <p className="text-xs font-semibold text-accent-text">
                কাট মার্ক (Cutoff)
              </p>
              <p className="mt-1 font-display text-lg font-extrabold text-accent-text tabular-nums">
                {typeof meritList.cutoffMarkCenti === "number"
                  ? formatCentiMarks(meritList.cutoffMarkCenti)
                  : "—"}
              </p>
            </div>
            <div
              className={cn(
                "rounded-md px-3 py-2.5 text-center",
                meritList.userPassed === true
                  ? "bg-success-subtle/75"
                  : meritList.userPassed === false
                    ? "bg-warning-subtle/75"
                    : "bg-muted/40"
              )}
            >
              <p className="text-xs font-semibold text-foreground">
                {meritList.isHypothetical
                  ? "আপনার অবস্থান হতো"
                  : "আপনার অবস্থান"}
              </p>
              <p className="mt-1 font-display text-lg font-extrabold text-foreground tabular-nums">
                {meritList.userRank !== null
                  ? `#${meritList.userRank.toLocaleString()}`
                  : meritList.hypotheticalRank !== null &&
                      meritList.hypotheticalRank !== undefined
                    ? `#${meritList.hypotheticalRank.toLocaleString()}`
                    : "—"}
              </p>
              {meritList.userPassed !== null &&
                meritList.userPassed !== undefined && (
                  <p
                    className={cn(
                      "text-[11px] font-bold",
                      meritList.userPassed ? "text-success" : "text-warning"
                    )}
                  >
                    {meritList.userPassed ? "Passed Cutoff ✓" : "Below Cutoff"}
                  </p>
                )}
            </div>
          </section>
        )}

        {/* Subject-Wise Mark Sheet Table */}
        {Array.isArray(attempt.subjectMarkSheet) &&
          attempt.subjectMarkSheet.length > 0 && (
            <Card className="overflow-hidden rounded-lg border border-border/65 bg-surface-elevated py-0 shadow-2xs">
              <CardHeader className="flex flex-row items-center justify-between gap-2 border-b border-border/50 px-5 py-3.5">
                <div className="flex items-center gap-2">
                  <CheckCircle2
                    className="size-4 text-success"
                    aria-hidden="true"
                  />
                  <CardTitle className="font-display text-base font-bold text-foreground">
                    Subject-Wise Mark Sheet (বিষয়ভিত্তিক মার্কশিট)
                  </CardTitle>
                </div>
                <Badge
                  variant="outline"
                  className="rounded-sm text-xs font-bold tabular-nums"
                >
                  {attempt.subjectMarkSheet.length} subjects
                </Badge>
              </CardHeader>
              <CardContent className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-muted/35">
                      <TableHead className="px-4 font-extrabold">
                        বিষয় (Subject)
                      </TableHead>
                      <TableHead className="text-center font-extrabold text-success">
                        সঠিক
                      </TableHead>
                      <TableHead className="text-center font-extrabold text-destructive-text">
                        ভুল
                      </TableHead>
                      <TableHead className="hidden text-center font-extrabold sm:table-cell">
                        স্কিপড
                      </TableHead>
                      <TableHead className="px-4 text-right font-extrabold">
                        মার্ক
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody className="tabular-nums">
                    {attempt.subjectMarkSheet.map((row) => (
                      <TableRow key={row.subjectId}>
                        <TableCell className="px-4 font-bold text-foreground">
                          {row.subjectName}
                        </TableCell>
                        <TableCell className="text-center font-bold text-success">
                          {row.correct}
                        </TableCell>
                        <TableCell className="text-center font-bold text-destructive-text">
                          {row.wrong}
                        </TableCell>
                        <TableCell className="hidden text-center font-semibold text-muted-foreground sm:table-cell">
                          {row.skipped}
                        </TableCell>
                        <TableCell className="px-4 text-right font-extrabold text-foreground">
                          {formatCentiMarks(row.marksCenti)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          )}

        {/* Official Live Exam Merit List (shown once live exam concludes / publishes) */}
        {meritList && meritList.totalParticipants > 0 && (
          <Card className="overflow-hidden rounded-lg border border-border/65 bg-surface-elevated py-0 shadow-2xs">
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 border-b border-border/50 px-5 py-3.5">
              <div className="flex items-center gap-2.5">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-warning-subtle text-warning">
                  <Trophy
                    className="size-4"
                    strokeWidth={2.2}
                    aria-hidden="true"
                  />
                </span>
                <div>
                  <CardTitle className="font-display text-base font-bold text-foreground">
                    Official Live Merit List
                  </CardTitle>
                  <p className="text-xs font-medium text-muted-foreground tabular-nums">
                    {meritList.totalParticipants} ranked{" "}
                    {meritList.totalParticipants === 1
                      ? "candidate"
                      : "candidates"}{" "}
                    · Top {formatCentiMarks(meritList.topScoreCenti)} pts · Avg{" "}
                    {formatCentiMarks(meritList.avgScoreCenti)} pts
                  </p>
                </div>
              </div>

              {meritList.userRank !== null && (
                <div className="flex items-center gap-2 tabular-nums">
                  <Badge className="rounded-sm border border-primary/25 bg-accent px-2.5 py-0.5 text-xs font-bold text-accent-text">
                    Rank #{meritList.userRank} / {meritList.totalParticipants}
                  </Badge>
                  {meritList.percentile !== null && (
                    <Badge
                      variant="outline"
                      className="rounded-sm px-2 py-0.5 text-xs font-bold"
                    >
                      {meritList.percentile}th percentile
                    </Badge>
                  )}
                </div>
              )}
            </CardHeader>

            <CardContent className="p-0">
              <ol className="divide-y divide-border/50">
                {meritList.topScorers.map((entry) => (
                  <li
                    key={entry.userId}
                    className={cn(
                      "flex items-center justify-between gap-3 px-5 py-2.5 text-sm",
                      entry.isCurrentUser && "bg-accent/45"
                    )}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        className={cn(
                          "w-6 shrink-0 text-xs font-extrabold tabular-nums",
                          entry.rank === 1
                            ? "text-warning"
                            : entry.rank <= 3
                              ? "text-accent-text"
                              : "text-muted-foreground"
                        )}
                      >
                        #{entry.rank}
                      </span>
                      <span className="truncate font-bold text-foreground">
                        {entry.name}
                        {entry.isCurrentUser ? " (You)" : ""}
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-3 text-xs font-semibold text-muted-foreground tabular-nums sm:text-sm">
                      <span className="hidden sm:inline">
                        {entry.totalCorrect}✓ · {entry.totalWrong}✗ ·{" "}
                        {entry.durationSec}s
                      </span>
                      <span className="font-extrabold text-foreground">
                        {formatCentiMarks(entry.finalScoreCenti)} pts
                      </span>
                    </div>
                  </li>
                ))}
              </ol>
            </CardContent>
          </Card>
        )}

        {/* Unified Filter Toolbar */}
        <FilterToolbar
          aria-label="Filter graded questions"
          chips={resultChips}
          onResetAll={resetResultFilters}
        >
          <FilterSegmentGroup
            value={resultFilter}
            onValueChange={(value) => setResultFilter(value as ResultFilter)}
            options={resultSegments}
            ariaLabel="Filter graded questions by outcome"
          />

          <div className="flex flex-1 flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-end">
            <FilterSearchInput
              value={resultSearch}
              onChange={setResultSearch}
              placeholder="Search questions or explanations..."
              ariaLabel="Search graded questions"
            />

            <FilterPopover
              open={resultPopoverOpen}
              onOpenChange={setResultPopoverOpen}
              activeCount={resultPopoverCount}
              title="Review Filters"
              onClear={() => {
                setResultConfidence("ALL")
                setResultSavedOnly(false)
                setShowExplanations(true)
              }}
            >
              <FilterField label="Confidence">
                <Select
                  value={resultConfidence}
                  onValueChange={(val) =>
                    setResultConfidence(val as "ALL" | "SURE" | "GUESSED")
                  }
                >
                  <SelectTrigger
                    aria-label="Filter by confidence"
                    className="h-10 w-full rounded-md border-border bg-surface-elevated px-3 text-sm font-bold text-foreground"
                  >
                    <SelectValue placeholder="All" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem value="ALL">All Confidence</SelectItem>
                      <SelectItem value="SURE">Sure Only</SelectItem>
                      <SelectItem value="GUESSED">Guessed Only</SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </FilterField>

              <FilterField label="Bookmarked">
                <label className="flex h-10 cursor-pointer items-center justify-between gap-3 rounded-md border border-border bg-muted/35 px-3 text-sm font-bold text-foreground">
                  <span>Saved questions only</span>
                  <Switch
                    checked={resultSavedOnly}
                    onCheckedChange={setResultSavedOnly}
                    aria-label="Saved questions only"
                  />
                </label>
              </FilterField>

              <FilterField label="Display">
                <label className="flex h-10 cursor-pointer items-center justify-between gap-3 rounded-md border border-border bg-muted/35 px-3 text-sm font-bold text-foreground">
                  <span>Show explanations</span>
                  <Switch
                    checked={showExplanations}
                    onCheckedChange={setShowExplanations}
                    aria-label="Show explanations"
                  />
                </label>
              </FilterField>

              <Separator />

              <Button
                asChild
                variant="outline"
                size="sm"
                className="h-9 w-full justify-between rounded-md px-3 text-xs font-bold"
              >
                <Link href="/question-bank">
                  <span className="inline-flex items-center gap-1.5">
                    <Database className="size-3.5" aria-hidden="true" />
                    Question Bank
                  </span>
                  <ArrowRight className="size-3.5" aria-hidden="true" />
                </Link>
              </Button>
            </FilterPopover>
          </div>
        </FilterToolbar>

        {videoGate?.videoLesson && (
          <Dialog open={rewatchDialogOpen} onOpenChange={setRewatchDialogOpen}>
            <DialogContent className="max-w-3xl rounded-lg p-5">
              <DialogHeader>
                <DialogTitle>{videoGate.videoLesson.title}</DialogTitle>
                <DialogDescription>
                  Re-watch the YouTube lesson to strengthen concepts from missed
                  questions.
                </DialogDescription>
              </DialogHeader>
              <YouTubeLessonPlayer
                video={videoGate.videoLesson}
                initialProgress={videoGate.progress}
                requiredWatchPercent={videoGate.minVideoWatchPercent}
                requireWatch={false}
                onProgressChange={handleVideoProgressUpdate}
              />
            </DialogContent>
          </Dialog>
        )}

        {/* Single Seamless Editorial Answer Review Paper */}
        <section
          aria-label="Answer review"
          className={cn(
            "divide-y divide-border/55 overflow-hidden rounded-lg border border-border/65 bg-surface-elevated shadow-2xs",
            readingSurfaceClass(readingTheme)
          )}
        >
          {filteredGraded.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-3 px-6 py-12 text-center">
              <p className="font-display text-base font-bold text-foreground">
                No questions match this filter
              </p>
              <p className="text-sm font-medium text-muted-foreground">
                Switch tabs or clear your search to view all reviewed questions.
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-9 rounded-md font-bold"
                onClick={resetResultFilters}
              >
                <FilterX data-icon="inline-start" aria-hidden="true" />
                Reset Filters
              </Button>
            </div>
          ) : (
            filteredGraded.map((gq) => {
              const exp = explanations[gq.questionId]
              const statement = gq.statement || exp?.statement || ""
              const explanation = gq.explanation || exp?.explanation || ""
              const options = gq.options ?? exp?.options ?? []

              return (
                <article
                  key={gq.questionId}
                  className="px-5 py-5 sm:px-6"
                >
                  {/* Clean Question Header */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 flex-1 items-start gap-2.5">
                      <span
                        className={cn(
                          "mt-0.5 shrink-0 font-display text-sm font-extrabold tabular-nums sm:text-base",
                          gq.isCorrect === true
                            ? "text-success"
                            : gq.isCorrect === false
                              ? "text-destructive-text"
                              : "text-muted-foreground"
                        )}
                      >
                        {String(gq.position).padStart(2, "0")}.
                      </span>
                      <div className="min-w-0 flex-1">
                        <h2 className="text-sm leading-relaxed font-bold text-pretty wrap-anywhere text-foreground sm:text-base">
                          {statement}
                        </h2>
                        {gq.confidence === "GUESSED" && (
                          <span className="mt-1 inline-block text-xs font-semibold text-warning">
                            Marked as guessed
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-0.5">
                      <span
                        className={cn(
                          "mr-1 rounded-sm px-2 py-0.5 text-xs font-extrabold tabular-nums",
                          gq.isCorrect === true
                            ? "bg-success-subtle text-success"
                            : gq.isCorrect === false
                              ? "bg-destructive-subtle text-destructive-text"
                              : "bg-muted/60 text-muted-foreground"
                        )}
                      >
                        {gq.isCorrect === null
                          ? "Skipped"
                          : `${formatCentiMarks(gq.awardedMarksCenti)} pts`}
                      </span>
                      <QuestionAnalyticsButton
                        questionId={gq.questionId}
                        initialStats={gq.crowdStats}
                        statementHint={statement}
                      />
                      <PlayQuestionAudioButton
                        onPlay={() => {
                          const allAudio: AudioQuestionItem[] =
                            filteredGraded.map((item) => {
                              const itemExp = explanations[item.questionId]
                              const itemOpts =
                                item.options ?? itemExp?.options ?? []
                              const rightOpt = itemOpts.find(
                                (o) =>
                                  o.isCorrect ||
                                  o.optionKey === item.correctOptionKey
                              )
                              return {
                                id: item.questionId,
                                statement:
                                  item.statement || itemExp?.statement || "",
                                correctLabel: rightOpt?.label,
                                explanation:
                                  item.explanation || itemExp?.explanation || "",
                              }
                            })
                          const idx = allAudio.findIndex(
                            (a) => a.id === gq.questionId
                          )
                          setAudioQueue(allAudio)
                          setAudioStartIndex(Math.max(0, idx))
                        }}
                      />
                      <AskAiQuestionButton
                        statement={statement}
                        correctLabel={
                          options.find(
                            (o) =>
                              o.isCorrect || o.optionKey === gq.correctOptionKey
                          )?.label
                        }
                      />
                      <ReportQuestionButton
                        questionId={gq.questionId}
                        statementPreview={statement}
                      />
                      <AddToDeckButton questionId={gq.questionId} />
                      <FavoriteQuestionButton
                        saved={isBookmarked(gq.questionId)}
                        onToggle={() => toggleBookmark(gq.questionId)}
                      />
                    </div>
                  </div>

                  {/* Calm Borderless Single-Column Option List */}
                  {options.length > 0 && (
                    <ul className="mt-3.5 flex flex-col gap-1.5 sm:pl-7">
                      {options.map((opt) => {
                        const isSelected =
                          gq.selectedOptionKey === opt.optionKey
                        const isRight =
                          opt.isCorrect || opt.optionKey === gq.correctOptionKey
                        const isWrongPick = isSelected && !isRight

                        return (
                          <li
                            key={opt.optionKey}
                            className={cn(
                              "flex items-center justify-between gap-3 rounded-md px-3 py-2 text-sm",
                              isRight
                                ? "bg-success-subtle/75 font-semibold text-foreground"
                                : isWrongPick
                                  ? "bg-destructive-subtle/75 font-semibold text-foreground"
                                  : "text-muted-foreground"
                            )}
                          >
                            <span className="flex min-w-0 items-center gap-2.5">
                              <span
                                className={cn(
                                  "flex size-5 shrink-0 items-center justify-center rounded-full text-xs font-bold",
                                  isRight
                                    ? "bg-success text-success-subtle"
                                    : isWrongPick
                                      ? "bg-destructive text-destructive-foreground"
                                      : "border border-border/75 text-muted-foreground"
                                )}
                              >
                                {isRight ? (
                                  <Check
                                    className="size-3"
                                    strokeWidth={2.75}
                                    aria-hidden="true"
                                  />
                                ) : isWrongPick ? (
                                  <X
                                    className="size-3"
                                    strokeWidth={2.75}
                                    aria-hidden="true"
                                  />
                                ) : (
                                  formatOptionKeyLabel(
                                    opt.optionKey,
                                    optionLabelStyle,
                                    statement
                                  )
                                )}
                              </span>
                              <span className="leading-snug text-pretty wrap-anywhere">
                                {opt.label}
                              </span>
                            </span>

                            {isRight && (
                              <span className="shrink-0 text-xs font-bold text-success">
                                {isSelected ? "Your answer ✓" : "Correct"}
                              </span>
                            )}
                            {isWrongPick && (
                              <span className="shrink-0 text-xs font-bold text-destructive-text">
                                Your answer
                              </span>
                            )}
                          </li>
                        )
                      })}
                    </ul>
                  )}

                  {/* Quiet Editorial Explanation Note */}
                  {showExplanations && explanation && (
                    <div
                      className={cn(
                        "mt-3.5 rounded-md border-l-2 border-primary/45 bg-muted/40 px-3.5 py-2.5 text-pretty wrap-anywhere text-foreground sm:ml-7",
                        readingFontClass(readingFontScale)
                      )}
                    >
                      <p className="mb-1 text-xs font-bold text-accent-text">
                        Explanation
                      </p>
                      <SafeRichText as="div" content={explanation} />
                    </div>
                  )}
                </article>
              )
            })
          )}
        </section>

        {audioQueue && (
          <AudioStudyPlayer
            key={`${attemptId ?? "res"}-${audioStartIndex}-${audioQueue.length}`}
            queue={audioQueue}
            startIndex={audioStartIndex}
            onClose={() => setAudioQueue(null)}
          />
        )}
      </div>
    )
  }

  const mins = String(Math.floor(remainingSec / 60)).padStart(2, "0")
  const secs = String(remainingSec % 60).padStart(2, "0")
  const isLowTime = remainingSec <= 60
  const completionPct = Math.round(
    (answeredCount / Math.max(1, questions.length)) * 100
  )

  return (
    <div
      data-fullscreen={isFullscreen ? "true" : "false"}
      className={cn(
        "min-w-0",
        isFullscreen
          ? "fixed inset-0 z-50 overflow-y-auto bg-background px-4 py-5"
          : "py-1 pb-10"
      )}
    >
      {/* Single Seamless Editorial Exam Paper */}
      <div
        className={cn(
          "mx-auto w-full max-w-2xl min-w-0 rounded-lg border border-border/60 bg-surface-elevated shadow-2xs",
          readingSurfaceClass(readingTheme)
        )}
      >
        {/* Seamless Sticky Paper Header */}
        <header
          className={cn(
            "sticky z-20 rounded-t-lg border-b border-border/55 bg-surface-elevated/95 backdrop-blur-md",
            isFullscreen ? "top-0" : "top-16"
          )}
        >
          <div className="flex items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <h1 className="min-w-0 truncate font-display text-sm font-bold tracking-tight text-foreground">
                {examTitle}
              </h1>
              <span className="shrink-0 text-xs font-semibold text-muted-foreground tabular-nums">
                {answeredCount}/{questions.length}
              </span>
            </div>

            <div className="flex shrink-0 items-center gap-1">
              {/* Quiet Borderless Timer */}
              <div
                aria-label="Remaining time"
                className={cn(
                  "inline-flex h-8 items-center gap-1.5 rounded-md px-2 text-xs font-bold tabular-nums sm:text-sm",
                  isLowTime
                    ? "bg-destructive-subtle text-destructive-text"
                    : "text-foreground"
                )}
              >
                <Timer
                  className={cn(
                    "size-3.5 shrink-0",
                    isLowTime ? "text-destructive-text" : "text-muted-foreground"
                  )}
                  strokeWidth={2}
                  aria-hidden="true"
                />
                <span>
                  {mins}:{secs}
                </span>
              </div>

              {/* Minimal Icon Filter Popover */}
              <Popover
                open={filterPopoverOpen}
                onOpenChange={setFilterPopoverOpen}
              >
                <PopoverTrigger asChild>
                  <Button
                    type="button"
                    size="icon-xs"
                    variant="ghost"
                    title="Filter & Jump to Question"
                    aria-label="Filter exam questions"
                    className={cn(
                      "relative size-8 rounded-md",
                      liveFilter !== "ALL"
                        ? "bg-accent text-accent-text hover:bg-accent"
                        : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
                    )}
                  >
                    <SlidersHorizontal aria-hidden="true" />
                    {liveFilter !== "ALL" && (
                      <span
                        aria-hidden="true"
                        className="absolute top-1.5 right-1.5 size-1.5 rounded-full bg-primary"
                      />
                    )}
                  </Button>
                </PopoverTrigger>
                <PopoverContent
                  align="end"
                  className="w-72 gap-3 rounded-lg border border-border/70 bg-popover p-3.5 shadow-lg sm:w-80"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-sm font-bold text-foreground">
                      Filter Questions
                    </span>
                    {liveFilter !== "ALL" && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="xs"
                        className="h-7 rounded-md px-2 text-xs font-bold text-accent-text"
                        onClick={() => setLiveFilter("ALL")}
                      >
                        Reset
                      </Button>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        {
                          value: "ALL",
                          label: "All",
                          count: questions.length,
                        },
                        {
                          value: "UNANSWERED",
                          label: "Unanswered",
                          count: unansweredCount,
                        },
                        {
                          value: "ANSWERED",
                          label: "Answered",
                          count: answeredCount,
                        },
                        {
                          value: "SAVED",
                          label: "Saved",
                          count: savedCount,
                        },
                      ] as const
                    ).map((item) => {
                      const active = liveFilter === item.value
                      return (
                        <button
                          key={item.value}
                          type="button"
                          aria-pressed={active}
                          onClick={() => {
                            setLiveFilter(item.value)
                            setFilterPopoverOpen(false)
                          }}
                          className={cn(
                            "flex items-center justify-between rounded-md border px-2.5 py-2 text-xs font-semibold transition-colors",
                            active
                              ? "border-primary/45 bg-accent/65 font-bold text-accent-text"
                              : "border-transparent bg-muted/45 text-foreground hover:bg-muted/75"
                          )}
                        >
                          <span>{item.label}</span>
                          <span className="tabular-nums opacity-75">
                            {item.count}
                          </span>
                        </button>
                      )
                    })}
                  </div>

                  {questions.length > 1 && (
                    <>
                      <Separator />
                      <div className="flex flex-col gap-2">
                        <span className="text-xs font-semibold text-muted-foreground">
                          Jump to Question
                        </span>
                        <div className="grid max-h-40 grid-cols-6 gap-1.5 overflow-y-auto pr-0.5">
                          {questions.map((q, idx) => {
                            const isAns = q.selectedOptionKey !== null
                            const isSaved = isBookmarked(q.questionId)
                            return (
                              <button
                                key={q.questionId}
                                type="button"
                                onClick={() => {
                                  setLiveFilter("ALL")
                                  setFilterPopoverOpen(false)
                                  setTimeout(() => jumpToQuestion(idx), 40)
                                }}
                                aria-label={`Jump to question ${idx + 1}`}
                                className={cn(
                                  "flex h-8 items-center justify-center rounded-sm border text-xs font-bold tabular-nums transition-colors",
                                  isAns
                                    ? "border-success/35 bg-success-subtle text-success"
                                    : isSaved
                                      ? "border-warning/35 bg-warning-subtle text-warning"
                                      : "border-transparent bg-muted/45 text-foreground hover:bg-muted/75"
                                )}
                              >
                                {idx + 1}
                              </button>
                            )
                          })}
                        </div>
                      </div>
                    </>
                  )}
                </PopoverContent>
              </Popover>

              <ReadingComfortPopover compact />

              <Button
                type="button"
                size="icon-xs"
                variant="ghost"
                className="size-8 rounded-md text-muted-foreground hover:bg-muted/60 hover:text-foreground"
                title={isFullscreen ? "Exit Fullscreen" : "Fullscreen"}
                aria-label={isFullscreen ? "Exit Fullscreen" : "Fullscreen"}
                aria-pressed={isFullscreen}
                onClick={() => void toggleFullscreen()}
              >
                {isFullscreen ? (
                  <Minimize2 aria-hidden="true" />
                ) : (
                  <Maximize2 aria-hidden="true" />
                )}
              </Button>

              <Button
                type="button"
                size="xs"
                onClick={handleRequestSubmit}
                disabled={submitting}
                className="ml-1 h-8 rounded-md px-3.5 text-xs font-bold sm:text-sm"
              >
                {submitting && <Spinner data-icon="inline-start" />}
                {submitting ? "Submitting..." : "Submit"}
              </Button>
            </div>
          </div>

          {/* Razor-Thin Live Completion Line */}
          <div aria-hidden="true" className="h-0.5 w-full bg-border/35">
            <div
              className="h-full bg-primary transition-[width] duration-300 ease-out"
              style={{ width: `${completionPct}%` }}
            />
          </div>
        </header>

        {error && (
          <div className="border-b border-border/50 px-4 py-3 sm:px-6">
            <Alert variant="destructive" role="alert">
              <AlertDescription className="text-sm font-semibold">
                {error}
              </AlertDescription>
            </Alert>
          </div>
        )}

        {/* Dismissible Marking Scheme Notice Banner */}
        {!markingBannerDismissed && (
          <div className="flex items-center justify-between gap-2 border-b border-warning/25 bg-warning-subtle/60 px-4 py-2 text-xs font-bold text-warning sm:px-6">
            <span className="flex items-center gap-2">
              <Bell className="size-3.5 shrink-0" aria-hidden="true" />
              <span>
                প্রতি প্রশ্নের মান +{formatCentiMarks(marksPerCorrectCenti)}
                {negativeMarkCenti > 0
                  ? ` ও ভুল উত্তরের জন্য −${formatCentiMarks(negativeMarkCenti)} কাটা যাবে।`
                  : " (কোনো নেগেটিভ মার্কিং নেই)।"}
                {selectedExamMode === "OMR" ? " · OMR Mode Active" : ""}
              </span>
            </span>
            <div className="flex shrink-0 items-center gap-1">
              {selectedExamMode === "OMR" && (
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  onClick={() => setOmrSheetOpen(true)}
                  className="h-6 rounded-sm px-2 text-xs font-extrabold text-warning hover:bg-warning/15"
                >
                  <Printer className="size-3" aria-hidden="true" />
                  OMR
                </Button>
              )}
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                aria-label="Dismiss marking notice"
                onClick={() => setMarkingBannerDismissed(true)}
                className="size-6 rounded-sm text-warning hover:bg-warning/15"
              >
                <X className="size-3.5" aria-hidden="true" />
              </Button>
            </div>
          </div>
        )}

        {/* Subtle Active Filter Strip */}
        {liveFilter !== "ALL" && (
          <div className="flex items-center justify-between gap-2 border-b border-border/50 bg-accent/30 px-4 py-2 text-xs font-semibold text-foreground sm:px-6">
            <span>
              Showing{" "}
              <strong className="font-bold tabular-nums">
                {visibleQuestions.length}
              </strong>{" "}
              {LIVE_FILTER_LABELS[liveFilter].toLowerCase()}{" "}
              {visibleQuestions.length === 1 ? "question" : "questions"}
            </span>
            <Button
              type="button"
              variant="ghost"
              size="xs"
              className="h-7 rounded-md px-2 text-xs font-bold text-accent-text"
              onClick={() => setLiveFilter("ALL")}
            >
              <X data-icon="inline-start" aria-hidden="true" />
              Show all
            </Button>
          </div>
        )}

        {/* Seamless Paper Questions List (Hairline Dividers, Zero Box Clutter) */}
        {visibleQuestions.length === 0 ? (
          <div className="flex flex-col items-center gap-3 px-6 py-12 text-center">
            <p className="text-sm font-semibold text-muted-foreground">
              No {LIVE_FILTER_LABELS[liveFilter].toLowerCase()} questions.
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-9 rounded-md text-sm font-bold"
              onClick={() => setLiveFilter("ALL")}
            >
              Show All Questions
            </Button>
          </div>
        ) : (
          <div className="divide-y divide-border/50">
            {visibleQuestions.map(({ question: q, originalIdx: idx }) => {
              const isAnswered = q.selectedOptionKey !== null
              return (
                <article
                  key={q.questionId}
                  id={`exam-question-${idx}`}
                  onClick={() => setActiveIdx(idx)}
                  onFocusCapture={() => setActiveIdx(idx)}
                  className="scroll-mt-28 px-4 py-5 sm:px-6 sm:py-6"
                >
                  <div className="mb-3.5 flex items-start justify-between gap-3">
                    <h2
                      className={cn(
                        "flex min-w-0 flex-1 items-baseline gap-2 leading-relaxed font-semibold text-pretty wrap-anywhere text-foreground",
                        readingFontClass(readingFontScale)
                      )}
                    >
                      <span
                        className={cn(
                          "shrink-0 text-xs font-bold tabular-nums sm:text-sm",
                          isAnswered ? "text-primary" : "text-muted-foreground"
                        )}
                      >
                        {formatQuestionNumber(
                          idx + 1,
                          optionLabelStyle,
                          q.statement
                        )}
                      </span>
                      <span>{q.statement}</span>
                    </h2>
                    <div className="shrink-0 opacity-55 transition-opacity hover:opacity-100 focus-within:opacity-100">
                      <FavoriteQuestionButton
                        saved={isBookmarked(q.questionId)}
                        onToggle={() => toggleBookmark(q.questionId)}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 sm:gap-2.5">
                    {q.optionOrder.map((opt) => {
                      const selected = q.selectedOptionKey === opt.optionKey
                      return (
                        <button
                          key={opt.optionKey}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            selectOptionForQuestion(idx, opt.optionKey)
                          }}
                          aria-pressed={selected}
                          className={cn(
                            "group flex min-h-10 w-full items-center gap-3 rounded-lg border px-3.5 py-2.5 text-left transition-[background-color,border-color,color] duration-150 ease-out focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                            readingFontClass(readingFontScale),
                            selected
                              ? "border-primary bg-accent/60 font-semibold text-foreground"
                              : "border-border/55 bg-surface-elevated font-normal text-foreground hover:border-primary/35 hover:bg-muted/35"
                          )}
                        >
                          <span
                            className={cn(
                              "flex size-6 shrink-0 items-center justify-center rounded-full border text-xs font-bold transition-colors",
                              selected
                                ? "border-primary bg-primary text-primary-foreground"
                                : "border-border/80 bg-transparent text-muted-foreground group-hover:border-primary/45 group-hover:text-foreground"
                            )}
                          >
                            {formatOptionKeyLabel(
                              opt.optionKey,
                              optionLabelStyle,
                              q.statement
                            )}
                          </span>
                          <span className="flex-1 leading-snug text-pretty wrap-anywhere">
                            {opt.label}
                          </span>
                          {selected && (
                            <Check
                              className="size-4 shrink-0 text-primary"
                              strokeWidth={2.5}
                              aria-hidden="true"
                            />
                          )}
                        </button>
                      )
                    })}
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </div>

      {/* Unanswered Questions Confirmation Dialog */}
      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent className="rounded-lg border border-border bg-surface-elevated p-5 sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-display text-lg font-extrabold">
              Submit exam with unanswered questions?
            </DialogTitle>
            <DialogDescription className="text-sm font-medium">
              You answered {answeredCount} of {questions.length} questions (
              {unansweredCount} remaining). Submitting locks your answers for
              immediate grading.
            </DialogDescription>
          </DialogHeader>

          <div className="grid grid-cols-2 gap-2.5 py-1.5 text-center">
            <div className="rounded-md border border-success/25 bg-success-subtle p-3">
              <p className="text-xl font-extrabold text-success tabular-nums">
                {answeredCount}
              </p>
              <p className="text-xs font-bold text-success">Answered</p>
            </div>
            <div className="rounded-md border border-warning/25 bg-warning-subtle p-3">
              <p className="text-xl font-extrabold text-warning tabular-nums">
                {unansweredCount}
              </p>
              <p className="text-xs font-bold text-warning">Unanswered</p>
            </div>
          </div>

          <DialogFooter className="gap-2 sm:justify-between">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-10 rounded-md px-4 text-sm font-bold"
              onClick={jumpToFirstUnanswered}
            >
              Review Unanswered
            </Button>
            <Button
              type="button"
              size="sm"
              className="h-10 rounded-md px-4 text-sm font-extrabold"
              disabled={submitting}
              onClick={() => void performSubmit("SUBMITTED")}
            >
              {submitting && <Spinner data-icon="inline-start" />}
              {submitting ? "Submitting..." : "Confirm & Submit"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <PrintableOmrDialog
        open={omrSheetOpen}
        onOpenChange={setOmrSheetOpen}
        totalQuestions={Math.max(20, questions.length || videoGate?.questionCount || 200)}
        examTitle={examTitle || "Vittimul MCQ OMR Sheet"}
      />
    </div>
  )
}
