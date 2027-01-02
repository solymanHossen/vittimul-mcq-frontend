"use client"

import { useCallback, useRef, useState } from "react"
import Link from "next/link"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query"
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  Database,
  FilterX,
  Gauge,
  Layers,
  MoreHorizontal,
  Pencil,
  Pin,
  PinOff,
  PlayCircle,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  StickyNote,
  Target,
  Trash2,
  X,
} from "lucide-react"
import { toast } from "sonner"
import api from "@/lib/api"
import { queryKeys } from "@/lib/query-client"
import { formatCentiMarks } from "@/lib/engine/scoring"
import type { Exam } from "@/types/domain"
import type {
  PreparationCreateInput,
  PreparationItem,
  PreparationKind,
  PreparationListResponse,
  PreparationUpdateInput,
} from "@/types/preparation"
import { useDebouncedValue } from "@/hooks/use-debounced-value"
import { useIsMobile } from "@/hooks/use-mobile"
import { useResettablePage } from "@/hooks/use-resettable-page"
import { cn } from "@/lib/utils"
import {
  Alert,
  AlertAction,
  AlertDescription,
  AlertTitle,
} from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { DatePicker } from "@/components/ui/date-picker"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
import { PaginationBar } from "@/components/ui/pagination-bar"
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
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
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { Switch } from "@/components/ui/switch"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Toggle } from "@/components/ui/toggle"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { AddPreparationDialog } from "@/components/platform/preparation-dialog"

export const PREPARATION_KINDS = {
  STUDY: {
    label: "Study",
    action: "Study",
    icon: BookOpen,
    tone: "accent" as const,
  },
  EXAM: {
    label: "Exam",
    action: "Start Exam",
    icon: ClipboardList,
    tone: "primary" as const,
  },
  PRACTICE: {
    label: "Practice",
    action: "Start",
    icon: Target,
    tone: "success" as const,
  },
  PAPER: {
    label: "Question Bank",
    action: "Open",
    icon: Database,
    tone: "warning" as const,
  },
  MISTAKES: {
    label: "Mistakes",
    action: "Fix Mistakes",
    icon: AlertCircle,
    tone: "destructive" as const,
  },
  REVIEW: {
    label: "Review Deck",
    action: "Review",
    icon: Layers,
    tone: "accent" as const,
  },
} as const

const KIND_TONE_STYLES = {
  accent: {
    icon: "border-primary/12 bg-accent/75 text-accent-text",
  },
  primary: {
    icon: "border-primary/15 bg-primary/10 text-primary",
  },
  success: {
    icon: "border-success/15 bg-success-subtle/80 text-success",
  },
  warning: {
    icon: "border-warning/15 bg-warning-subtle/80 text-warning",
  },
  destructive: {
    icon: "border-destructive/15 bg-destructive-subtle/80 text-destructive-text",
  },
} as const

const VALID_KINDS = new Set([
  "ALL",
  "STUDY",
  "EXAM",
  "PRACTICE",
  "PAPER",
  "MISTAKES",
  "REVIEW",
])
const VALID_STATUSES = new Set(["active", "completed", "all"])

function errorMessage(error: unknown) {
  return error instanceof Error
    ? error.message
    : "Action failed. Please try again."
}

function getLocalDateIso(offsetDays = 0): string {
  const now = new Date()
  now.setDate(now.getDate() + offsetDays)
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, "0")
  const d = String(now.getDate()).padStart(2, "0")
  return `${y}-${m}-${d}`
}

function getTargetDateLabel(
  iso: string | null,
  completed: boolean
): { text: string; variant: "warning" | "accent" | "outline" } | null {
  if (!iso) return null
  const todayIso = getLocalDateIso(0)
  const tomorrowIso = getLocalDateIso(1)
  if (iso === todayIso) return { text: "Today", variant: "accent" }
  if (iso === tomorrowIso) return { text: "Tomorrow", variant: "outline" }
  if (!completed && iso < todayIso) {
    return { text: `Overdue (${iso})`, variant: "warning" }
  }
  return { text: iso, variant: "outline" }
}

function formatCleanSubtitle(item: PreparationItem): string | null {
  const raw = item.subtitle?.trim()
  if (!raw) return null
  if (item.kind === "MISTAKES") {
    const cleaned = raw
      .split("·")
      .map((part) => part.trim())
      .filter((part) => part && part.toLowerCase() !== "mistakes drill")
      .join(" · ")
    return cleaned || null
  }
  return raw
}

type LiveMetricInfo = {
  text: string
  tone: "default" | "accent" | "success" | "warning" | "destructive"
  icon?: typeof ClipboardCheck
  pulse?: boolean
}

function getLiveMetrics(item: PreparationItem, nowMs: number): LiveMetricInfo[] {
  const live = item.live
  if (!live) return []
  const metrics: LiveMetricInfo[] = []

  if (item.kind === "EXAM") {
    if (live.inProgressAttemptId) {
      metrics.push({
        text: "In progress",
        tone: "accent",
        pulse: true,
      })
    }
    if ((live.attemptCount ?? 0) > 0) {
      const scorePart =
        live.bestScoreCenti !== null && live.bestScoreCenti !== undefined
          ? ` · Best ${formatCentiMarks(live.bestScoreCenti)}`
          : live.hasSealedResult
            ? " · Result pending"
            : ""
      metrics.push({
        text: `Taken ${live.attemptCount}×${scorePart}`,
        tone: "default",
        icon: ClipboardCheck,
      })
    } else if (typeof live.startsAtMs === "number" && live.startsAtMs > nowMs) {
      metrics.push({
        text: `Starts: ${new Date(live.startsAtMs).toLocaleDateString()}`,
        tone: "warning",
        icon: Calendar,
      })
    }
  } else if (item.kind === "PAPER" && live.isRead) {
    metrics.push({
      text: "Read",
      tone: "success",
      icon: CheckCircle2,
    })
  } else if (item.kind === "MISTAKES" && typeof live.mistakeCount === "number") {
    metrics.push({
      text:
        live.mistakeCount > 0
          ? `${live.mistakeCount} mistakes left`
          : "No mistakes left",
      tone: live.mistakeCount > 0 ? "destructive" : "success",
      icon: live.mistakeCount > 0 ? AlertCircle : CheckCircle2,
    })
  }

  return metrics
}

const METRIC_TONE_CLASS: Record<LiveMetricInfo["tone"], string> = {
  default: "text-foreground",
  accent: "text-accent-text",
  success: "text-success",
  warning: "text-warning",
  destructive: "text-destructive-text",
}

