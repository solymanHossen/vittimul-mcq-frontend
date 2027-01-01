"use client"

import { CARD_SURFACE_CLASS } from "@/components/ui/card-styles"
import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { Controller, useWatch } from "react-hook-form"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import api, { ApiError } from "@/lib/api"
import { queryKeys } from "@/lib/query-client"
import { cn } from "@/lib/utils"
import { useZodForm } from "@/hooks/use-zod-form"
import {
  createChallengeFormSchema,
  joinChallengeFormSchema,
  quickBattleSetupFormSchema,
  type CreateChallengeFormValues,
  type JoinChallengeFormValues,
  type QuickBattleSetupFormValues,
} from "@/lib/validators/forms"
import { SafeRichText } from "@/components/ui/safe-rich-text"
import { formatCentiMarks } from "@/lib/engine/scoring"
import type {
  BattleMatch,
  Exam,
  FriendChallenge,
  QuestionOption,
  Subject,
  Topic,
} from "@/types/domain"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { EmptyState } from "@/components/ui/empty-state"
import { QueryErrorAlert } from "@/components/ui/query-error-alert"
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import {
  FilterField,
  FilterPopover,
  FilterSearchInput,
  FilterSegmentGroup,
  FilterToolbar,
  type ActiveFilterChip,
} from "@/components/ui/filter-toolbar"
import { Input } from "@/components/ui/input"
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
import { Slider } from "@/components/ui/slider"
import { Spinner } from "@/components/ui/spinner"
import {
  ArrowRight,
  BookMarked,
  Check,
  Copy,
  Flame,
  Hash,
  Plus,
  Swords,
  ThumbsUp,
  Trophy,
  Users,
  Zap,
} from "lucide-react"

interface MnemonicItem {
  id: string
  questionId: string
  authorName: string
  content: string
  upvotesCount: number
  upvotedByMe: boolean
  status: string
}

interface ActiveBattleQuestion {
  id: string
  statement: string
  options: Array<{ optionKey: QuestionOption["optionKey"]; label: string; order: number }>
}

interface ActiveBattleState {
  battleId: string
  battleToken: string
  opponent: { name: string; handle: string }
  subjectName: string
  topicName: string
  questions: ActiveBattleQuestion[]
  answers: Array<{ questionId: string; optionKey: QuestionOption["optionKey"] }>
  currentIndex: number
  userScore: number
  opponentScore: number
  selectedKey: string | null
  correctKey: string | null
  explanation: string | null
  checkingAnswer: boolean
  finished: boolean
  recordedMatch?: BattleMatch
}

interface ChallengesClientProps {
  currentUserName?: string
}

type ArenaSection = "ALL" | "BATTLES" | "ROOMS" | "MNEMONICS"

const EMPTY_CHALLENGES: FriendChallenge[] = []
const EMPTY_EXAMS: Exam[] = []
const EMPTY_MNEMONICS: MnemonicItem[] = []
const EMPTY_MATCHES: BattleMatch[] = []
const EMPTY_SUBJECTS: Subject[] = []
const EMPTY_TOPICS: Topic[] = []

