"use client"

import { CARD_SURFACE_CLASS } from "@/components/ui/card-styles"
import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { Controller, useWatch } from "react-hook-form"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import api, { ApiError } from "@/lib/api"
import { queryKeys } from "@/lib/query-client"
import { cn, getInitials } from "@/lib/utils"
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
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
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
import { PageHeader } from "@/components/ui/page-header"
import { Progress } from "@/components/ui/progress"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"
import { Slider } from "@/components/ui/slider"
import { Spinner } from "@/components/ui/spinner"
import {
  ArrowRight,
  BookMarked,
  Check,
  Copy,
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
  options: Array<{
    optionKey: QuestionOption["optionKey"]
    label: string
    order: number
  }>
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
          <Skeleton className="h-12 w-64 rounded-xl" />
          <div className="flex gap-2">
            <Skeleton className="h-7 w-24 rounded-full" />
            <Skeleton className="h-7 w-24 rounded-full" />
            <Skeleton className="h-7 w-24 rounded-full" />
          </div>
        </div>
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          <Skeleton className="h-52 rounded-[20px]" />
          <Skeleton className="h-52 rounded-[20px]" />
        </div>
        <Skeleton className="h-72 rounded-[20px]" />
      </div>
    )
  }

  const showBattles = section === "ALL" || section === "BATTLES"
  const showRooms = section === "ALL" || section === "ROOMS"
  const showMnemonics = section === "ALL" || section === "MNEMONICS"

  return (
    <div className="flex w-full min-w-0 flex-col gap-5">
      <PageHeader
        title="Battle Arena"
        subtitle="Challenge aspirants in fast real-time 1v1 MCQ duels."
        actions={
          <>
            <Badge variant="success" className="tabular-nums">
              {battleSummary.openRooms} Open Rooms
            </Badge>
            <Badge variant="accent" className="tabular-nums">
              {battleSummary.winRate}% Win Rate
            </Badge>
            <Badge variant="warning" className="tabular-nums">
              {battleSummary.xp.toLocaleString()} XP
            </Badge>
          </>
        }
      />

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

      {error && (
        <Alert variant="destructive" role="alert" className="rounded-2xl">
          <AlertDescription className="text-sm font-bold">
            {error}
          </AlertDescription>
        </Alert>
      )}
      {message && (
        <Alert className="rounded-2xl border-success/30 bg-success-subtle text-foreground">
          <AlertDescription className="text-sm font-bold text-success">
            {message}
          </AlertDescription>
        </Alert>
      )}

      {/* Primary 2-Column Action Cards */}
      <section
        aria-label="Challenge actions"
        className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:items-stretch"
      >
        {/* Create Challenge Room */}
        <div
          className={cn(
            CARD_SURFACE_CLASS,
            "flex h-full min-w-0 flex-col justify-between gap-4 p-5 sm:p-6"
          )}
        >
          <div className="flex flex-col gap-3">
            <span
              aria-hidden="true"
              className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-text"
            >
              <Swords className="size-5" strokeWidth={2.2} />
            </span>
            <div>
              <h2 className="font-display text-lg leading-snug font-extrabold tracking-tight text-foreground sm:text-xl">
                Create Challenge Room
              </h2>
              <p className="mt-1 text-sm font-medium text-muted-foreground">
                Pick a topic for rapid MCQs, or share an invite room with any
                friend.
              </p>
            </div>
            {(eligibleChallengeExams.length > 0 || subjects.length > 0) && (
              <div
                className="flex flex-wrap gap-2 pt-0.5"
                role="group"
                aria-label="Quick topic and exam shortcuts"
              >
                {eligibleChallengeExams.length > 0
                  ? eligibleChallengeExams.slice(0, 4).map((exam) => {
                      const isSelected = watchedChallengeExamId === exam.id
                      return (
                        <button
                          key={exam.id}
                          type="button"
                          aria-pressed={isSelected}
                          onClick={() =>
                            createChallengeForm.setValue("examId", exam.id, {
                              shouldDirty: true,
                              shouldValidate: true,
                            })
                          }
                          className={cn(
                            "max-w-44 truncate rounded-full border px-3 py-1 text-xs font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                            isSelected
                              ? "border-primary bg-primary text-primary-foreground"
                              : "border-border bg-surface-elevated text-foreground hover:border-primary/40 hover:bg-muted/60"
                          )}
                        >
                          {exam.title}
                        </button>
                      )
                    })
                  : subjects.slice(0, 4).map((subject) => (
                      <button
                        key={subject.id}
                        type="button"
                        onClick={() => {
                          battleSetupForm.setValue("subjectId", subject.id)
                          battleSetupForm.setValue("topicId", "ALL")
                          setSetupOpen(true)
                        }}
                        className="max-w-44 truncate rounded-full border border-border bg-surface-elevated px-3 py-1 text-xs font-bold text-foreground transition-colors hover:border-primary/40 hover:bg-muted/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                      >
                        {subject.name}
                      </button>
                    ))}
              </div>
            )}
          </div>

          <div className="flex flex-col gap-3">
            <Button
              type="button"
              className="h-11 w-full rounded-xl font-bold"
              onClick={() => setSetupOpen(true)}
            >
              <Swords data-icon="inline-start" aria-hidden="true" />
              Quick Battle (1v1)
            </Button>

            <form
              onSubmit={createChallengeForm.handleSubmit(createChallenge)}
              noValidate
              className="flex min-w-0 flex-col gap-2"
            >
              <div className="flex min-w-0 flex-col gap-2.5 sm:flex-row">
                <Controller
                  control={createChallengeForm.control}
                  name="examId"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger
                        aria-label="Select exam for challenge"
                        className="h-10 w-full flex-1 rounded-xl border-border bg-muted/35 text-sm font-semibold"
                      >
                        <SelectValue placeholder="Choose an exam to invite" />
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
                  variant="outline"
                  disabled={
                    createChallengeForm.formState.isSubmitting ||
                    !watchedChallengeExamId
                  }
                  className="h-10 w-full shrink-0 rounded-xl font-bold sm:w-auto"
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
        </div>

        {/* Join by Invite Code */}
        <div
          className={cn(
            CARD_SURFACE_CLASS,
            "flex h-full min-w-0 flex-col justify-between gap-4 p-5 sm:p-6"
          )}
        >
          <div className="flex flex-col gap-3">
            <span
              aria-hidden="true"
              className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-warning-subtle text-warning"
            >
              <Zap className="size-5" strokeWidth={2.2} />
            </span>
            <div>
              <h2 className="font-display text-lg leading-snug font-extrabold tracking-tight text-foreground sm:text-xl">
                Join by Invite Code
              </h2>
              <p className="mt-1 text-sm font-medium text-muted-foreground">
                Enter your friend&apos;s invite code to jump straight into their
                room.
              </p>
            </div>
          </div>

          <form
            onSubmit={joinForm.handleSubmit(joinChallenge)}
            noValidate
            className="flex min-w-0 flex-col gap-3"
          >
            <Input
              placeholder="Enter invite code (e.g. BCS47LIVE)"
              aria-label="Challenge invite code"
              aria-invalid={
                Boolean(joinForm.formState.errors.inviteCode) || undefined
              }
              className="h-11 rounded-xl border-border bg-muted/35 font-mono text-sm font-semibold"
              {...joinForm.register("inviteCode")}
            />
            <FieldError errors={[joinForm.formState.errors.inviteCode]} />
            <Button
              type="submit"
              variant="outline"
              disabled={joinForm.formState.isSubmitting}
              className="h-11 w-full rounded-xl border-border bg-muted/70 font-bold text-foreground hover:bg-muted"
            >
              {joinForm.formState.isSubmitting && (
                <Spinner data-icon="inline-start" />
              )}
              Join Room
            </Button>
          </form>
        </div>
      </section>

      {/* Active Live Battle Stage (shown whenever a battle is underway) */}
      {activeBattle && (
        <section
          aria-label="1v1 Battle arena"
          className={cn(
            CARD_SURFACE_CLASS,
            "flex min-w-0 flex-col gap-5 p-5 sm:p-6"
          )}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <Swords
                className="size-5 shrink-0 text-accent-text"
                strokeWidth={2.2}
                aria-hidden="true"
              />
              <h2 className="font-display text-lg leading-snug font-extrabold tracking-tight text-foreground sm:text-xl">
                1v1 Battle Arena
              </h2>
              <Badge variant="outline">Practice Bot</Badge>
            </div>
            {!activeBattle.finished && (
              <Badge variant="accent" className="font-mono tabular-nums">
                Q{activeBattle.currentIndex + 1}/{activeBattle.questions.length}
              </Badge>
            )}
          </div>

          {activeBattle.finished ? (
            <div className="flex flex-col items-center gap-4 border-t border-border/60 pt-6 pb-2 text-center">
              <Badge
                variant={
                  activeBattle.userScore > activeBattle.opponentScore
                    ? "success"
                    : activeBattle.userScore < activeBattle.opponentScore
                      ? "destructive"
                      : "warning"
                }
                className="px-3 py-1 text-xs"
              >
                {activeBattle.userScore > activeBattle.opponentScore
                  ? "VICTORY"
                  : activeBattle.userScore < activeBattle.opponentScore
                    ? "DEFEAT"
                    : "DRAW"}
              </Badge>
              <p className="font-display text-4xl font-extrabold tracking-tight text-foreground tabular-nums sm:text-5xl">
                {activeBattle.userScore} - {activeBattle.opponentScore}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2 text-sm font-semibold text-muted-foreground">
                <span>
                  {currentUserName} vs {activeBattle.opponent.name}
                </span>
                <Badge variant="outline">{activeBattle.subjectName}</Badge>
                {activeBattle.recordedMatch && (
                  <Badge variant="success">
                    +{activeBattle.recordedMatch.xpEarned} XP
                  </Badge>
                )}
              </div>
              <div className="flex flex-wrap justify-center gap-3 pt-2">
                <Button
                  size="sm"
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
                <div className="flex flex-col gap-5 border-t border-border/60 pt-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-extrabold text-foreground sm:text-base">
                        {currentUserName}
                      </p>
                      <p className="font-mono text-xs font-bold text-accent-text tabular-nums sm:text-sm">
                        Score: {activeBattle.userScore}
                      </p>
                    </div>
                    <Badge variant="accent">{activeBattle.subjectName}</Badge>
                    <div className="min-w-0 text-right">
                      <p className="truncate text-sm font-extrabold text-foreground sm:text-base">
                        {activeBattle.opponent.name}
                      </p>
                      <p className="font-mono text-xs font-bold text-muted-foreground tabular-nums sm:text-sm">
                        Score: {activeBattle.opponentScore}
                      </p>
                    </div>
                  </div>

                  <Progress value={progressPct} label="Battle progress" />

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
                            "h-auto min-h-14 justify-start gap-3 rounded-xl border px-4 py-3 text-left text-sm font-bold whitespace-normal transition-[background-color,border-color] duration-150 ease-out sm:text-base",
                            isCorrectRevealed
                              ? "border-success/50 bg-success-subtle text-success opacity-100"
                              : isWrongSelected
                                ? "border-destructive/50 bg-destructive-subtle text-destructive-text opacity-100"
                                : "border-border bg-surface-elevated text-foreground hover:border-primary/40 hover:bg-muted/40"
                          )}
                        >
                          <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-muted font-mono text-xs font-extrabold text-foreground">
                            {opt.optionKey}
                          </span>
                          <span className="leading-snug">{opt.label}</span>
                        </Button>
                      )
                    })}
                  </div>

                  {activeBattle.correctKey && (
                    <div className="flex flex-col items-start justify-between gap-4 border-t border-border/60 pt-4 sm:flex-row sm:items-center">
                      <SafeRichText
                        as="p"
                        className="text-sm leading-relaxed font-semibold wrap-anywhere text-pretty text-muted-foreground"
                        content={activeBattle.explanation ?? ""}
                      />
                      {activeBattle.currentIndex >=
                      activeBattle.questions.length - 1 ? (
                        <Button
                          size="sm"
                          disabled={completingBattle}
                          onClick={() => void retryCompleteBattle()}
                        >
                          {completingBattle && (
                            <Spinner data-icon="inline-start" />
                          )}
                          {completingBattle ? "Finishing..." : "Finish Battle"}
                        </Button>
                      ) : (
                        <Button size="sm" onClick={nextBattleQuestion}>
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
          )}
        </section>
      )}

      {/* Filter Bar for Arena History, Rooms & Mnemonics */}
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

        <div className="flex flex-1 flex-col gap-2.5 sm:flex-row sm:items-center xl:max-w-lg xl:justify-end">
          <FilterSearchInput
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder="Search matches, rooms, or tips..."
            ariaLabel="Search battle arena"
            className="rounded-xl"
          />

          <FilterPopover
            open={filtersOpen}
            onOpenChange={setFiltersOpen}
            activeCount={activeFacetCount}
            title="Filter Arena"
            className="rounded-xl"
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
                  className="h-10 w-full rounded-xl border-border bg-surface-elevated px-3 text-sm font-semibold text-foreground"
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
                  className="h-10 w-full rounded-xl border-border bg-surface-elevated px-3 text-sm font-semibold text-foreground"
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
        </div>
      </FilterToolbar>

      {/* Recent Matches Card */}
      {showBattles && (
        <section
          aria-label="Recent matches"
          className={cn(
            CARD_SURFACE_CLASS,
            "flex min-w-0 flex-col gap-4 p-5 sm:p-6"
          )}
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-lg leading-snug font-extrabold tracking-tight text-foreground sm:text-xl">
              Recent Matches
            </h2>
            {filteredMatches.length > 0 && (
              <span className="text-xs font-bold text-muted-foreground tabular-nums sm:text-sm">
                {filteredMatches.length} matches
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
              action={
                matches.length === 0 ? (
                  <Button size="sm" onClick={() => setSetupOpen(true)}>
                    <Swords data-icon="inline-start" aria-hidden="true" />
                    Start 1v1 Battle
                  </Button>
                ) : undefined
              }
              className="border-0 bg-transparent px-2 py-6"
            />
          ) : (
            <div className="flex flex-col gap-2.5">
              {filteredMatches.slice(0, 8).map((m) => (
                <div
                  key={m.id}
                  className="flex items-center justify-between gap-3 rounded-2xl bg-muted/45 px-4 py-3 transition-colors hover:bg-muted/70"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <Avatar className="size-9 rounded-full after:rounded-full after:border-transparent">
                      <AvatarFallback className="rounded-full bg-accent text-xs font-extrabold text-accent-text">
                        {getInitials(m.opponentName)}
                      </AvatarFallback>
                    </Avatar>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-extrabold text-foreground">
                        vs {m.opponentName}
                      </p>
                      <p className="truncate text-xs font-semibold text-muted-foreground">
                        {m.subjectName}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2.5 sm:gap-3">
                    <Badge
                      variant={
                        m.outcome === "WIN"
                          ? "success"
                          : m.outcome === "LOSS"
                            ? "destructive"
                            : "warning"
                      }
                    >
                      {m.outcome === "WIN"
                        ? "WON"
                        : m.outcome === "LOSS"
                          ? "LOST"
                          : "DRAW"}
                    </Badge>
                    {m.xpEarned > 0 && (
                      <span
                        className={cn(
                          "hidden text-xs font-bold tabular-nums sm:inline",
                          m.outcome === "WIN"
                            ? "text-success"
                            : "text-muted-foreground"
                        )}
                      >
                        +{m.xpEarned} XP
                      </span>
                    )}
                    <span className="font-display text-sm font-extrabold text-foreground tabular-nums sm:text-base">
                      {m.userScore} - {m.opponentScore}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Active Challenge Rooms */}
      {showRooms &&
        (filteredChallenges.length > 0 ? (
          <section
            aria-label="Active challenge rooms"
            className="grid grid-cols-1 gap-4 xl:grid-cols-2"
          >
            {filteredChallenges.map((c, idx) => (
              <article
                key={c.id}
                className={cn(
                  CARD_SURFACE_CLASS,
                  "flex min-w-0 flex-col justify-between gap-3.5 p-4 sm:p-5"
                )}
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex min-w-0 items-center gap-3">
                    <Avatar className="size-10 rounded-full after:rounded-full after:border-transparent">
                      <AvatarFallback
                        className={cn(
                          "rounded-full text-xs font-extrabold",
                          idx % 2 === 0
                            ? "bg-accent text-accent-text"
                            : "bg-muted text-foreground"
                        )}
                      >
                        {getInitials(c.hostName)}
                      </AvatarFallback>
                    </Avatar>
                    <div className="min-w-0">
                      <h3 className="truncate font-display text-sm leading-snug font-extrabold tracking-tight text-foreground sm:text-base">
                        {c.examTitle}
                      </h3>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs font-semibold text-muted-foreground">
                        <span className="truncate">Host: {c.hostName}</span>
                        <span className="tabular-nums">
                          {c.entries.length} submitted
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <Badge
                      variant="outline"
                      className="rounded-full bg-muted/60 px-2.5 py-0.5 font-mono text-xs text-foreground"
                    >
                      CODE: {c.inviteCode}
                    </Badge>
                    <Button
                      type="button"
                      variant="outline"
                      size="icon-xs"
                      className="rounded-full"
                      onClick={() => void copyCode(c.inviteCode)}
                      aria-label={`Copy invite code ${c.inviteCode}`}
                    >
                      {copiedCode === c.inviteCode ? <Check /> : <Copy />}
                    </Button>
                    {c.status === "OPEN" ? (
                      <Button
                        asChild
                        size="sm"
                        className="h-8 rounded-full px-3.5 text-xs font-bold"
                      >
                        <Link href={`/exams/${c.examId}?challengeId=${c.id}`}>
                          Join Duel
                        </Link>
                      </Button>
                    ) : (
                      <Badge variant="outline">{c.status}</Badge>
                    )}
                  </div>
                </div>

                {c.entries.length > 0 && (
                  <div className="flex flex-col gap-2 border-t border-border/60 pt-3">
                    {c.entries.slice(0, 3).map((e, entryIdx) => (
                      <div
                        key={e.userId}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-muted/45 px-3.5 py-2 text-xs sm:text-sm"
                      >
                        <span className="font-bold text-foreground">
                          #{entryIdx + 1} {e.displayName}
                        </span>
                        <span className="font-mono font-bold text-accent-text tabular-nums">
                          {formatCentiMarks(e.finalScoreCenti)} pts
                        </span>
                      </div>
                    ))}
                  </div>
                )}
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
        ))}

      {/* Community Mnemonics Vault */}
      {showMnemonics &&
        (filteredMnemonics.length > 0 || section === "MNEMONICS") && (
          <section
            aria-label="Community mnemonics"
            className={cn(
              CARD_SURFACE_CLASS,
              "flex min-w-0 flex-col gap-4 p-5 sm:p-6"
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span
                  aria-hidden="true"
                  className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-text"
                >
                  <BookMarked className="size-4.5" strokeWidth={2.2} />
                </span>
                <h2 className="font-display text-lg leading-snug font-extrabold tracking-tight text-foreground sm:text-xl">
                  Community Mnemonics
                </h2>
              </div>
              <span className="text-xs font-bold text-muted-foreground tabular-nums sm:text-sm">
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
              <div className="flex flex-col gap-2.5">
                {filteredMnemonics.map((m) => (
                  <div
                    key={m.id}
                    className="flex flex-wrap items-start justify-between gap-4 rounded-2xl bg-muted/45 p-4"
                  >
                    <div className="flex min-w-0 flex-1 flex-col gap-2">
                      <p className="text-sm leading-relaxed font-bold text-foreground sm:text-base">
                        {m.content}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-muted-foreground">
                        <span>By {m.authorName}</span>
                        <Badge variant="outline">{m.status}</Badge>
                      </div>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant={m.upvotedByMe ? "default" : "outline"}
                      aria-label={`Upvote mnemonic by ${m.authorName}`}
                      onClick={() => void toggleVote(m.id)}
                      className="shrink-0 rounded-full tabular-nums"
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
        <DialogContent className="rounded-[20px] p-6 sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2.5 font-display text-xl font-extrabold tracking-tight">
              <Swords
                className="size-5 shrink-0 text-accent-text"
                strokeWidth={2.2}
                aria-hidden="true"
              />
              1v1 Battle vs Practice Bot
            </DialogTitle>
            <DialogDescription className="text-sm font-medium">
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
                      className="text-sm font-bold"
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
                        className="h-11 w-full rounded-xl text-sm font-semibold"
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
                      className="text-sm font-bold"
                    >
                      Chapter / Topic
                    </FieldLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger
                        id="battle-topic-select"
                        className="h-11 w-full rounded-xl text-sm font-semibold"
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
                      <FieldLabel className="text-sm font-bold">
                        Number of Questions
                      </FieldLabel>
                      <Badge variant="accent" className="font-mono tabular-nums">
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
                    <div className="flex justify-between text-xs font-bold text-muted-foreground tabular-nums">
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

            <DialogFooter className="pt-2">
              <Button
                type="submit"
                className="h-11 w-full rounded-xl font-bold"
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