export function PreparationClient() {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const queryClient = useQueryClient()
  const isMobile = useIsMobile()

  const rawKind = (searchParams?.get("kind") ?? "ALL").trim().toUpperCase()
  const urlKind = VALID_KINDS.has(rawKind) ? rawKind : "ALL"
  const rawStatus = (searchParams?.get("status") ?? "active")
    .trim()
    .toLowerCase()
  const urlStatus = VALID_STATUSES.has(rawStatus) ? rawStatus : "active"
  const urlPinned =
    searchParams?.get("pinned") === "1" ||
    searchParams?.get("pinned") === "true"

  const [kind, setKindState] = useState(urlKind)
  const [status, setStatusState] = useState(urlStatus)
  const [pinnedOnly, setPinnedOnlyState] = useState(urlPinned)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [search, setSearch] = useState(() =>
    (searchParams?.get("q") ?? "").trim()
  )
  const [searchOpen, setSearchOpen] = useState(() =>
    Boolean((searchParams?.get("q") ?? "").trim())
  )
  const searchInputRef = useRef<HTMLInputElement>(null)
  const debouncedSearch = useDebouncedValue(search.trim(), 260)

  const [adding, setAdding] = useState(false)
  const [addingKind, setAddingKind] =
    useState<PreparationCreateInput["kind"]>("STUDY")
  const [dialogInstance, setDialogInstance] = useState(0)

  const [editingItem, setEditingItem] = useState<PreparationItem | null>(null)
  const [editPinned, setEditPinned] = useState(false)
  const [editTargetDate, setEditTargetDate] = useState("")
  const [editNote, setEditNote] = useState("")
  const [editCount, setEditCount] = useState("20")
  const [editDifficulty, setEditDifficulty] = useState("ALL")

  const [page, setPage] = useResettablePage(
    `${kind}:${status}:${pinnedOnly}:${debouncedSearch}`
  )
  const [launchingId, setLaunchingId] = useState<string | null>(null)
  const launchLock = useRef(false)
  const [nowMs] = useState(() => Date.now())

  const openAddDialog = (presetKind?: PreparationCreateInput["kind"]) => {
    const resolved: PreparationCreateInput["kind"] =
      presetKind ??
      (kind !== "ALL" ? (kind as PreparationCreateInput["kind"]) : "STUDY")
    setAddingKind(resolved)
    setDialogInstance((n) => n + 1)
    setAdding(true)
  }

  const syncUrl = useCallback(
    (next: {
      kind?: string
      status?: string
      pinnedOnly?: boolean
      q?: string
    }) => {
      if (!pathname) return
      const targetKind = next.kind ?? kind
      const targetStatus = next.status ?? status
      const targetPinned = next.pinnedOnly ?? pinnedOnly
      const targetQ = next.q !== undefined ? next.q : search.trim()
      const params = new URLSearchParams()
      if (targetKind !== "ALL") params.set("kind", targetKind)
      if (targetStatus !== "active") params.set("status", targetStatus)
      if (targetPinned) params.set("pinned", "1")
      if (targetQ) params.set("q", targetQ)
      const qs = params.toString()
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false })
    },
    [kind, pathname, pinnedOnly, router, search, status]
  )

  const setKind = (nextKind: string) => {
    setKindState(nextKind)
    syncUrl({ kind: nextKind })
  }

  const setStatus = (nextStatus: string) => {
    setStatusState(nextStatus)
    syncUrl({ status: nextStatus })
  }

  const setPinnedOnly = (nextPinned: boolean) => {
    setPinnedOnlyState(nextPinned)
    syncUrl({ pinnedOnly: nextPinned })
  }

  const list = useQuery({
    queryKey: queryKeys.preparation.list({
      kind,
      status,
      pinnedOnly,
      q: debouncedSearch,
      page,
    }),
    queryFn: async ({ signal }) => {
      const params = new URLSearchParams({
        kind,
        status,
        page: String(page),
        pageSize: "12",
      })
      if (pinnedOnly) params.set("pinnedOnly", "1")
      if (debouncedSearch) params.set("q", debouncedSearch)
      return (
        await api.get<PreparationListResponse>(
          `/preparation?${params.toString()}`,
          { signal }
        )
      ).data
    },
    placeholderData: keepPreviousData,
  })

  const refresh = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.preparation.all }),
      queryClient.invalidateQueries({
        queryKey: queryKeys.workspaceSummary(true),
      }),
    ])
  }

  const update = useMutation({
    mutationFn: ({
      id,
      patch,
    }: {
      id: string
      patch: PreparationUpdateInput
    }) => api.patch<{ item: PreparationItem }>(`/preparation/${id}`, patch),
    onSuccess: async () => {
      await refresh()
    },
    onError: (error) => toast.error(errorMessage(error)),
  })

  const remove = useMutation({
    mutationFn: (id: string) => api.delete(`/preparation/${id}`),
    onSuccess: async () => {
      await refresh()
      toast.success("Removed from list.")
    },
    onError: (error) => toast.error(errorMessage(error)),
  })

  const openEditDialog = (item: PreparationItem) => {
    setEditingItem(item)
    setEditPinned(Boolean(item.pinned))
    setEditTargetDate(item.targetDateIso ?? "")
    setEditNote(item.note ?? "")
    setEditCount(String(item.questionCount ?? 20))
    setEditDifficulty(item.difficulty ? String(item.difficulty) : "ALL")
  }

  const saveEditDialog = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!editingItem) return
    const isCountEditable =
      editingItem.kind === "PRACTICE" || editingItem.kind === "MISTAKES"
    const parsedCount = Number(editCount)
    if (
      isCountEditable &&
      (!Number.isInteger(parsedCount) || parsedCount < 1 || parsedCount > 100)
    ) {
      toast.error("Question count must be between 1 and 100.")
      return
    }
    const patch: PreparationUpdateInput = {
      pinned: editPinned,
      targetDate: editTargetDate.trim() || null,
      note: editNote.trim() || null,
      ...(isCountEditable ? { questionCount: parsedCount } : {}),
      ...(editingItem.kind === "PRACTICE"
        ? {
            difficulty:
              editDifficulty !== "ALL" ? Number(editDifficulty) : null,
          }
        : {}),
    }
    try {
      await update.mutateAsync({ id: editingItem.id, patch })
      toast.success("Preparation item updated.")
      setEditingItem(null)
    } catch {
      // handled by mutation onError
    }
  }

  const launchDrill = async (item: PreparationItem) => {
    if (launchLock.current || item.available === false) return
    launchLock.current = true
    setLaunchingId(item.id)
    try {
      const result = await api.post<{ exam: Exam }>("/exams", {
        mode: item.kind === "MISTAKES" ? "FIX_IT_CUSTOM" : "CUSTOM_PRACTICE",
        subjectId: item.subjectId,
        topicId: item.topicId,
        maxQuestions: item.questionCount ?? 15,
        difficulty: item.difficulty,
        title: item.title,
      })
      router.push(`/exams/${result.data.exam.id}`)
    } catch (error) {
      toast.error(errorMessage(error))
    } finally {
      launchLock.current = false
      setLaunchingId(null)
    }
  }

  const counts = list.data?.counts
  const remainingCount = counts ? Math.max(0, counts.all - counts.completed) : 0
  const pinnedCount = counts?.pinned ?? 0
  const completionPct =
    counts && counts.all > 0
      ? Math.round((counts.completed / counts.all) * 100)
      : 0

  const kindOptions: Array<{
    value: "ALL" | PreparationKind
    label: string
    count?: number
    icon: typeof ClipboardList
  }> = [
    { value: "ALL", label: "All Types", count: counts?.all, icon: ClipboardList },
    { value: "STUDY", label: "Study", count: counts?.study, icon: BookOpen },
    {
      value: "EXAM",
      label: "Exam",
      count: counts?.exam,
      icon: ClipboardList,
    },
    {
      value: "PRACTICE",
      label: "Practice",
      count: counts?.practice,
      icon: Target,
    },
    {
      value: "PAPER",
      label: "Question Bank",
      count: counts?.paper,
      icon: Database,
    },
    {
      value: "MISTAKES",
      label: "Mistakes",
      count: counts?.mistakes,
      icon: AlertCircle,
    },
    {
      value: "REVIEW",
      label: "Review Deck",
      count: counts?.review,
      icon: Layers,
    },
  ]

  const activeKindMeta =
    kind !== "ALL" ? PREPARATION_KINDS[kind as PreparationKind] : null
  const activeFacetCount = (kind !== "ALL" ? 1 : 0) + (pinnedOnly ? 1 : 0)
  const mobileActiveFilterCount =
    activeFacetCount + (debouncedSearch ? 1 : 0)

  const resetFilters = () => {
    setKindState("ALL")
    setStatusState("active")
    setPinnedOnlyState(false)
    setSearch("")
    setSearchOpen(false)
    setFiltersOpen(false)
    syncUrl({ kind: "ALL", status: "active", pinnedOnly: false, q: "" })
  }

  const hasFiltersActive =
    kind !== "ALL" ||
    status !== "active" ||
    pinnedOnly ||
    Boolean(debouncedSearch)

  const hasChipFilters =
    kind !== "ALL" || pinnedOnly || Boolean(debouncedSearch)

  const items = list.data?.items ?? []

  const shouldGroupPinned =
    status === "active" &&
    !pinnedOnly &&
    items.some((item) => item.pinned && !item.completed) &&
    items.some((item) => !item.pinned || item.completed)

  const pinnedItems = shouldGroupPinned
    ? items.filter((item) => item.pinned && !item.completed)
    : []
  const regularItems = shouldGroupPinned
    ? items.filter((item) => !item.pinned || item.completed)
    : items

  const todayIso = getLocalDateIso(0)
  const tomorrowIso = getLocalDateIso(1)

  const renderCard = (item: PreparationItem) => {
    const details = PREPARATION_KINDS[item.kind]
    const Icon = details.icon
    const unavailable = item.available === false
    const live = item.live
    const subtitle = formatCleanSubtitle(item)
    const liveMetrics = getLiveMetrics(item, nowMs)
    const dateMeta = getTargetDateLabel(
      item.targetDateIso ?? null,
      item.completed
    )
    const busy =
      (update.isPending && update.variables?.id === item.id) ||
      (remove.isPending && remove.variables === item.id)

    const toneStyle = KIND_TONE_STYLES[details.tone]
    const hasMastery =
      (item.kind === "STUDY" || item.kind === "PRACTICE") &&
      typeof live?.masteryPercent === "number"
    const hasVideos =
      item.kind === "STUDY" &&
      typeof live?.videosTotal === "number" &&
      live.videosTotal > 0
    const allVideosWatched =
      hasVideos && (live?.videosWatched ?? 0) >= (live?.videosTotal ?? 0)
    const hasReviewTelemetry =
      item.kind === "REVIEW" && typeof live?.totalCards === "number"
    const reviewTotal = live?.totalCards ?? 0
    const reviewDue = live?.dueCards ?? 0
    const reviewNew = live?.newCards ?? 0
    const reviewRemaining = reviewDue + reviewNew
    const reviewDone = Math.max(0, reviewTotal - reviewRemaining)
    const reviewAllDone = reviewTotal > 0 && reviewRemaining === 0

    const showReadyBanner =
      Boolean(live?.readyToComplete) && !item.completed && !unavailable
    const hasTelemetry =
      hasMastery || hasVideos || hasReviewTelemetry || liveMetrics.length > 0
    const hasBodyContent = hasTelemetry || Boolean(item.note) || showReadyBanner

    const hasResume = item.kind === "EXAM" && Boolean(live?.inProgressAttemptId)
    const primaryCtaLabel = hasResume
      ? "Resume"
      : item.kind === "EXAM" && (live?.attemptCount ?? 0) > 0
        ? "Retake"
        : item.kind === "REVIEW" && (live?.dueCards ?? 0) > 0
          ? `Review (${live!.dueCards})`
          : details.action

    return (
      <Card
        key={item.id}
        className={cn(
          "relative gap-2.5 rounded-[20px] border-border/75 bg-surface-elevated pt-3.5 shadow-sm transition-[border-color,box-shadow] duration-200",
          !unavailable && "hover:border-primary/35 hover:shadow-md",
          item.pinned &&
            !item.completed &&
            !unavailable &&
            "border-primary/40",
          unavailable && "border-warning/35 bg-surface-elevated/80 shadow-none"
        )}
      >
        {item.pinned && !item.completed && !unavailable && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-linear-to-r from-primary via-primary/75 to-primary/15"
          />
        )}

        <CardHeader className="gap-2.5 px-3.5">
          {/* Compact Icon + Contextual Status Row + Top-Right Circle Controls */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <div
                aria-hidden="true"
                className={cn(
                  "flex size-9 shrink-0 items-center justify-center rounded-full border transition-colors",
                  unavailable
                    ? KIND_TONE_STYLES.warning.icon
                    : toneStyle.icon
                )}
              >
                <Icon className="size-4 stroke-[2.2]" />
              </div>

              <div className="flex min-w-0 flex-wrap items-center gap-1">
                {item.pinned && !item.completed && !unavailable && (
                  <Badge
                    variant="accent"
                    className="h-5 gap-1 rounded-full border-transparent px-2 py-0 text-[11px] font-extrabold"
                  >
                    <Pin aria-hidden="true" />
                    Focus
                  </Badge>
                )}

                {dateMeta && (
                  <Badge
                    variant={dateMeta.variant}
                    className="h-5 gap-1 rounded-full border-transparent px-2 py-0 text-[11px] font-extrabold"
                  >
                    <Calendar aria-hidden="true" />
                    {dateMeta.text}
                  </Badge>
                )}

                {item.completed && !unavailable && (
                  <Badge
                    variant="success"
                    className="h-5 gap-1 rounded-full border-transparent px-2 py-0 text-[11px] font-extrabold"
                  >
                    <Check aria-hidden="true" />
                    Done
                  </Badge>
                )}

                {unavailable && (
                  <Badge
                    variant="warning"
                    className="h-5 rounded-full border-transparent px-2 py-0 text-[11px] font-extrabold"
                  >
                    Unavailable
                  </Badge>
                )}
              </div>
            </div>

            <div className="-mr-1 flex shrink-0 items-center gap-0.5">
              <Tooltip>
                <TooltipTrigger asChild>
                  <span className="inline-flex size-8 items-center justify-center rounded-full transition-colors hover:bg-muted/60">
                    <Checkbox
                      checked={item.completed}
                      disabled={busy || unavailable}
                      onCheckedChange={(checked) =>
                        update.mutate({
                          id: item.id,
                          patch: { completed: checked === true },
                        })
                      }
                      className="size-5.5 rounded-full border-[1.75px] border-border bg-surface-elevated shadow-2xs transition-[border-color,background-color,box-shadow] duration-150 hover:border-primary/60 hover:bg-accent/50 data-checked:border-primary data-checked:bg-primary data-checked:text-primary-foreground data-checked:shadow-xs [&_[data-slot=checkbox-indicator]>svg]:size-3.5 [&_[data-slot=checkbox-indicator]>svg]:stroke-[2.6]"
                      aria-label={`${item.completed ? "Mark as remaining" : "Mark as completed"}: ${item.title}`}
                    />
                  </span>
                </TooltipTrigger>
                <TooltipContent>
                  {item.completed ? "Mark as remaining" : "Mark as completed"}
                </TooltipContent>
              </Tooltip>

              {!unavailable && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      disabled={busy}
                      className="size-8 min-h-8! rounded-full text-foreground/70 hover:bg-muted/70 hover:text-foreground"
                      aria-label={`More options: ${item.title}`}
                    >
                      <MoreHorizontal aria-hidden="true" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="min-w-52">
                    <DropdownMenuGroup>
                      <DropdownMenuItem
                        onSelect={() =>
                          update.mutate({
                            id: item.id,
                            patch: { pinned: !item.pinned },
                          })
                        }
                      >
                        {item.pinned ? (
                          <PinOff aria-hidden="true" />
                        ) : (
                          <Pin aria-hidden="true" />
                        )}
                        {item.pinned
                          ? "Remove from Focus"
                          : "Pin to Today's Focus"}
                      </DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => openEditDialog(item)}>
                        <Pencil aria-hidden="true" />
                        Edit
                      </DropdownMenuItem>
                      {item.kind === "PAPER" && live?.paperExamId && (
                        <DropdownMenuItem asChild>
                          <Link href={`/exams/${live.paperExamId}`}>
                            <Target aria-hidden="true" />
                            Take Practice Exam
                          </Link>
                        </DropdownMenuItem>
                      )}
                      <DropdownMenuItem
                        onSelect={() =>
                          update.mutate({
                            id: item.id,
                            patch: { completed: !item.completed },
                          })
                        }
                      >
                        <RotateCcw aria-hidden="true" />
                        {item.completed ? "Mark as remaining" : "Mark as done"}
                      </DropdownMenuItem>
                    </DropdownMenuGroup>
                    <DropdownMenuSeparator />
                    <DropdownMenuGroup>
                      <DropdownMenuItem
                        onSelect={() => remove.mutate(item.id)}
                        variant="destructive"
                      >
                        <Trash2 aria-hidden="true" />
                        Remove from list
                      </DropdownMenuItem>
                    </DropdownMenuGroup>
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </div>
          </div>

          {/* Full-Width High-Readability Bold Title & Context Line */}
          <div className="flex min-w-0 flex-col gap-1">
            <CardTitle
              className={cn(
                "font-display text-[15px] leading-snug font-extrabold tracking-[-0.015em] text-pretty text-foreground wrap-anywhere",
                unavailable && "text-muted-foreground"
              )}
            >
              {item.title}
            </CardTitle>

            <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs leading-snug font-bold text-foreground/70">
              <span className="shrink-0 text-foreground/85">
                {details.label}
              </span>
              {subtitle && (
                <>
                  <span
                    aria-hidden="true"
                    className="h-3 w-px shrink-0 bg-border"
                  />
                  <span className="min-w-0 truncate">{subtitle}</span>
                </>
              )}
            </div>
          </div>
        </CardHeader>

        {hasBodyContent && (
          <CardContent className="flex flex-col gap-2 px-3.5">
            {(hasMastery || hasVideos) && (
              <div className="flex flex-col gap-2 rounded-xl border border-border/55 bg-muted/45 px-3 py-2.5 tabular-nums">
                <div className="flex items-center justify-between gap-2 text-xs font-extrabold">
                  {hasMastery ? (
                    <span
                      className={cn(
                        "inline-flex items-center gap-1.5",
                        live!.masteryPercent! >= 70
                          ? "text-success"
                          : "text-foreground"
                      )}
                    >
                      <Gauge
                        className={cn(
                          "size-3.5 shrink-0",
                          live!.masteryPercent! >= 70
                            ? "text-success"
                            : "text-primary"
                        )}
                        aria-hidden="true"
                      />
                      <span>{live!.masteryPercent}% mastery</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-foreground/80">
                      <PlayCircle
                        className="size-3.5 shrink-0 text-primary"
                        aria-hidden="true"
                      />
                      <span>Videos</span>
                    </span>
                  )}

                  {hasVideos && (
                    <span
                      className={cn(
                        "inline-flex shrink-0 items-center gap-1",
                        allVideosWatched
                          ? "text-success"
                          : "text-foreground/80"
                      )}
                    >
                      {allVideosWatched ? (
                        <CheckCircle2
                          className="size-3.5 shrink-0"
                          aria-hidden="true"
                        />
                      ) : (
                        <PlayCircle
                          className="size-3.5 shrink-0"
                          aria-hidden="true"
                        />
                      )}
                      <span>
                        {live!.videosWatched ?? 0}/{live!.videosTotal} videos
                      </span>
                    </span>
                  )}
                </div>

                {hasMastery ? (
                  <Progress
                    value={live!.masteryPercent!}
                    label={`Mastery ${live!.masteryPercent}%`}
                    className="h-1.5 bg-border/65"
                    indicatorClassName={
                      live!.masteryPercent! >= 70 ? "bg-success" : "bg-primary"
                    }
                  />
                ) : (
                  <Progress
                    value={live!.videosWatched ?? 0}
                    max={live!.videosTotal}
                    label={`Videos ${live!.videosWatched ?? 0}/${live!.videosTotal}`}
                    className="h-1.5 bg-border/65"
                    indicatorClassName={
                      allVideosWatched ? "bg-success" : "bg-primary"
                    }
                  />
                )}
              </div>
            )}

            {hasReviewTelemetry && (
              <div className="flex flex-col gap-2 rounded-xl border border-border/55 bg-muted/45 px-3 py-2.5 tabular-nums">
                <div className="flex items-center justify-between gap-2 text-xs font-extrabold">
                  <span
                    className={cn(
                      "inline-flex min-w-0 items-center gap-1.5",
                      reviewAllDone ? "text-success" : "text-foreground"
                    )}
                  >
                    {reviewAllDone ? (
                      <CheckCircle2
                        className="size-3.5 shrink-0"
                        aria-hidden="true"
                      />
                    ) : (
                      <Layers
                        className="size-3.5 shrink-0 text-primary"
                        aria-hidden="true"
                      />
                    )}
                    <span className="truncate">
                      {reviewRemaining > 0
                        ? `${reviewDue} due · ${reviewNew} new`
                        : reviewTotal > 0
                          ? "Review complete"
                          : "No cards"}
                    </span>
                  </span>
                  {reviewTotal > 0 && (
                    <span className="shrink-0 text-foreground/75">
                      {reviewDone}/{reviewTotal}
                    </span>
                  )}
                </div>
                {reviewTotal > 0 && (
                  <Progress
                    value={reviewDone}
                    max={reviewTotal}
                    label={`Review ${reviewDone}/${reviewTotal}`}
                    className="h-1.5 bg-border/65"
                    indicatorClassName={
                      reviewAllDone ? "bg-success" : "bg-primary"
                    }
                  />
                )}
              </div>
            )}

            {liveMetrics.length > 0 && (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-border/55 bg-muted/45 px-3 py-2 text-xs font-extrabold tabular-nums">
                {liveMetrics.map((metric) => {
                  const MetricIcon = metric.icon
                  return (
                    <span
                      key={metric.text}
                      className={cn(
                        "inline-flex items-center gap-1.5",
                        METRIC_TONE_CLASS[metric.tone]
                      )}
                    >
                      {metric.pulse && (
                        <span
                          aria-hidden="true"
                          className="size-2 shrink-0 rounded-full bg-primary"
                        />
                      )}
                      {MetricIcon && (
                        <MetricIcon
                          className={cn(
                            "size-3.5 shrink-0",
                            metric.tone === "default" && "text-primary"
                          )}
                          aria-hidden="true"
                        />
                      )}
                      <span>{metric.text}</span>
                    </span>
                  )
                })}
              </div>
            )}

            {item.note && (
              <div className="flex items-start gap-2 rounded-xl border border-border/50 bg-muted/35 px-3 py-2 text-xs leading-relaxed font-bold text-foreground/90">
                <StickyNote
                  className="mt-0.5 size-3.5 shrink-0 text-primary"
                  aria-hidden="true"
                />
                <span className="line-clamp-2 wrap-anywhere">{item.note}</span>
              </div>
            )}

            {showReadyBanner && (
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  update.mutate({
                    id: item.id,
                    patch: { completed: true },
                  })
                }
                className="group/ready flex w-full items-center justify-between gap-2 rounded-xl border border-success/30 bg-success-subtle/55 px-3 py-2 text-left text-[11.5px] font-extrabold text-success transition-[background-color,border-color] duration-150 hover:border-success/50 hover:bg-success-subtle/85 focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50"
              >
                <span className="flex min-w-0 items-center gap-2">
                  <span className="flex size-4.5 shrink-0 items-center justify-center rounded-full bg-success/15 text-success transition-colors group-hover/ready:bg-success group-hover/ready:text-primary-foreground">
                    <Check className="size-3 stroke-[2.6]" aria-hidden="true" />
                  </span>
                  <span className="leading-snug">
                    Ready — mark as completed
                  </span>
                </span>
                <ArrowRight
                  className="size-3.5 shrink-0 opacity-75 transition-transform duration-150 group-hover/ready:translate-x-0.5 group-hover/ready:opacity-100"
                  aria-hidden="true"
                />
              </button>
            )}
          </CardContent>
        )}

        <CardFooter className="mt-auto justify-between gap-2 border-t-0 bg-transparent px-3.5 pt-0.5 pb-3.5">
          {!unavailable && !item.completed ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <Toggle
                  variant="default"
                  size="sm"
                  pressed={item.pinned}
                  disabled={busy}
                  onPressedChange={(nextPinned) =>
                    update.mutate({
                      id: item.id,
                      patch: { pinned: nextPinned },
                    })
                  }
                  aria-label={
                    item.pinned
                      ? `Remove from Focus: ${item.title}`
                      : `Pin to Today's Focus: ${item.title}`
                  }
                  className="size-8 rounded-full border border-border/70 bg-muted/40 p-0 text-foreground/75 hover:border-primary/30 hover:bg-accent/60 hover:text-accent-text aria-pressed:border-primary/35 aria-pressed:bg-accent aria-pressed:text-accent-text data-[state=on]:border-primary/35 data-[state=on]:bg-accent data-[state=on]:text-accent-text"
                >
                  <Pin className="size-3.5 stroke-[2.2]" aria-hidden="true" />
                </Toggle>
              </TooltipTrigger>
              <TooltipContent>
                {item.pinned ? "Remove from Focus" : "Pin to Today's Focus"}
              </TooltipContent>
            </Tooltip>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-foreground/85">
              {unavailable ? (
                <>
                  <AlertCircle
                    className="size-4 shrink-0 text-warning"
                    aria-hidden="true"
                  />
                  No longer available
                </>
              ) : (
                <>
                  <CheckCircle2
                    className="size-4 shrink-0 text-success"
                    aria-hidden="true"
                  />
                  Completed
                </>
              )}
            </span>
          )}

          {unavailable ? (
            <Button
              type="button"
              variant="destructive"
              size="sm"
              disabled={busy}
              onClick={() => remove.mutate(item.id)}
              className="h-8 min-h-8! rounded-full px-3 text-xs font-extrabold"
            >
              {remove.isPending && remove.variables === item.id ? (
                <Spinner data-icon="inline-start" />
              ) : (
                <Trash2 data-icon="inline-start" aria-hidden="true" />
              )}
              Remove from list
            </Button>
          ) : item.kind === "PRACTICE" || item.kind === "MISTAKES" ? (
            <Button
              disabled={launchingId !== null || busy}
              onClick={() => void launchDrill(item)}
              variant={item.completed ? "outline" : "default"}
              size="sm"
              className="h-8 min-h-8! rounded-full px-3.5 text-xs font-extrabold shadow-2xs"
            >
              {launchingId === item.id ? (
                <Spinner data-icon="inline-start" />
              ) : (
                <Icon data-icon="inline-start" aria-hidden="true" />
              )}
              {primaryCtaLabel}
            </Button>
          ) : (
            <Button
              asChild
              variant={hasResume || !item.completed ? "default" : "outline"}
              size="sm"
              className="group/cta h-8 min-h-8! rounded-full px-3.5 text-xs font-extrabold shadow-2xs"
            >
              <Link href={item.href}>
                {primaryCtaLabel}
                <ArrowRight
                  data-icon="inline-end"
                  className="transition-transform duration-150 group-hover/cta:translate-x-0.5"
                  aria-hidden="true"
                />
              </Link>
            </Button>
          )}
        </CardFooter>
      </Card>
    )
  }

  const filterTriggerButton = (
    <Button
      type="button"
      variant={
        (isMobile ? mobileActiveFilterCount : activeFacetCount) > 0
          ? "outline-primary"
          : "outline"
      }
      onClick={isMobile ? () => setFiltersOpen(true) : undefined}
      className="relative size-10 shrink-0 rounded-full border-border/80 bg-surface-elevated p-0 font-extrabold shadow-2xs"
    >
      <SlidersHorizontal className="size-4" aria-hidden="true" />
      <span className="sr-only">Filters</span>
      {(isMobile ? mobileActiveFilterCount : activeFacetCount) > 0 && (
        <span
          aria-hidden="true"
          className="absolute -top-1 -right-1 flex size-[18px] items-center justify-center rounded-full bg-primary text-[10px] font-extrabold text-primary-foreground tabular-nums shadow-xs ring-2 ring-background"
        >
          {isMobile ? mobileActiveFilterCount : activeFacetCount}
        </span>
      )}
    </Button>
  )

  const renderFilterFields = (closeOnKindSelect: boolean, switchId: string) => (
    <FieldGroup className="gap-4">
      <Field>
        <FieldLabel>Task Type</FieldLabel>
        <ToggleGroup
          type="single"
          variant="surface"
          size="sm"
          value={kind}
          onValueChange={(next) => {
            if (next) {
              setKind(next)
              if (closeOnKindSelect) setFiltersOpen(false)
            }
          }}
          aria-label="Filter by preparation type"
          className="grid w-full grid-cols-2"
        >
          {kindOptions.map((option) => {
            const OptionIcon = option.icon
            return (
              <ToggleGroupItem
                key={option.value}
                value={option.value}
                className="h-10 w-full justify-between rounded-xl px-3 md:h-9"
              >
                <span className="flex min-w-0 items-center gap-1.5">
                  <OptionIcon aria-hidden="true" />
                  <span className="truncate">{option.label}</span>
                </span>
                {typeof option.count === "number" && (
                  <span className="tabular-nums">{option.count}</span>
                )}
              </ToggleGroupItem>
            )
          })}
        </ToggleGroup>
      </Field>

      <Separator />

      <Field orientation="horizontal" className="justify-between">
        <FieldLabel htmlFor={switchId} className="flex items-center gap-2">
          <span>Today&apos;s Focus only</span>
          {pinnedCount > 0 && (
            <Badge variant="accent" className="tabular-nums">
              {pinnedCount}
            </Badge>
          )}
        </FieldLabel>
        <Switch
          id={switchId}
          checked={pinnedOnly}
          onCheckedChange={setPinnedOnly}
        />
      </Field>
    </FieldGroup>
  )

  return (
    <TooltipProvider>
      <div className="flex w-full min-w-0 flex-col gap-3.5">
        <h1 className="sr-only">My Preparation</h1>

        {/* Unified Single-Line Command Bar Across All Devices */}
        <section
          aria-label="My Preparation filters"
          className="flex flex-col gap-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 flex-1 items-center gap-2.5 md:flex-none">
              <Tabs
                value={status}
                onValueChange={setStatus}
                className="min-w-0 flex-1 md:flex-none"
              >
                <TabsList
                  aria-label="Preparation status"
                  className="h-10 w-full gap-0.5 rounded-full border border-border/70 bg-muted/70 p-0.5 md:w-fit md:gap-1 md:p-1"
                >
                  <TabsTrigger
                    value="active"
                    className="h-full min-h-0! flex-1 rounded-full border border-transparent bg-transparent px-2.5 py-0 text-xs font-extrabold text-foreground/80 tabular-nums shadow-none transition-all hover:text-foreground data-[state=active]:border-primary/25 data-[state=active]:bg-surface-elevated data-[state=active]:font-extrabold data-[state=active]:text-accent-text data-[state=active]:shadow-xs data-active:border-primary/25 data-active:bg-surface-elevated data-active:font-extrabold data-active:text-accent-text md:h-8 md:flex-none md:px-4 md:text-[13px]"
                  >
                    <span className="sm:hidden">Left</span>
                    <span className="hidden sm:inline">Remaining</span>
                    {counts ? ` ${remainingCount}` : ""}
                  </TabsTrigger>
                  <TabsTrigger
                    value="completed"
                    className="h-full min-h-0! flex-1 rounded-full border border-transparent bg-transparent px-2.5 py-0 text-xs font-extrabold text-foreground/80 tabular-nums shadow-none transition-all hover:text-foreground data-[state=active]:border-primary/25 data-[state=active]:bg-surface-elevated data-[state=active]:font-extrabold data-[state=active]:text-accent-text data-[state=active]:shadow-xs data-active:border-primary/25 data-active:bg-surface-elevated data-active:font-extrabold data-active:text-accent-text md:h-8 md:flex-none md:px-4 md:text-[13px]"
                  >
                    <span className="sm:hidden">Done</span>
                    <span className="hidden sm:inline">Completed</span>
                    {counts ? ` ${counts.completed}` : ""}
                  </TabsTrigger>
                  <TabsTrigger
                    value="all"
                    className="h-full min-h-0! flex-1 rounded-full border border-transparent bg-transparent px-2.5 py-0 text-xs font-extrabold text-foreground/80 tabular-nums shadow-none transition-all hover:text-foreground data-[state=active]:border-primary/25 data-[state=active]:bg-surface-elevated data-[state=active]:font-extrabold data-[state=active]:text-accent-text data-[state=active]:shadow-xs data-active:border-primary/25 data-active:bg-surface-elevated data-active:font-extrabold data-active:text-accent-text md:h-8 md:flex-none md:px-4 md:text-[13px]"
                  >
                    All{counts ? ` ${counts.all}` : ""}
                  </TabsTrigger>
                </TabsList>
              </Tabs>

              {counts && counts.all > 0 && (
                <div className="hidden h-10 items-center gap-2.5 rounded-full border border-border/75 bg-surface-elevated px-3.5 text-xs font-extrabold text-foreground shadow-2xs tabular-nums lg:inline-flex">
                  <Progress
                    value={completionPct}
                    label={`Preparation progress ${completionPct}%`}
                    className="h-1.5 w-12 bg-border/65"
                    indicatorClassName={
                      remainingCount === 0 ? "bg-success" : "bg-primary"
                    }
                  />
                  <span>
                    {counts.completed}/{counts.all}
                  </span>
                  <span className="text-foreground/70">{completionPct}%</span>
                </div>
              )}
            </div>

            <div className="flex shrink-0 items-center gap-1.5 md:gap-2">
              {/* Desktop inline expandable search (on mobile, search lives inside the Filter Sheet) */}
              <div className="hidden items-center md:flex">
                {searchOpen || search ? (
                  <InputGroup className="h-10 w-64 rounded-full border-border/80 bg-surface-elevated shadow-2xs">
                    <InputGroupAddon align="inline-start">
                      <Search aria-hidden="true" />
                    </InputGroupAddon>
                    <InputGroupInput
                      ref={searchInputRef}
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Escape") {
                          setSearch("")
                          setSearchOpen(false)
                          syncUrl({ q: "" })
                        }
                      }}
                      placeholder="Search topics or notes…"
                      aria-label="Search preparation list"
                      className="text-sm font-bold"
                    />
                    <InputGroupAddon align="inline-end">
                      <InputGroupButton
                        size="icon-xs"
                        className="rounded-full"
                        aria-label="Close search"
                        onClick={() => {
                          setSearch("")
                          setSearchOpen(false)
                          syncUrl({ q: "" })
                        }}
                      >
                        <X aria-hidden="true" />
                      </InputGroupButton>
                    </InputGroupAddon>
                  </InputGroup>
                ) : (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        aria-label="Search preparation list"
                        onClick={() => {
                          setSearchOpen(true)
                          requestAnimationFrame(() =>
                            searchInputRef.current?.focus()
                          )
                        }}
                        className="size-10 rounded-full border-border/80 bg-surface-elevated text-foreground/80 shadow-2xs hover:border-primary/35 hover:text-foreground"
                      >
                        <Search className="size-4" aria-hidden="true" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>Search</TooltipContent>
                  </Tooltip>
                )}
              </div>

              {isMobile ? (
                filterTriggerButton
              ) : (
                <Popover open={filtersOpen} onOpenChange={setFiltersOpen}>
                  <PopoverTrigger asChild>{filterTriggerButton}</PopoverTrigger>
                  <PopoverContent align="end" className="w-80 rounded-2xl p-4">
                    <PopoverHeader>
                      <PopoverTitle>Preparation Filters</PopoverTitle>
                      <PopoverDescription>
                        Filter your list by task type or priority.
                      </PopoverDescription>
                    </PopoverHeader>
                    <Separator />
                    {renderFilterFields(true, "prep-filter-pinned")}
                    {activeFacetCount > 0 && (
                      <>
                        <Separator />
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setKindState("ALL")
                            setPinnedOnlyState(false)
                            syncUrl({ kind: "ALL", pinnedOnly: false })
                          }}
                        >
                          <FilterX
                            data-icon="inline-start"
                            aria-hidden="true"
                          />
                          Clear all
                        </Button>
                      </>
                    )}
                  </PopoverContent>
                </Popover>
              )}

              {/* Unified Circular Primary + Button on Every Screen Size */}
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    onClick={() => openAddDialog()}
                    aria-label="Add to Preparation"
                    className="size-10 shrink-0 rounded-full p-0 shadow-sm"
                  >
                    <Plus className="size-4.5 stroke-[2.5]" aria-hidden="true" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Add to Preparation</TooltipContent>
              </Tooltip>
            </div>
          </div>

          {hasChipFilters && (
            <div className="flex flex-wrap items-center gap-1.5 md:gap-2">
              {kind !== "ALL" && activeKindMeta && (
                <Badge variant="accent" className="h-7 gap-1 pr-1 pl-2.5 text-xs">
                  Type: {activeKindMeta.label}
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    aria-label="Remove type filter"
                    onClick={() => setKind("ALL")}
                    className="size-5 min-h-0! rounded-full"
                  >
                    <X aria-hidden="true" />
                  </Button>
                </Badge>
              )}
              {pinnedOnly && (
                <Badge variant="accent" className="h-7 gap-1 pr-1 pl-2.5 text-xs">
                  Today&apos;s Focus
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    aria-label="Remove focus filter"
                    onClick={() => setPinnedOnly(false)}
                    className="size-5 min-h-0! rounded-full"
                  >
                    <X aria-hidden="true" />
                  </Button>
                </Badge>
              )}
              {debouncedSearch && (
                <Badge variant="accent" className="h-7 gap-1 pr-1 pl-2.5 text-xs">
                  Search: &ldquo;{debouncedSearch}&rdquo;
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    aria-label="Remove search filter"
                    onClick={() => {
                      setSearch("")
                      syncUrl({ q: "" })
                    }}
                    className="size-5 min-h-0! rounded-full"
                  >
                    <X aria-hidden="true" />
                  </Button>
                </Badge>
              )}
              <Button
                type="button"
                variant="ghost"
                size="xs"
                onClick={resetFilters}
                className="h-7 min-h-0! rounded-full px-2.5 text-xs"
              >
                <FilterX data-icon="inline-start" aria-hidden="true" />
                Clear all
              </Button>
            </div>
          )}
        </section>

        {/* Native Mobile Bottom Sheet for Search, Progress & Filters */}
        {isMobile && (
          <Sheet open={filtersOpen} onOpenChange={setFiltersOpen}>
            <SheetContent
              side="bottom"
              className="max-h-[85dvh] gap-4 overflow-y-auto rounded-t-[28px] border-t border-border/80 bg-surface-elevated px-5 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))]"
            >
              <span
                aria-hidden="true"
                className="mx-auto h-1 w-10 shrink-0 rounded-full bg-border"
              />
              <SheetHeader className="p-0 pr-8">
                <SheetTitle className="font-display text-base font-extrabold">
                  Search &amp; Filters
                </SheetTitle>
                <SheetDescription className="text-xs">
                  Find tasks quickly or filter by type and focus.
                </SheetDescription>
              </SheetHeader>

              {counts && counts.all > 0 && (
                <div className="flex flex-col gap-2 rounded-2xl border border-border/60 bg-muted/45 px-3.5 py-2.5 tabular-nums">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span className="text-muted-foreground">
                      Overall Progress
                    </span>
                    <span className="text-foreground">
                      {counts.completed}/{counts.all} done · {completionPct}%
                    </span>
                  </div>
                  <Progress
                    value={completionPct}
                    label={`Preparation progress ${completionPct}%`}
                    className="h-1.5 bg-border/65"
                    indicatorClassName={
                      remainingCount === 0 ? "bg-success" : "bg-primary"
                    }
                  />
                </div>
              )}

              <InputGroup className="h-11 rounded-full border-border/80 bg-background shadow-2xs">
                <InputGroupAddon align="inline-start">
                  <Search aria-hidden="true" />
                </InputGroupAddon>
                <InputGroupInput
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search topics, exams, or notes…"
                  aria-label="Search preparation list"
                  className="text-base font-medium md:text-sm"
                />
                {search && (
                  <InputGroupAddon align="inline-end">
                    <InputGroupButton
                      size="icon-xs"
                      className="size-7 min-h-0! rounded-full"
                      aria-label="Clear search"
                      onClick={() => {
                        setSearch("")
                        syncUrl({ q: "" })
                      }}
                    >
                      <X aria-hidden="true" />
                    </InputGroupButton>
                  </InputGroupAddon>
                )}
              </InputGroup>

              {renderFilterFields(false, "prep-mobile-filter-pinned")}

              <div className="flex items-center gap-2 pt-1">
                {mobileActiveFilterCount > 0 && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setKindState("ALL")
                      setPinnedOnlyState(false)
                      setSearch("")
                      syncUrl({ kind: "ALL", pinnedOnly: false, q: "" })
                    }}
                    className="h-11 flex-1 rounded-full font-bold"
                  >
                    <FilterX data-icon="inline-start" aria-hidden="true" />
                    Clear all
                  </Button>
                )}
                <Button
                  type="button"
                  onClick={() => setFiltersOpen(false)}
                  className="h-11 flex-1 rounded-full font-bold"
                >
                  Show Results
                </Button>
              </div>
            </SheetContent>
          </Sheet>
        )}

        {/* Compact 4-Column Responsive Card Grid (1 → 2 → 3 → 4 cols) */}
        {list.isPending && !list.data ? (
          <div
            role="status"
            aria-label="Loading preparation list"
            className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 xl:gap-3.5"
          >
            {[1, 2, 3, 4].map((id) => (
              <Card
                key={id}
                className="gap-2.5 rounded-[20px] border-border/75 bg-surface-elevated pt-3.5 shadow-sm"
              >
                <CardHeader className="gap-2.5 px-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Skeleton className="size-9 shrink-0 rounded-full" />
                      <Skeleton className="h-5 w-14 rounded-full" />
                    </div>
                    <Skeleton className="size-6 rounded-full" />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <Skeleton className="h-4.5 w-4/5 rounded-md" />
                    <Skeleton className="h-3.5 w-3/5 rounded-md" />
                  </div>
                </CardHeader>
                <CardContent className="px-3.5">
                  <Skeleton className="h-13 w-full rounded-xl" />
                </CardContent>
                <CardFooter className="mt-auto justify-between border-t-0 bg-transparent px-3.5 pt-0.5 pb-3.5">
                  <Skeleton className="size-8 rounded-full" />
                  <Skeleton className="h-8 w-20 rounded-full" />
                </CardFooter>
              </Card>
            ))}
          </div>
        ) : list.isError ? (
          <Alert variant="destructive">
            <AlertCircle aria-hidden="true" />
            <AlertTitle>Could not load preparation list</AlertTitle>
            <AlertDescription>{errorMessage(list.error)}</AlertDescription>
            <AlertAction>
              <Button
                variant="outline"
                size="sm"
                onClick={() => void list.refetch()}
              >
                Try Again
              </Button>
            </AlertAction>
          </Alert>
        ) : !items.length ? (
          <Card className="rounded-[24px] border-border/70 bg-surface-elevated shadow-sm">
            <CardContent className="py-6">
              <Empty>
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    {activeKindMeta ? (
                      <activeKindMeta.icon aria-hidden="true" />
                    ) : (
                      <ClipboardList aria-hidden="true" />
                    )}
                  </EmptyMedia>
                  <EmptyTitle>
                    {counts?.all
                      ? activeKindMeta
                        ? `No "${activeKindMeta.label}" tasks found`
                        : status === "active"
                          ? "All tasks completed"
                          : "No tasks here"
                      : "Your preparation list is empty"}
                  </EmptyTitle>
                  <EmptyDescription>
                    {counts?.all
                      ? status === "active" && !hasChipFilters
                        ? "Add a new preparation task or view your completed list."
                        : "Add a new task or adjust your filters."
                      : "Add study topics, exams, or practice drills to plan your prep."}
                  </EmptyDescription>
                </EmptyHeader>
                <EmptyContent>
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <Button
                      type="button"
                      onClick={() => openAddDialog()}
                      className="rounded-full px-5"
                    >
                      <Plus data-icon="inline-start" aria-hidden="true" />
                      {activeKindMeta
                        ? `Add ${activeKindMeta.label}`
                        : "Add Task"}
                    </Button>
                    {counts?.all && status === "active" && !hasChipFilters ? (
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => setStatus("completed")}
                        className="rounded-full px-5"
                      >
                        View Completed ({counts.completed})
                      </Button>
                    ) : counts?.all && hasFiltersActive ? (
                      <Button
                        type="button"
                        variant="outline"
                        onClick={resetFilters}
                        className="rounded-full px-5"
                      >
                        <FilterX data-icon="inline-start" aria-hidden="true" />
                        Reset Filters
                      </Button>
                    ) : null}
                  </div>
                </EmptyContent>
              </Empty>
            </CardContent>
          </Card>
        ) : shouldGroupPinned ? (
          <div
            className={cn(
              "flex flex-col gap-6 transition-opacity",
              list.isFetching && "opacity-60"
            )}
          >
            <section aria-label="Today's Focus" className="flex flex-col gap-2.5 md:gap-3.5">
              <div className="flex items-center gap-2">
                <Pin
                  className="size-4 text-accent-text"
                  aria-hidden="true"
                />
                <h2 className="font-display text-sm font-extrabold tracking-tight text-foreground md:text-base">
                  Today&apos;s Focus
                </h2>
                <Badge
                  variant="accent"
                  className="rounded-full px-2 py-0 text-[11px] font-extrabold tabular-nums"
                >
                  {pinnedItems.length}
                </Badge>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 xl:gap-3.5">
                {pinnedItems.map(renderCard)}
              </div>
            </section>

            <section aria-label="Remaining Tasks" className="flex flex-col gap-2.5 md:gap-3.5">
              <div className="flex items-center gap-2">
                <h2 className="font-display text-sm font-extrabold tracking-tight text-foreground md:text-base">
                  Remaining Tasks
                </h2>
                <Badge
                  variant="secondary"
                  className="rounded-full px-2 py-0 text-[11px] font-extrabold tabular-nums"
                >
                  {regularItems.length}
                </Badge>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 xl:gap-3.5">
                {regularItems.map(renderCard)}
              </div>
            </section>
          </div>
        ) : (
          <section
            aria-label="My Preparation list"
            className={cn(
              "grid grid-cols-1 gap-3 transition-opacity sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 xl:gap-3.5",
              list.isFetching && "opacity-60"
            )}
          >
            {items.map(renderCard)}
          </section>
        )}

        {!list.isError && (
          <PaginationBar
            pagination={list.data?.pagination}
            onPageChange={setPage}
            loading={list.isFetching}
          />
        )}

        {/* Edit Planner / Practice Config Dialog */}
        <Dialog
          open={editingItem !== null}
          onOpenChange={(open) => {
            if (!open && !update.isPending) setEditingItem(null)
          }}
        >
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Edit Preparation Item</DialogTitle>
              <DialogDescription>{editingItem?.title}</DialogDescription>
            </DialogHeader>
            <form
              onSubmit={(e) => void saveEditDialog(e)}
              className="flex flex-col gap-4"
            >
              <FieldGroup className="gap-4">
                <Field orientation="horizontal" className="justify-between">
                  <FieldLabel htmlFor="prep-edit-pinned">
                    Pin to Today&apos;s Focus
                  </FieldLabel>
                  <Switch
                    id="prep-edit-pinned"
                    checked={editPinned}
                    onCheckedChange={setEditPinned}
                  />
                </Field>

                <Separator />

                <Field>
                  <FieldLabel htmlFor="prep-edit-date">
                    Target Date (optional)
                  </FieldLabel>
                  <div className="flex flex-wrap items-center gap-2">
                    <ToggleGroup
                      type="single"
                      variant="surface"
                      size="sm"
                      value={
                        editTargetDate === todayIso
                          ? todayIso
                          : editTargetDate === tomorrowIso
                            ? tomorrowIso
                            : ""
                      }
                      onValueChange={(value) => setEditTargetDate(value)}
                      aria-label="Quick date presets"
                    >
                      <ToggleGroupItem value={todayIso}>Today</ToggleGroupItem>
                      <ToggleGroupItem value={tomorrowIso}>
                        Tomorrow
                      </ToggleGroupItem>
                    </ToggleGroup>
                    {editTargetDate && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="xs"
                        onClick={() => setEditTargetDate("")}
                      >
                        Clear
                      </Button>
                    )}
                  </div>
                  <DatePicker
                    id="prep-edit-date"
                    value={editTargetDate}
                    onChange={setEditTargetDate}
                    placeholder="Pick a date"
                    aria-label="Target date"
                  />
                </Field>

                {(editingItem?.kind === "PRACTICE" ||
                  editingItem?.kind === "MISTAKES") && (
                  <div className="grid grid-cols-2 gap-3">
                    <Field>
                      <FieldLabel htmlFor="prep-edit-count">
                        Questions
                      </FieldLabel>
                      <Input
                        id="prep-edit-count"
                        type="number"
                        min={1}
                        max={100}
                        value={editCount}
                        onChange={(e) => setEditCount(e.target.value)}
                      />
                    </Field>
                    {editingItem.kind === "PRACTICE" && (
                      <Field>
                        <FieldLabel htmlFor="prep-edit-diff">
                          Difficulty
                        </FieldLabel>
                        <Select
                          value={editDifficulty}
                          onValueChange={setEditDifficulty}
                        >
                          <SelectTrigger id="prep-edit-diff" className="w-full">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectGroup>
                              <SelectItem value="ALL">Mixed</SelectItem>
                              <SelectItem value="1">Easy</SelectItem>
                              <SelectItem value="3">Medium</SelectItem>
                              <SelectItem value="5">Hard</SelectItem>
                            </SelectGroup>
                          </SelectContent>
                        </Select>
                      </Field>
                    )}
                  </div>
                )}

                <Field>
                  <FieldLabel htmlFor="prep-edit-note">
                    Personal Note (optional)
                  </FieldLabel>
                  <Input
                    id="prep-edit-note"
                    maxLength={280}
                    value={editNote}
                    onChange={(e) => setEditNote(e.target.value)}
                    placeholder="e.g. Revise Articles 1–47 before taking exam"
                  />
                </Field>
              </FieldGroup>

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  disabled={update.isPending}
                  onClick={() => setEditingItem(null)}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={update.isPending}>
                  {update.isPending && <Spinner data-icon="inline-start" />}
                  Save
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>

        <AddPreparationDialog
          key={dialogInstance}
          open={adding}
          onOpenChange={setAdding}
          initialKind={addingKind}
          onSaved={() => {
            setStatusState("active")
            setKindState("ALL")
            setPinnedOnlyState(false)
            setSearch("")
            setPage(1)
            syncUrl({
              kind: "ALL",
              status: "active",
              pinnedOnly: false,
              q: "",
            })
          }}
        />
      </div>
    </TooltipProvider>
  )
}