export function ChallengesClient({
  currentUserName = "You",
}: ChallengesClientProps) {
  const queryClient = useQueryClient()
  const [section, setSection] = useState<ArenaSection>("ALL")
  const [searchQuery, setSearchQuery] = useState("")
  const [roomStatusFilter, setRoomStatusFilter] = useState("ALL")
  const [matchOutcomeFilter, setMatchOutcomeFilter] = useState("ALL")
  const [filtersOpen, setFiltersOpen] = useState(false)

  const [copiedCode, setCopiedCode] = useState<string | null>(null)
  const [message, setMessage] = useState("")
  const [error, setError] = useState("")

  const [setupOpen, setSetupOpen] = useState(false)
  const [completingBattle, setCompletingBattle] = useState(false)
  const [activeBattle, setActiveBattle] = useState<ActiveBattleState | null>(
    null
  )

  const joinForm = useZodForm<JoinChallengeFormValues>(
    joinChallengeFormSchema,
    {
      defaultValues: { inviteCode: "" },
    }
  )

  const createChallengeForm = useZodForm<CreateChallengeFormValues>(
    createChallengeFormSchema,
    {
      defaultValues: { examId: "" },
    }
  )

  const battleSetupForm = useZodForm<QuickBattleSetupFormValues>(
    quickBattleSetupFormSchema,
    {
      defaultValues: {
        subjectId: "ALL",
        topicId: "ALL",
        questionCount: 15,
      },
    }
  )
  const watchedBattleSubjectId =
    useWatch({ control: battleSetupForm.control, name: "subjectId" }) ?? "ALL"
  const watchedBattleQuestionCount =
    useWatch({ control: battleSetupForm.control, name: "questionCount" }) ?? 15

  const challengesQuery = useQuery({
    queryKey: queryKeys.challenges.all,
    queryFn: async ({ signal }) => {
      const res = await api.get<{ challenges: FriendChallenge[] }>(
        "/challenges",
        { signal }
      )
      return res.data.challenges ?? []
    },
  })

  const mnemonicsQuery = useQuery({
    queryKey: queryKeys.mnemonics.all,
    queryFn: async ({ signal }) => {
      const res = await api.get<{ mnemonics: MnemonicItem[] }>("/mnemonics", {
        signal,
      })
      return res.data.mnemonics ?? []
    },
  })

  const examsQuery = useQuery({
    queryKey: queryKeys.exams.list({}),
    queryFn: async ({ signal }) => {
      const res = await api.get<{ exams: Exam[] }>("/exams", { signal })
      return res.data.exams ?? []
    },
  })

  const battlesQuery = useQuery({
    queryKey: ["battles"] as const,
    queryFn: async ({ signal }) => {
      const res = await api.get<{ matches: BattleMatch[] }>("/battles", {
        signal,
      })
      return res.data.matches ?? []
    },
  })

  const curriculumQuery = useQuery({
    queryKey: queryKeys.curriculum.list({}),
    queryFn: async ({ signal }) => {
      const res = await api.get<{ subjects: Subject[]; topics: Topic[] }>(
        "/curriculum",
        { signal }
      )
      return res.data
    },
  })

  const challenges = challengesQuery.data ?? EMPTY_CHALLENGES
  const mnemonics = mnemonicsQuery.data ?? EMPTY_MNEMONICS
  const exams = examsQuery.data ?? EMPTY_EXAMS
  const eligibleChallengeExams = useMemo(
    () => exams.filter((e) => e.type !== "LIVE_MODEL_TEST"),
    [exams]
  )
  const matches = battlesQuery.data ?? EMPTY_MATCHES
  const subjects = curriculumQuery.data?.subjects ?? EMPTY_SUBJECTS
  const topics = curriculumQuery.data?.topics ?? EMPTY_TOPICS
  const watchedChallengeExamId =
    useWatch({ control: createChallengeForm.control, name: "examId" }) ?? ""
  const defaultEligibleExamId = eligibleChallengeExams[0]?.id ?? ""

  useEffect(() => {
    if (
      defaultEligibleExamId &&
      (!watchedChallengeExamId ||
        !eligibleChallengeExams.some((e) => e.id === watchedChallengeExamId))
    ) {
      createChallengeForm.setValue("examId", defaultEligibleExamId)
    }
  }, [
    defaultEligibleExamId,
    watchedChallengeExamId,
    eligibleChallengeExams,
    createChallengeForm,
  ])
  const loading =
    (challengesQuery.isPending && !challengesQuery.data) ||
    (examsQuery.isPending && !examsQuery.data)

  const battleSummary = useMemo(() => {
    const wins = matches.filter((m) => m.outcome === "WIN").length
    const xp = matches.reduce((sum, m) => sum + (m.xpEarned ?? 0), 0)
    const openRooms = challenges.filter((c) => c.status === "OPEN").length
    const winRate =
      matches.length > 0 ? Math.round((wins / matches.length) * 100) : 0
    return { wins, xp, openRooms, winRate }
  }, [matches, challenges])

  const normalizedSearch = searchQuery.trim().toLowerCase()

  const filteredMatches = useMemo(() => {
    return matches.filter((m) => {
      if (matchOutcomeFilter !== "ALL" && m.outcome !== matchOutcomeFilter) {
        return false
      }
      if (!normalizedSearch) return true
      return (
        m.opponentName.toLowerCase().includes(normalizedSearch) ||
        m.subjectName.toLowerCase().includes(normalizedSearch)
      )
    })
  }, [matches, matchOutcomeFilter, normalizedSearch])

  const filteredChallenges = useMemo(() => {
    return challenges.filter((c) => {
      if (roomStatusFilter !== "ALL" && c.status !== roomStatusFilter) {
        return false
      }
      if (!normalizedSearch) return true
      return (
        c.examTitle.toLowerCase().includes(normalizedSearch) ||
        c.hostName.toLowerCase().includes(normalizedSearch) ||
        c.inviteCode.toLowerCase().includes(normalizedSearch)
      )
    })
  }, [challenges, roomStatusFilter, normalizedSearch])

  const filteredMnemonics = useMemo(() => {
    if (!normalizedSearch) return mnemonics
    return mnemonics.filter(
      (m) =>
        m.content.toLowerCase().includes(normalizedSearch) ||
        m.authorName.toLowerCase().includes(normalizedSearch)
    )
  }, [mnemonics, normalizedSearch])

  const filteredBattleTopics = useMemo(() => {
    if (watchedBattleSubjectId === "ALL") return topics
    return topics.filter((t) => t.subjectId === watchedBattleSubjectId)
  }, [topics, watchedBattleSubjectId])

  const activeFacetCount = [
    roomStatusFilter !== "ALL",
    matchOutcomeFilter !== "ALL",
  ].filter(Boolean).length

  const activeChips: ActiveFilterChip[] = []
  if (section !== "ALL") {
    const labelMap: Record<ArenaSection, string> = {
      ALL: "All",
      BATTLES: "1v1 Battles",
      ROOMS: "Friend Rooms",
      MNEMONICS: "Mnemonics",
    }
    activeChips.push({
      key: "section",
      label: `View: ${labelMap[section]}`,
      onClear: () => setSection("ALL"),
    })
  }
  if (roomStatusFilter !== "ALL") {
    activeChips.push({
      key: "roomStatus",
      label: `Room: ${roomStatusFilter}`,
      onClear: () => setRoomStatusFilter("ALL"),
    })
  }
  if (matchOutcomeFilter !== "ALL") {
    activeChips.push({
      key: "matchOutcome",
      label: `Outcome: ${matchOutcomeFilter}`,
      onClear: () => setMatchOutcomeFilter("ALL"),
    })
  }
  if (searchQuery.trim()) {
    activeChips.push({
      key: "search",
      label: `Search: "${searchQuery.trim()}"`,
      onClear: () => setSearchQuery(""),
    })
  }

  const resetAllFilters = () => {
    setSection("ALL")
    setSearchQuery("")
    setRoomStatusFilter("ALL")
    setMatchOutcomeFilter("ALL")
  }

  const reload = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.challenges.all }),
      queryClient.invalidateQueries({ queryKey: queryKeys.mnemonics.all }),
      queryClient.invalidateQueries({ queryKey: queryKeys.exams.all }),
      queryClient.invalidateQueries({ queryKey: ["battles"] }),
    ])
  }

  const startMatchmaking = async (values: QuickBattleSetupFormValues) => {
    setError("")
    try {
      const { data } = await api.post<{
        battleId: string
        battleToken: string
        opponent: { name: string; handle: string }
        subjectName: string
        topicName: string
        questions: ActiveBattleQuestion[]
      }>("/battles", {
        action: "START",
        subjectId: values.subjectId !== "ALL" ? values.subjectId : undefined,
        topicId: values.topicId !== "ALL" ? values.topicId : undefined,
        questionCount: values.questionCount,
      })
      setSetupOpen(false)
      setSection("ALL")
      setActiveBattle({
        battleId: data.battleId,
        battleToken: data.battleToken,
        opponent: data.opponent,
        subjectName: data.subjectName,
        topicName: data.topicName,
        questions: data.questions,
        answers: [],
        currentIndex: 0,
        userScore: 0,
        opponentScore: 0,
        selectedKey: null,
        correctKey: null,
        explanation: null,
        checkingAnswer: false,
        finished: false,
      })
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Unable to start matchmaking right now."
      )
    }
  }

  const answerBattleQuestion = async (
    optionKey: QuestionOption["optionKey"]
  ) => {
    if (
      !activeBattle ||
      activeBattle.selectedKey ||
      activeBattle.checkingAnswer ||
      activeBattle.finished
    ) {
      return
    }
    const q = activeBattle.questions[activeBattle.currentIndex]
    if (!q) return

    setActiveBattle((prev) =>
      prev ? { ...prev, checkingAnswer: true, selectedKey: optionKey } : null
    )

    try {
      const { data } = await api.post<{
        correctOptionKey: QuestionOption["optionKey"]
        isCorrect: boolean
        explanation: string
        opponentGotIt: boolean
      }>("/battles", {
        action: "ANSWER",
        battleToken: activeBattle.battleToken,
        questionId: q.id,
        optionKey,
      })

      const nextUserScore = activeBattle.userScore + (data.isCorrect ? 1 : 0)
      const nextOpponentScore =
        activeBattle.opponentScore + (data.opponentGotIt ? 1 : 0)
      const nextAnswers = [
        ...activeBattle.answers,
        { questionId: q.id, optionKey },
      ]
      const isLast =
        activeBattle.currentIndex >= activeBattle.questions.length - 1

      setActiveBattle((prev) =>
        prev
          ? {
              ...prev,
              checkingAnswer: false,
              correctKey: data.correctOptionKey,
              explanation: data.explanation,
              userScore: nextUserScore,
              opponentScore: nextOpponentScore,
              answers: nextAnswers,
            }
          : null
      )

      if (isLast) {
        setCompletingBattle(true)
        try {
          const res = await api.post<{ match: BattleMatch }>("/battles", {
            action: "COMPLETE",
            battleToken: activeBattle.battleToken,
            answers: nextAnswers,
          })
          setActiveBattle((prev) =>
            prev
              ? { ...prev, finished: true, recordedMatch: res.data.match }
              : null
          )
          queryClient.setQueryData<BattleMatch[]>(["battles"], (prev) => [
            res.data.match,
            ...(prev ?? []),
          ])
          void Promise.all([
            queryClient.invalidateQueries({
              queryKey: queryKeys.workspaceSummary(true),
            }),
            queryClient.invalidateQueries({
              queryKey: queryKeys.workspaceSummary(false),
            }),
            queryClient.invalidateQueries({
              queryKey: queryKeys.leaderboard.all,
            }),
          ])
        } finally {
          setCompletingBattle(false)
        }
      }
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Unable to verify battle answer right now."
      )
      setActiveBattle((prev) =>
        prev
          ? {
              ...prev,
              checkingAnswer: false,
              selectedKey: prev.correctKey ? prev.selectedKey : null,
            }
          : null
      )
    }
  }

  const retryCompleteBattle = async () => {
    if (!activeBattle || completingBattle) return
    setError("")
    setCompletingBattle(true)
    try {
      const res = await api.post<{ match: BattleMatch }>("/battles", {
        action: "COMPLETE",
        battleToken: activeBattle.battleToken,
        answers: activeBattle.answers,
      })
      setActiveBattle((prev) =>
        prev
          ? { ...prev, finished: true, recordedMatch: res.data.match }
          : null
      )
      queryClient.setQueryData<BattleMatch[]>(["battles"], (prev) => [
        res.data.match,
        ...(prev ?? []),
      ])
      void Promise.all([
        queryClient.invalidateQueries({
          queryKey: queryKeys.workspaceSummary(true),
        }),
        queryClient.invalidateQueries({
          queryKey: queryKeys.workspaceSummary(false),
        }),
        queryClient.invalidateQueries({
          queryKey: queryKeys.leaderboard.all,
        }),
      ])
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Unable to record battle result. Please try again."
      )
    } finally {
      setCompletingBattle(false)
    }
  }

  const nextBattleQuestion = () => {
    setActiveBattle((prev) => {
      if (!prev) return null
      if (prev.currentIndex >= prev.questions.length - 1) return prev
      return {
        ...prev,
        currentIndex: prev.currentIndex + 1,
        selectedKey: null,
        correctKey: null,
        explanation: null,
        checkingAnswer: false,
      }
    })
  }

  const createChallenge = async (values: CreateChallengeFormValues) => {
    setError("")
    setMessage("")
    try {
      const { data } = await api.post<{ challenge: FriendChallenge }>(
        "/challenges",
        { examId: values.examId }
      )
      setMessage(`Challenge created. Invite code: ${data.challenge.inviteCode}`)
      await reload()
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Could not create challenge."
      )
    }
  }

  const joinChallenge = async (values: JoinChallengeFormValues) => {
    setError("")
    setMessage("")
    try {
      const { data } = await api.post<{ challenge: FriendChallenge }>(
        `/challenges/${encodeURIComponent(values.inviteCode.trim())}/join`
      )
      setMessage(`Joined challenge: ${data.challenge.examTitle}`)
      joinForm.reset({ inviteCode: "" })
      await reload()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not join room.")
    }
  }

  const copyCode = async (code: string) => {
    try {
      await navigator.clipboard?.writeText(code)
      setCopiedCode(code)
      setTimeout(() => setCopiedCode(null), 1500)
    } catch {
      // Clipboard unavailable
    }
  }

  const toggleVote = async (id: string) => {
    try {
      await api.post(`/mnemonics/${id}/vote`)
      await reload()
    } catch (err) {
      toast.error(
        err instanceof ApiError
          ? err.message
          : "Could not update mnemonic vote right now."
      )
    }
  }

  if (loading) {
    return (
      <div
        className="flex w-full min-w-0 flex-col gap-5"
        role="status"
        aria-label="Loading challenges"
        aria-busy="true"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Skeleton className="h-11 w-80 rounded-lg" />
          <Skeleton className="h-11 w-72 rounded-md" />
        </div>
        <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-32 rounded-lg" />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
          <Skeleton className="h-72 rounded-lg xl:col-span-8" />
          <Skeleton className="h-72 rounded-lg xl:col-span-4" />
        </div>
      </div>
    )
  }

  const showBattles = section === "ALL" || section === "BATTLES"
  const showRooms = section === "ALL" || section === "ROOMS"
  const showMnemonics = section === "ALL" || section === "MNEMONICS"

  return (
    <div className="flex w-full min-w-0 flex-col gap-5">
      <h1 className="sr-only">Battle Arena</h1>

      {(challengesQuery.isError ||
        mnemonicsQuery.isError ||
        examsQuery.isError ||
        battlesQuery.isError ||
        curriculumQuery.isError) && (
        <QueryErrorAlert
          title="Some arena data could not load"
          description="Battles, friend rooms, or mnemonics are temporarily unavailable."
          onRetry={() => {
            if (challengesQuery.isError) void challengesQuery.refetch()
            if (mnemonicsQuery.isError) void mnemonicsQuery.refetch()
            if (examsQuery.isError) void examsQuery.refetch()
            if (battlesQuery.isError) void battlesQuery.refetch()
            if (curriculumQuery.isError) void curriculumQuery.refetch()
          }}
        />
      )}

      {/* Unified Filter Toolbar + Quick Battle CTA */}
      <FilterToolbar
        aria-label="Filter battle arena"
        chips={activeChips}
        onResetAll={resetAllFilters}
      >
        <FilterSegmentGroup
          value={section}
          onValueChange={(v) => setSection(v as ArenaSection)}
          ariaLabel="Arena sections"
          options={[
            { value: "ALL", label: "All" },
            { value: "BATTLES", label: "1v1 Battles", count: matches.length },
            { value: "ROOMS", label: "Friend Rooms", count: challenges.length },
            { value: "MNEMONICS", label: "Mnemonics", count: mnemonics.length },
          ]}
        />

        <div className="flex flex-1 flex-col gap-2.5 sm:flex-row sm:items-center xl:max-w-2xl xl:justify-end">
          <FilterSearchInput
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder="Search rooms, matches, or tips..."
            ariaLabel="Search battle arena"
          />

          <div className="flex items-center gap-2">
            <FilterPopover
              open={filtersOpen}
              onOpenChange={setFiltersOpen}
              activeCount={activeFacetCount}
              title="Filter Arena"
              onClear={() => {
                setRoomStatusFilter("ALL")
                setMatchOutcomeFilter("ALL")
              }}
            >
              <FilterField label="Room Status">
                <Select
                  value={roomStatusFilter}
                  onValueChange={setRoomStatusFilter}
                >
                  <SelectTrigger
                    aria-label="Filter by room status"
                    className="h-10 w-full rounded-md border-border bg-surface-elevated px-3 text-sm font-bold text-foreground"
                  >
                    <SelectValue placeholder="All Rooms" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem value="ALL">All Rooms</SelectItem>
                      <SelectItem value="OPEN">Open Rooms</SelectItem>
                      <SelectItem value="CLOSED">Closed Rooms</SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </FilterField>

              <FilterField label="Battle Outcome">
                <Select
                  value={matchOutcomeFilter}
                  onValueChange={setMatchOutcomeFilter}
                >
                  <SelectTrigger
                    aria-label="Filter by battle outcome"
                    className="h-10 w-full rounded-md border-border bg-surface-elevated px-3 text-sm font-bold text-foreground"
                  >
                    <SelectValue placeholder="All Outcomes" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem value="ALL">All Outcomes</SelectItem>
                      <SelectItem value="WIN">Wins</SelectItem>
                      <SelectItem value="LOSS">Losses</SelectItem>
                      <SelectItem value="DRAW">Draws</SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </FilterField>
            </FilterPopover>

            <Button
              type="button"
              size="sm"
              className="h-11 shrink-0 rounded-md px-5 text-sm font-extrabold sm:text-base"
              onClick={() => setSetupOpen(true)}
            >
              <Swords data-icon="inline-start" aria-hidden="true" />
              Quick Battle
            </Button>
          </div>
        </div>
      </FilterToolbar>

      {error && (
        <Alert variant="destructive" role="alert" className="rounded-lg">
          <AlertDescription className="text-sm font-bold sm:text-base">
            {error}
          </AlertDescription>
        </Alert>
      )}
      {message && (
        <Alert className="rounded-lg border-success/30 bg-success-subtle text-foreground">
          <AlertDescription className="text-sm font-bold text-success sm:text-base">
            {message}
          </AlertDescription>
        </Alert>
      )}

      {/* Bold Battle KPI Row */}
      <section
        aria-label="Battle statistics"
        className="grid grid-cols-2 gap-4 xl:grid-cols-4"
      >
        <div
          className={cn(
            CARD_SURFACE_CLASS,
            "flex min-w-0 flex-col justify-between gap-3 p-4 sm:p-5"
          )}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-sm font-extrabold text-muted-foreground">
              Matches Played
            </span>
            <Swords
              className="size-5 shrink-0 text-accent-text"
              aria-hidden="true"
            />
          </div>
          <p className="font-display text-3xl leading-none font-extrabold tracking-tight text-accent-text tabular-nums sm:text-4xl">
            {matches.length}
          </p>
        </div>

        <div
          className={cn(
            CARD_SURFACE_CLASS,
            "flex min-w-0 flex-col justify-between gap-3 p-4 sm:p-5"
          )}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-sm font-extrabold text-muted-foreground">
              Battles Won
            </span>
            <Trophy
              className="size-5 shrink-0 text-warning"
              aria-hidden="true"
            />
          </div>
          <div className="flex flex-wrap items-baseline gap-2">
            <p className="font-display text-3xl leading-none font-extrabold tracking-tight text-warning tabular-nums sm:text-4xl">
              {battleSummary.wins}
            </p>
            <span className="text-sm font-semibold text-muted-foreground">
              {matches.length > 0
                ? `${battleSummary.winRate}% win rate`
                : "Play 1v1"}
            </span>
          </div>
        </div>

        <div
          className={cn(
            CARD_SURFACE_CLASS,
            "flex min-w-0 flex-col justify-between gap-3 p-4 sm:p-5"
          )}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-sm font-extrabold text-muted-foreground">
              Battle XP
            </span>
            <Zap
              className="size-5 shrink-0 text-success"
              aria-hidden="true"
            />
          </div>
          <div className="flex flex-wrap items-baseline gap-1.5">
            <p className="font-display text-3xl leading-none font-extrabold tracking-tight text-success tabular-nums sm:text-4xl">
              {battleSummary.xp.toLocaleString()}
            </p>
            <span className="text-sm font-extrabold text-muted-foreground">
              XP
            </span>
          </div>
        </div>

        <div
          className={cn(
            CARD_SURFACE_CLASS,
            "flex min-w-0 flex-col justify-between gap-3 p-4 sm:p-5"
          )}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-sm font-extrabold text-muted-foreground">
              Open Rooms
            </span>
            <Users
              className="size-5 shrink-0 text-foreground"
              aria-hidden="true"
            />
          </div>
          <p className="font-display text-3xl leading-none font-extrabold tracking-tight text-foreground tabular-nums sm:text-4xl">
            {battleSummary.openRooms}
          </p>
        </div>
      </section>

      {/* 1v1 Live Battle Arena Stage + Recent Matches */}
      {showBattles && (
        <section
          aria-label="1v1 Battle arena"
          className="grid grid-cols-1 items-start gap-5 xl:grid-cols-12"
        >
          <div
            className={cn(
              CARD_SURFACE_CLASS,
              "flex min-w-0 flex-col gap-5 p-4 sm:p-5 xl:col-span-8"
            )}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <Swords
                  className="size-6 shrink-0 text-accent-text"
                  strokeWidth={2.2}
                  aria-hidden="true"
                />
                <h2 className="font-display text-xl leading-snug font-extrabold tracking-tight text-foreground sm:text-2xl">
                  1v1 Battle Arena
                </h2>
                <Badge
                  variant="outline"
                  className="rounded-sm px-2 py-0.5 text-xs font-extrabold"
                >
                  Practice Bot
                </Badge>
              </div>
              {activeBattle && !activeBattle.finished && (
                <Badge
                  variant="accent"
                  className="rounded-sm px-2.5 py-0.5 font-mono text-sm font-extrabold tabular-nums"
                >
                  Q{activeBattle.currentIndex + 1}/
                  {activeBattle.questions.length}
                </Badge>
              )}
            </div>

            {activeBattle ? (
              activeBattle.finished ? (
                <div className="flex flex-col items-center gap-4 border-t border-border/75 pt-6 pb-2 text-center">
                  <Badge
                    variant={
                      activeBattle.userScore > activeBattle.opponentScore
                        ? "success"
                        : activeBattle.userScore < activeBattle.opponentScore
                          ? "destructive"
                          : "warning"
                    }
                    className="rounded-sm px-3 py-1 text-sm font-extrabold"
                  >
                    {activeBattle.userScore > activeBattle.opponentScore
                      ? "VICTORY"
                      : activeBattle.userScore < activeBattle.opponentScore
                        ? "DEFEAT"
                        : "DRAW"}
                  </Badge>
                  <p className="font-display text-4xl font-extrabold tracking-tight text-foreground tabular-nums sm:text-5xl">
                    {activeBattle.userScore} — {activeBattle.opponentScore}
                  </p>
                  <p className="text-sm font-semibold text-muted-foreground sm:text-base">
                    {currentUserName} vs {activeBattle.opponent.name} ·{" "}
                    {activeBattle.subjectName}
                    {activeBattle.recordedMatch
                      ? ` · +${activeBattle.recordedMatch.xpEarned} XP earned`
                      : ""}
                  </p>
                  <div className="flex flex-wrap justify-center gap-3 pt-2">
                    <Button
                      size="sm"
                      className="h-11 rounded-md px-5 text-sm font-extrabold sm:text-base"
                      onClick={() => {
                        setActiveBattle(null)
                        setSetupOpen(true)
                      }}
                    >
                      <Swords data-icon="inline-start" aria-hidden="true" />
                      Play Again
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-11 rounded-md px-5 text-sm font-extrabold sm:text-base"
                      onClick={() => setActiveBattle(null)}
                    >
                      Back to Arena
                    </Button>
                  </div>
                </div>
              ) : (
                (() => {
                  const q = activeBattle.questions[activeBattle.currentIndex]
                  if (!q) return null
                  const progressPct = Math.round(
                    ((activeBattle.currentIndex + 1) /
                      activeBattle.questions.length) *
                      100
                  )
                  return (
                    <div className="flex flex-col gap-5 border-t border-border/75 pt-4">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate text-base font-extrabold text-foreground">
                            {currentUserName}
                          </p>
                          <p className="font-mono text-sm font-extrabold text-accent-text tabular-nums">
                            Score: {activeBattle.userScore}
                          </p>
                        </div>
                        <Badge
                          variant="accent"
                          className="rounded-sm px-3 py-1 text-sm font-extrabold"
                        >
                          {activeBattle.subjectName}
                        </Badge>
                        <div className="min-w-0 text-right">
                          <p className="truncate text-base font-extrabold text-foreground">
                            {activeBattle.opponent.name}
                          </p>
                          <p className="font-mono text-sm font-extrabold text-muted-foreground tabular-nums">
                            Score: {activeBattle.opponentScore}
                          </p>
                        </div>
                      </div>

                      <Progress
                        value={progressPct}
                        label="Battle progress"
                        className="h-2 rounded-sm"
                      />

                      <p className="font-display text-lg leading-relaxed font-extrabold wrap-anywhere text-pretty text-foreground sm:text-xl">
                        {q.statement}
                      </p>

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        {q.options.map((opt) => {
                          const isSelected =
                            activeBattle.selectedKey === opt.optionKey
                          const revealed = Boolean(activeBattle.correctKey)
                          const isCorrectRevealed =
                            revealed && activeBattle.correctKey === opt.optionKey
                          const isWrongSelected =
                            revealed &&
                            isSelected &&
                            activeBattle.correctKey !== opt.optionKey

                          return (
                            <Button
                              key={opt.optionKey}
                              type="button"
                              variant="outline"
                              disabled={revealed || activeBattle.checkingAnswer}
                              onClick={() =>
                                void answerBattleQuestion(opt.optionKey)
                              }
                              className={cn(
                                "h-auto min-h-14 justify-start gap-3 rounded-md border px-4 py-3 text-left text-sm font-bold whitespace-normal transition-[background-color,border-color] duration-150 ease-out sm:text-base",
                                isCorrectRevealed
                                  ? "border-success/50 bg-success-subtle text-success opacity-100"
                                  : isWrongSelected
                                    ? "border-destructive/50 bg-destructive-subtle text-destructive-text opacity-100"
                                    : "border-border bg-surface-elevated text-foreground hover:border-primary/40 hover:bg-muted/40"
                              )}
                            >
                              <span className="flex size-7 shrink-0 items-center justify-center rounded-sm bg-muted font-mono text-sm font-extrabold text-foreground">
                                {opt.optionKey}
                              </span>
                              <span className="leading-snug">{opt.label}</span>
                            </Button>
                          )
                        })}
                      </div>

                      {activeBattle.correctKey && (
                        <div className="flex flex-col items-start justify-between gap-4 border-t border-border/75 pt-4 sm:flex-row sm:items-center">
                          <SafeRichText
                            as="p"
                            className="text-sm leading-relaxed font-semibold wrap-anywhere text-pretty text-muted-foreground sm:text-base"
                            content={activeBattle.explanation ?? ""}
                          />
                          {activeBattle.currentIndex >=
                          activeBattle.questions.length - 1 ? (
                            <Button
                              size="sm"
                              disabled={completingBattle}
                              className="h-11 shrink-0 rounded-md px-5 text-sm font-extrabold sm:text-base"
                              onClick={() => void retryCompleteBattle()}
                            >
                              {completingBattle && (
                                <Spinner data-icon="inline-start" />
                              )}
                              {completingBattle
                                ? "Finishing..."
                                : "Finish Battle"}
                            </Button>
                          ) : (
                            <Button
                              size="sm"
                              className="h-11 shrink-0 rounded-md px-5 text-sm font-extrabold sm:text-base"
                              onClick={nextBattleQuestion}
                            >
                              Next Question
                              <ArrowRight
                                data-icon="inline-end"
                                aria-hidden="true"
                              />
                            </Button>
                          )}
                        </div>
                      )}
                    </div>
                  )
                })()
              )
            ) : (
              <div className="flex flex-col justify-between gap-4 border-t border-border/75 pt-4 sm:flex-row sm:items-center">
                <div className="flex min-w-0 items-start gap-3.5">
                  <span className="flex size-11 shrink-0 items-center justify-center rounded-md bg-accent text-accent-text">
                    <Flame
                      className="size-5"
                      strokeWidth={2.2}
                      aria-hidden="true"
                    />
                  </span>
                  <div className="min-w-0">
                    <p className="text-base font-extrabold text-foreground sm:text-lg">
                      Ready for a Head-to-Head Sprint?
                    </p>
                    <p className="mt-1 text-sm font-semibold text-muted-foreground sm:text-base">
                      বিষয় ও প্রশ্নের সংখ্যা বেছে নিয়ে Practice Bot-এর সাথে দ্রুত
                      ১ বনাম ১ কুইজ শুরু করো এবং XP অর্জন করো।
                    </p>
                  </div>
                </div>
                <Button
                  type="button"
                  size="sm"
                  className="h-11 shrink-0 rounded-md px-5 text-sm font-extrabold sm:text-base"
                  onClick={() => setSetupOpen(true)}
                >
                  <Swords data-icon="inline-start" aria-hidden="true" />
                  Start Matchmaking
                </Button>
              </div>
            )}
          </div>

          <div
            className={cn(
              CARD_SURFACE_CLASS,
              "flex min-w-0 flex-col gap-4 p-4 sm:p-5 xl:col-span-4"
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2.5">
                <Trophy
                  className="size-5 shrink-0 text-warning"
                  strokeWidth={2.2}
                  aria-hidden="true"
                />
                <h2 className="font-display text-xl leading-snug font-extrabold tracking-tight text-foreground sm:text-2xl">
                  Recent Matches
                </h2>
              </div>
              {filteredMatches.length > 0 && (
                <span className="text-sm font-extrabold text-muted-foreground tabular-nums">
                  {filteredMatches.length}
                </span>
              )}
            </div>

            {filteredMatches.length === 0 ? (
              <EmptyState
                icon={<Trophy aria-hidden="true" />}
                title={
                  matches.length === 0
                    ? "No recent matches"
                    : "No matching battles"
                }
                description={
                  matches.length === 0
                    ? "Start a 1v1 battle to record your score and earn XP."
                    : "Adjust your search or outcome filter to see past matches."
                }
                className="border-0 bg-transparent px-2 py-6"
              />
            ) : (
              <div className="flex flex-col divide-y divide-border/75 border-t border-border/75">
                {filteredMatches.slice(0, 6).map((m) => (
                  <div
                    key={m.id}
                    className="flex items-center justify-between gap-3 py-3.5 first:pt-4 last:pb-0"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-extrabold text-foreground sm:text-base">
                        vs {m.opponentName}
                      </p>
                      <p className="truncate text-sm font-semibold text-muted-foreground tabular-nums">
                        {m.subjectName} · {m.userScore}-{m.opponentScore}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <Badge
                        variant={
                          m.outcome === "WIN"
                            ? "success"
                            : m.outcome === "LOSS"
                              ? "destructive"
                              : "warning"
                        }
                        className="rounded-sm px-2.5 py-0.5 text-xs font-extrabold sm:text-sm"
                      >
                        {m.outcome}
                      </Badge>
                      <span className="font-mono text-sm font-extrabold text-muted-foreground tabular-nums">
                        +{m.xpEarned}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {/* Friend Challenge Rooms */}
      {showRooms && (
        <>
          <section
            aria-label="Friend challenge rooms"
            className="grid grid-cols-1 gap-5 xl:grid-cols-2"
          >
            <div
              className={cn(CARD_SURFACE_CLASS, "flex min-w-0 flex-col gap-4 p-4 sm:p-5")}
            >
              <div className="flex items-start gap-3">
                <Hash
                  className="mt-0.5 size-6 shrink-0 text-accent-text"
                  strokeWidth={2.2}
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <h2 className="font-display text-xl leading-snug font-extrabold tracking-tight text-foreground sm:text-2xl">
                    Join by Invite Code
                  </h2>
                  <p className="mt-1 text-sm font-semibold text-muted-foreground sm:text-base">
                    বন্ধুর পাঠানো ইনভাইট কোড দিয়ে সরাসরি রুমে যোগ দাও
                  </p>
                </div>
              </div>

              <form
                onSubmit={joinForm.handleSubmit(joinChallenge)}
                noValidate
                className="flex min-w-0 flex-col gap-2 border-t border-border/75 pt-4"
              >
                <div className="flex min-w-0 flex-col gap-3 sm:flex-row">
                  <Input
                    placeholder="e.g. BCS47LIVE"
                    aria-label="Challenge invite code"
                    aria-invalid={
                      Boolean(joinForm.formState.errors.inviteCode) || undefined
                    }
                    className="h-11 flex-1 rounded-md border-border bg-surface-elevated font-mono text-sm font-bold sm:text-base"
                    {...joinForm.register("inviteCode")}
                  />
                  <Button
                    type="submit"
                    size="sm"
                    disabled={joinForm.formState.isSubmitting}
                    className="h-11 w-full rounded-md px-5 text-sm font-extrabold sm:w-auto sm:text-base"
                  >
                    {joinForm.formState.isSubmitting && (
                      <Spinner data-icon="inline-start" />
                    )}
                    Join Room
                  </Button>
                </div>
                <FieldError errors={[joinForm.formState.errors.inviteCode]} />
              </form>
            </div>

            <div
              className={cn(CARD_SURFACE_CLASS, "flex min-w-0 flex-col gap-4 p-4 sm:p-5")}
            >
              <div className="flex items-start gap-3">
                <Plus
                  className="mt-0.5 size-6 shrink-0 text-success"
                  strokeWidth={2.2}
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <h2 className="font-display text-xl leading-snug font-extrabold tracking-tight text-foreground sm:text-2xl">
                    Create Challenge Room
                  </h2>
                  <p className="mt-1 text-sm font-semibold text-muted-foreground sm:text-base">
                    একটি মডেল টেস্ট নির্বাচন করে বন্ধুদের চ্যালেঞ্জ করো
                  </p>
                </div>
              </div>

              <form
                onSubmit={createChallengeForm.handleSubmit(createChallenge)}
                noValidate
                className="flex min-w-0 flex-col gap-2 border-t border-border/75 pt-4"
              >
                <div className="flex min-w-0 flex-col gap-3 sm:flex-row">
                  <Controller
                    control={createChallengeForm.control}
                    name="examId"
                    render={({ field }) => (
                      <Select
                        value={field.value}
                        onValueChange={field.onChange}
                      >
                        <SelectTrigger
                          aria-label="Select exam for challenge"
                          className="h-11 w-full flex-1 rounded-md text-sm font-bold sm:text-base"
                        >
                          <SelectValue placeholder="Choose an exam" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectGroup>
                            {eligibleChallengeExams.length === 0 ? (
                              <SelectItem value="__none__" disabled>
                                No practice exams available yet
                              </SelectItem>
                            ) : (
                              eligibleChallengeExams.map((exam) => (
                                <SelectItem key={exam.id} value={exam.id}>
                                  {exam.title}
                                </SelectItem>
                              ))
                            )}
                          </SelectGroup>
                        </SelectContent>
                      </Select>
                    )}
                  />
                  <Button
                    type="submit"
                    size="sm"
                    disabled={
                      createChallengeForm.formState.isSubmitting ||
                      !watchedChallengeExamId
                    }
                    className="h-11 w-full rounded-md px-5 text-sm font-extrabold sm:w-auto sm:text-base"
                  >
                    {createChallengeForm.formState.isSubmitting && (
                      <Spinner data-icon="inline-start" />
                    )}
                    {createChallengeForm.formState.isSubmitting
                      ? "Creating..."
                      : "Create"}
                  </Button>
                </div>
                <FieldError
                  errors={[createChallengeForm.formState.errors.examId]}
                />
              </form>
            </div>
          </section>

          {filteredChallenges.length > 0 ? (
            <section
              aria-label="Active challenge rooms"
              className="grid grid-cols-1 gap-4 xl:grid-cols-2"
            >
              {filteredChallenges.map((c) => (
                <article
                  key={c.id}
                  className={cn(
                    CARD_SURFACE_CLASS,
                    "flex min-w-0 flex-col justify-between gap-5 p-4 sm:p-5"
                  )}
                >
                  <div className="flex flex-col gap-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Badge
                          variant="default"
                          className="rounded-sm px-2.5 py-0.5 font-mono text-sm font-extrabold"
                        >
                          {c.inviteCode}
                        </Badge>
                        <Button
                          type="button"
                          variant="outline"
                          size="icon-sm"
                          onClick={() => void copyCode(c.inviteCode)}
                          aria-label={`Copy invite code ${c.inviteCode}`}
                          className="rounded-md"
                        >
                          {copiedCode === c.inviteCode ? <Check /> : <Copy />}
                        </Button>
                      </div>
                      <Badge
                        variant={c.status === "OPEN" ? "success" : "outline"}
                        className="rounded-sm px-2.5 py-0.5 text-sm font-extrabold"
                      >
                        {c.status}
                      </Badge>
                    </div>

                    <div className="flex flex-col gap-1">
                      <h3 className="font-display text-xl leading-snug font-extrabold tracking-tight text-foreground sm:text-2xl">
                        {c.examTitle}
                      </h3>
                      <p className="text-sm font-semibold text-muted-foreground sm:text-base">
                        Host: {c.hostName} · {c.entries.length} submitted
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-col gap-4 border-t border-border/75 pt-4">
                    {c.entries.length > 0 && (
                      <div className="flex flex-col divide-y divide-border/75">
                        {c.entries.slice(0, 3).map((e, idx) => (
                          <div
                            key={e.userId}
                            className="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0 text-sm sm:text-base"
                          >
                            <span className="font-extrabold text-foreground">
                              #{idx + 1} {e.displayName}
                            </span>
                            <span className="font-mono font-extrabold text-accent-text tabular-nums">
                              {formatCentiMarks(e.finalScoreCenti)} pts
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                    {c.status === "OPEN" && (
                      <Button
                        asChild
                        size="sm"
                        className="h-11 w-full rounded-md text-sm font-extrabold sm:text-base"
                      >
                        <Link href={`/exams/${c.examId}?challengeId=${c.id}`}>
                          Compete Now
                          <ArrowRight
                            data-icon="inline-end"
                            aria-hidden="true"
                          />
                        </Link>
                      </Button>
                    )}
                  </div>
                </article>
              ))}
            </section>
          ) : (
            challenges.length > 0 && (
              <EmptyState
                icon={<Users aria-hidden="true" />}
                title="No challenge rooms match your filters"
                description="Try clearing your search or status filter."
              />
            )
          )}
        </>
      )}

      {/* Community Mnemonics Vault */}
      {showMnemonics && (filteredMnemonics.length > 0 || section === "MNEMONICS") && (
        <section
          aria-label="Community mnemonics"
          className={cn(CARD_SURFACE_CLASS, "flex min-w-0 flex-col gap-4 p-4 sm:p-5")}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <BookMarked
                className="size-6 shrink-0 text-accent-text"
                strokeWidth={2.2}
                aria-hidden="true"
              />
              <h2 className="font-display text-xl leading-snug font-extrabold tracking-tight text-foreground sm:text-2xl">
                Community Mnemonics
              </h2>
            </div>
            <span className="text-sm font-extrabold text-muted-foreground tabular-nums">
              {filteredMnemonics.length} tips
            </span>
          </div>

          {filteredMnemonics.length === 0 ? (
            <EmptyState
              icon={<BookMarked aria-hidden="true" />}
              title="No mnemonics found"
              description="Try another keyword or clear your search filter."
              className="border-0 bg-transparent px-2 py-6"
            />
          ) : (
            <div className="flex flex-col divide-y divide-border/75 border-t border-border/75">
              {filteredMnemonics.map((m) => (
                <div
                  key={m.id}
                  className="flex flex-wrap items-start justify-between gap-4 py-4 first:pt-4 last:pb-0"
                >
                  <div className="flex min-w-0 flex-1 flex-col gap-2">
                    <p className="text-base leading-relaxed font-bold text-foreground sm:text-lg">
                      {m.content}
                    </p>
                    <div className="flex flex-wrap items-center gap-2.5 text-sm font-semibold text-muted-foreground">
                      <span>By {m.authorName}</span>
                      <Separator orientation="vertical" className="h-3.5" />
                      <Badge
                        variant="outline"
                        className="rounded-sm px-2 py-0.5 text-xs font-extrabold sm:text-sm"
                      >
                        {m.status}
                      </Badge>
                    </div>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant={m.upvotedByMe ? "default" : "outline"}
                    aria-label={`Upvote mnemonic by ${m.authorName}`}
                    onClick={() => void toggleVote(m.id)}
                    className="h-10 shrink-0 rounded-md px-4 text-sm font-extrabold tabular-nums"
                  >
                    <ThumbsUp data-icon="inline-start" aria-hidden="true" />
                    {m.upvotesCount}
                  </Button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Battle Setup Dialog */}
      <Dialog open={setupOpen} onOpenChange={setSetupOpen}>
        <DialogContent className="rounded-lg p-6 sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2.5 font-display text-xl font-extrabold tracking-tight sm:text-2xl">
              <Swords
                className="size-5 shrink-0 text-accent-text"
                strokeWidth={2.2}
                aria-hidden="true"
              />
              1v1 Battle vs Practice Bot
            </DialogTitle>
            <DialogDescription className="text-sm font-semibold sm:text-base">
              বিষয়, অধ্যায় ও প্রশ্নের সংখ্যা নির্বাচন করে ম্যাচ শুরু করো।
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={battleSetupForm.handleSubmit(startMatchmaking)}
            noValidate
            className="flex flex-col gap-4"
          >
            <FieldGroup className="gap-4">
              <Controller
                control={battleSetupForm.control}
                name="subjectId"
                render={({ field }) => (
                  <Field>
                    <FieldLabel
                      htmlFor="battle-subject-select"
                      className="text-sm font-extrabold"
                    >
                      Subject Selection
                    </FieldLabel>
                    <Select
                      value={field.value}
                      onValueChange={(v) => {
                        field.onChange(v)
                        battleSetupForm.setValue("topicId", "ALL")
                      }}
                    >
                      <SelectTrigger
                        id="battle-subject-select"
                        className="h-11 w-full rounded-md text-sm font-bold"
                      >
                        <SelectValue placeholder="All Subjects" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          <SelectItem value="ALL">All Subjects</SelectItem>
                          {subjects.map((s) => (
                            <SelectItem key={s.id} value={s.id}>
                              {s.name}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  </Field>
                )}
              />

              <Controller
                control={battleSetupForm.control}
                name="topicId"
                render={({ field }) => (
                  <Field>
                    <FieldLabel
                      htmlFor="battle-topic-select"
                      className="text-sm font-extrabold"
                    >
                      Chapter / Topic
                    </FieldLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger
                        id="battle-topic-select"
                        className="h-11 w-full rounded-md text-sm font-bold"
                      >
                        <SelectValue placeholder="All Chapters" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          <SelectItem value="ALL">All Chapters</SelectItem>
                          {filteredBattleTopics.map((t) => (
                            <SelectItem key={t.id} value={t.id}>
                              {t.name}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  </Field>
                )}
              />

              <Controller
                control={battleSetupForm.control}
                name="questionCount"
                render={({ field }) => (
                  <Field>
                    <div className="flex items-center justify-between">
                      <FieldLabel className="text-sm font-extrabold">
                        Number of Questions
                      </FieldLabel>
                      <Badge
                        variant="accent"
                        className="rounded-sm px-2.5 py-0.5 font-mono text-sm font-extrabold tabular-nums"
                      >
                        {watchedBattleQuestionCount} Qs
                      </Badge>
                    </div>
                    <Slider
                      min={5}
                      max={50}
                      step={5}
                      value={[Math.min(50, field.value)]}
                      onValueChange={(vals) =>
                        field.onChange(Math.min(50, vals[0] ?? 15))
                      }
                    />
                    <div className="flex justify-between text-sm font-bold text-muted-foreground tabular-nums">
                      <span>5</span>
                      <span>50</span>
                    </div>
                  </Field>
                )}
              />
            </FieldGroup>

            {error && (
              <Alert variant="destructive" role="alert">
                <AlertDescription className="text-xs font-bold">
                  {error}
                </AlertDescription>
              </Alert>
            )}

            <DialogFooter className="pt-3">
              <Button
                type="submit"
                size="sm"
                className="h-11 w-full rounded-md text-sm font-extrabold sm:text-base"
                disabled={battleSetupForm.formState.isSubmitting}
              >
                {battleSetupForm.formState.isSubmitting ? (
                  <Spinner data-icon="inline-start" />
                ) : (
                  <Swords data-icon="inline-start" aria-hidden="true" />
                )}
                {battleSetupForm.formState.isSubmitting
                  ? "Finding Opponent..."
                  : "Start Matchmaking"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
