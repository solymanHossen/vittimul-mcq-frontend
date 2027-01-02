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
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  Database,
  FilterX,
  Layers,
  MoreHorizontal,
  Pencil,
  Pin,
  PinOff,
  PlayCircle,
  Plus,
  RotateCcw,
  StickyNote,
  Target,
  Trash2,
} from "lucide-react"
import { toast } from "sonner"
import api from "@/lib/api"
import { queryKeys } from "@/lib/query-client"
import { formatCentiMarks } from "@/lib/engine/scoring"
import type { Exam } from "@/types/domain"
import type {
  PreparationItem,
  PreparationListResponse,
  PreparationUpdateInput,
} from "@/types/preparation"
import { useDebouncedValue } from "@/hooks/use-debounced-value"
import { useResettablePage } from "@/hooks/use-resettable-page"
import { cn } from "@/lib/utils"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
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
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Progress } from "@/components/ui/progress"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  FilterSearchInput,
  FilterSegmentGroup,
  FilterToolbar,
  type ActiveFilterChip,
} from "@/components/ui/filter-toolbar"
import { PaginationBar } from "@/components/ui/pagination-bar"
import { EmptyState } from "@/components/ui/empty-state"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { AddPreparationDialog } from "@/components/platform/preparation-dialog"

export const PREPARATION_KINDS = {
  STUDY: { label: "পড়ব", action: "পড়ুন", icon: BookOpen },
  EXAM: { label: "পরীক্ষা দেব", action: "পরীক্ষা দিন", icon: ClipboardList },
  PRACTICE: { label: "অনুশীলন", action: "শুরু করুন", icon: Target },
  PAPER: { label: "প্রশ্নব্যাংক", action: "খুলুন", icon: Database },
  MISTAKES: { label: "ভুল প্রশ্ন", action: "সংশোধন করুন", icon: AlertCircle },
  REVIEW: { label: "প্রশ্নের সেট", action: "রিভিউ করুন", icon: Layers },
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
    : "কাজটি করা যায়নি। আবার চেষ্টা করুন।"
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
): { text: string; tone: "overdue" | "today" | "upcoming" } | null {
  if (!iso) return null
  const todayIso = getLocalDateIso(0)
  const tomorrowIso = getLocalDateIso(1)
  if (iso === todayIso) return { text: "আজ", tone: "today" }
  if (iso === tomorrowIso) return { text: "আগামীকাল", tone: "upcoming" }
  if (!completed && iso < todayIso) {
    return { text: `মেয়াদোত্তীর্ণ (${iso})`, tone: "overdue" }
  }
  return { text: iso, tone: "upcoming" }
}

export function PreparationClient() {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const queryClient = useQueryClient()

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
  const [search, setSearch] = useState(() =>
    (searchParams?.get("q") ?? "").trim()
  )
  const debouncedSearch = useDebouncedValue(search.trim(), 260)
  const [adding, setAdding] = useState(false)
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
      toast.success("তালিকা থেকে সরানো হয়েছে।")
    },
    onError: (error) => toast.error(errorMessage(error)),
  })

  const clearCompleted = useMutation({
    mutationFn: () =>
      api.delete<{ deletedCount: number }>("/preparation?scope=completed"),
    onSuccess: async (res) => {
      await refresh()
      const n = res.data?.deletedCount ?? 0
      toast.success(
        n > 0
          ? `${n}টি সম্পন্ন কাজ তালিকা থেকে সরানো হয়েছে।`
          : "কোনো সম্পন্ন কাজ নেই।"
      )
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
      toast.error("প্রশ্নসংখ্যা ১ থেকে ১০০-এর মধ্যে হতে হবে।")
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
      toast.success("প্রস্তুতির তথ্য আপডেট হয়েছে।")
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
  const completionPct =
    counts && counts.all > 0
      ? Math.round((counts.completed / counts.all) * 100)
      : 0

  const segments = [
    { value: "ALL", label: "সব", count: counts?.all },
    { value: "STUDY", label: "পড়ব", count: counts?.study },
    { value: "EXAM", label: "পরীক্ষা", count: counts?.exam },
    { value: "PRACTICE", label: "অনুশীলন", count: counts?.practice },
    { value: "PAPER", label: "প্রশ্নব্যাংক", count: counts?.paper },
    { value: "MISTAKES", label: "ভুল প্রশ্ন", count: counts?.mistakes },
    { value: "REVIEW", label: "প্রশ্নের সেট", count: counts?.review },
  ]

  const chips: ActiveFilterChip[] = []
  if (kind !== "ALL") {
    const label = segments.find((s) => s.value === kind)?.label ?? kind
    chips.push({
      key: "kind",
      label: `ধরন: ${label}`,
      onClear: () => setKind("ALL"),
    })
  }
  if (pinnedOnly) {
    chips.push({
      key: "pinned",
      label: "আজকের ফোকাস",
      onClear: () => setPinnedOnly(false),
    })
  }
  if (status !== "active") {
    chips.push({
      key: "status",
      label: status === "completed" ? "অবস্থা: সম্পন্ন" : "অবস্থা: সব",
      onClear: () => setStatus("active"),
    })
  }
  if (debouncedSearch) {
    chips.push({
      key: "search",
      label: `খুঁজুন: "${debouncedSearch}"`,
      onClear: () => {
        setSearch("")
        syncUrl({ q: "" })
      },
    })
  }

  const resetFilters = () => {
    setKindState("ALL")
    setStatusState("active")
    setPinnedOnlyState(false)
    setSearch("")
    syncUrl({ kind: "ALL", status: "active", pinnedOnly: false, q: "" })
  }

  const hasFiltersActive =
    kind !== "ALL" ||
    status !== "active" ||
    pinnedOnly ||
    Boolean(debouncedSearch)

  return (
    <div
      lang="bn"
      className="mx-auto flex w-full max-w-6xl min-w-0 flex-col gap-5"
    >
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl leading-tight font-extrabold tracking-tight sm:text-3xl">
            আমার প্রস্তুতি
          </h1>
          <p className="mt-1.5 text-sm font-semibold text-muted-foreground">
            পড়া, পরীক্ষা, অনুশীলন ও প্রশ্নব্যাংক—আপনার ব্যক্তিগত স্টাডি প্ল্যানার।
          </p>
        </div>
        <Button
          onClick={() => setAdding(true)}
          className="min-h-11 rounded-xl px-5 text-base font-bold"
        >
          <Plus data-icon="inline-start" aria-hidden="true" />
          যোগ করুন
        </Button>
      </header>

      {counts && counts.all > 0 && (
        <section
          aria-label="প্রস্তুতির অগ্রগতি"
          className="flex flex-col gap-2.5 rounded-xl border border-border bg-surface-elevated px-4 py-3.5 shadow-2xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p
              className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm font-bold text-muted-foreground tabular-nums"
              aria-live="polite"
            >
              <span>
                <span className="text-foreground">{remainingCount}</span> বাকি
              </span>
              <span className="inline-flex items-center gap-1">
                <CheckCircle2
                  className="size-4 text-success"
                  aria-hidden="true"
                />
                <span className="text-success">{counts.completed}</span> সম্পন্ন
              </span>
              <span className="text-xs font-extrabold text-accent-text">
                {completionPct}%
              </span>
            </p>
            <div className="flex flex-wrap items-center gap-2">
              {(counts.pinned ?? 0) > 0 && (
                <Button
                  type="button"
                  variant={pinnedOnly ? "default" : "outline"}
                  size="sm"
                  aria-pressed={pinnedOnly}
                  onClick={() => setPinnedOnly(!pinnedOnly)}
                  className="h-8 rounded-lg px-2.5 text-xs font-bold tabular-nums"
                >
                  <Pin data-icon="inline-start" aria-hidden="true" />
                  আজকের ফোকাস ({counts.pinned})
                </Button>
              )}
              {counts.completed > 0 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={clearCompleted.isPending}
                  onClick={() => clearCompleted.mutate()}
                  className="h-8 rounded-lg px-2.5 text-xs font-bold text-muted-foreground hover:text-destructive-text"
                >
                  {clearCompleted.isPending ? (
                    <Spinner data-icon="inline-start" />
                  ) : (
                    <Trash2 data-icon="inline-start" aria-hidden="true" />
                  )}
                  সম্পন্নগুলো সরান
                </Button>
              )}
            </div>
          </div>
          <Progress
            value={completionPct}
            label="প্রস্তুতি সম্পন্ন হওয়ার হার"
            className="h-1.5"
            indicatorClassName={
              completionPct >= 100 ? "bg-success" : "bg-primary"
            }
          />
        </section>
      )}

      <FilterToolbar
        aria-label="আমার প্রস্তুতি ফিল্টার"
        chips={chips}
        onResetAll={resetFilters}
      >
        <FilterSegmentGroup
          value={kind}
          onValueChange={setKind}
          options={segments}
          ariaLabel="প্রস্তুতির ধরন"
        />

        <div className="flex flex-1 flex-col gap-2.5 sm:flex-row sm:items-center xl:max-w-xl xl:justify-end">
          <FilterSearchInput
            value={search}
            onChange={(value) => setSearch(value)}
            placeholder="বিষয়, পরীক্ষা, নোট বা সেট খুঁজুন…"
            ariaLabel="প্রস্তুতির তালিকায় খুঁজুন"
            className="h-11 rounded-xl"
          />

          <Select value={status} onValueChange={setStatus}>
            <SelectTrigger
              aria-label="প্রস্তুতির অবস্থা"
              className="h-11 w-full rounded-xl font-bold sm:w-36"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="active">বাকি</SelectItem>
              <SelectItem value="completed">সম্পন্ন</SelectItem>
              <SelectItem value="all">সব দেখুন</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </FilterToolbar>

      {list.isPending && !list.data ? (
        <div
          role="status"
          aria-label="প্রস্তুতির তালিকা লোড হচ্ছে"
          className="flex flex-col gap-3"
        >
          {[1, 2, 3].map((id) => (
            <Skeleton key={id} className="h-24 rounded-2xl" />
          ))}
        </div>
      ) : list.isError ? (
        <Alert variant="destructive">
          <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
            <span>{errorMessage(list.error)}</span>
            <Button variant="outline" onClick={() => void list.refetch()}>
              আবার চেষ্টা করুন
            </Button>
          </AlertDescription>
        </Alert>
      ) : !list.data?.items.length ? (
        <EmptyState
          icon={<ClipboardList aria-hidden="true" />}
          title={
            counts?.all
              ? "এখানে কোনো কাজ নেই"
              : "নিজের প্রস্তুতি গুছিয়ে নিন"
          }
          description={
            counts?.all
              ? "অন্য ধরন, অবস্থা বা অনুসন্ধান পরিবর্তন করে দেখুন।"
              : "যে বিষয় পড়বেন, পরীক্ষা দেবেন, প্রশ্নব্যাংক বা ভুল প্রশ্ন প্র্যাকটিস করবেন—যোগ করুন।"
          }
          action={
            counts?.all && hasFiltersActive ? (
              <Button
                type="button"
                variant="outline"
                onClick={resetFilters}
                className="min-h-11 rounded-xl font-bold"
              >
                <FilterX data-icon="inline-start" aria-hidden="true" />
                ফিল্টার রিসেট করুন
              </Button>
            ) : (
              <Button
                onClick={() => setAdding(true)}
                className="min-h-11 rounded-xl font-bold"
              >
                <Plus data-icon="inline-start" aria-hidden="true" />
                যোগ করুন
              </Button>
            )
          }
        />
      ) : (
        <section
          aria-label="আমার প্রস্তুতির তালিকা"
          className={cn(
            "overflow-hidden rounded-2xl border border-border bg-surface-elevated transition-opacity",
            list.isFetching && "opacity-60"
          )}
        >
          <ul className="divide-y divide-border/60">
            {list.data.items.map((item) => {
              const details = PREPARATION_KINDS[item.kind]
              const Icon = details.icon
              const unavailable = item.available === false
              const live = item.live
              const dateMeta = getTargetDateLabel(
                item.targetDateIso ?? null,
                item.completed
              )
              const busy =
                (update.isPending && update.variables?.id === item.id) ||
                (remove.isPending && remove.variables === item.id)

              const isUpcomingExam =
                item.kind === "EXAM" &&
                typeof live?.startsAtMs === "number" &&
                live.startsAtMs > nowMs

              const primaryCtaLabel =
                item.kind === "EXAM" && live?.inProgressAttemptId
                  ? "চালিয়ে যান"
                  : item.kind === "EXAM" && (live?.attemptCount ?? 0) > 0
                    ? "আবার দিন"
                    : item.kind === "REVIEW" && (live?.dueCards ?? 0) > 0
                      ? `রিভিউ (${live!.dueCards})`
                      : details.action

              return (
                <li
                  key={item.id}
                  className={cn(
                    "flex flex-wrap items-start gap-x-3 gap-y-3 p-4 sm:items-center sm:gap-x-4 sm:p-5",
                    item.pinned && !item.completed && "bg-accent/25"
                  )}
                >
                  <Checkbox
                    checked={item.completed}
                    disabled={busy || unavailable}
                    onCheckedChange={(checked) =>
                      update.mutate({
                        id: item.id,
                        patch: { completed: checked === true },
                      })
                    }
                    aria-label={`${item.completed ? "আবার বাকি রাখুন" : "সম্পন্ন চিহ্নিত করুন"}: ${item.title}`}
                    className="mt-1 size-5 rounded-md sm:mt-0"
                  />

                  <div className="min-w-0 flex-1">
                    {/* Meta badges row */}
                    <div className="mb-1 flex flex-wrap items-center gap-1.5">
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-primary">
                        <Icon className="size-3.5" aria-hidden="true" />
                        {details.label}
                      </span>

                      {item.pinned && !item.completed && (
                        <Badge
                          variant="accent"
                          className="gap-1 rounded-sm px-1.5 py-0 text-xs font-bold"
                        >
                          <Pin className="size-3" aria-hidden="true" />
                          আজকের ফোকাস
                        </Badge>
                      )}

                      {dateMeta && (
                        <Badge
                          variant={
                            dateMeta.tone === "overdue"
                              ? "warning"
                              : dateMeta.tone === "today"
                                ? "accent"
                                : "outline"
                          }
                          className="gap-1 rounded-sm px-1.5 py-0 text-xs font-bold tabular-nums"
                        >
                          <Calendar className="size-3" aria-hidden="true" />
                          {dateMeta.text}
                        </Badge>
                      )}

                      {item.completed && !unavailable && (
                        <Badge
                          variant="success"
                          className="rounded-sm px-1.5 py-0 text-xs font-bold"
                        >
                          সম্পন্ন
                        </Badge>
                      )}

                      {unavailable && (
                        <Badge
                          variant="warning"
                          className="gap-1 rounded-sm px-1.5 py-0 text-xs font-bold"
                        >
                          <AlertTriangle
                            className="size-3"
                            aria-hidden="true"
                          />
                          উপলব্ধ নয়
                        </Badge>
                      )}
                    </div>

                    <h2
                      className={cn(
                        "font-display text-lg leading-relaxed font-extrabold text-pretty wrap-anywhere sm:text-xl",
                        (item.completed || unavailable) &&
                          "text-muted-foreground",
                        item.completed && !unavailable && "line-through"
                      )}
                    >
                      {item.title}
                    </h2>

                    {/* Subtitle + Live Progress Chips */}
                    <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-xs font-semibold text-muted-foreground tabular-nums sm:text-sm">
                      {item.subtitle && <span>{item.subtitle}</span>}

                      {/* Live EXAM progress */}
                      {item.kind === "EXAM" && live?.inProgressAttemptId && (
                        <Badge
                          variant="accent"
                          className="rounded-sm px-1.5 py-0 text-xs font-bold"
                        >
                          চলমান পরীক্ষা
                        </Badge>
                      )}
                      {item.kind === "EXAM" && (live?.attemptCount ?? 0) > 0 && (
                        <span className="inline-flex items-center gap-1 font-bold text-foreground">
                          <ClipboardCheck
                            className="size-3.5 text-accent-text"
                            aria-hidden="true"
                          />
                          Taken {live!.attemptCount}×
                          {live?.bestScoreCenti !== null &&
                          live?.bestScoreCenti !== undefined
                            ? ` · Best ${formatCentiMarks(live.bestScoreCenti)}`
                            : live?.hasSealedResult
                              ? " · ফলাফল অপেক্ষমাণ"
                              : ""}
                        </span>
                      )}
                      {isUpcomingExam && live?.startsAtMs && (
                        <span className="font-bold text-warning">
                          শুরু: {new Date(live.startsAtMs).toLocaleDateString()}
                        </span>
                      )}

                      {/* Live STUDY / PRACTICE progress */}
                      {(item.kind === "STUDY" || item.kind === "PRACTICE") &&
                        typeof live?.masteryPercent === "number" && (
                          <span
                            className={cn(
                              "font-bold",
                              live.masteryPercent >= 70
                                ? "text-success"
                                : "text-accent-text"
                            )}
                          >
                            {live.masteryPercent}% দক্ষতা
                          </span>
                        )}
                      {item.kind === "STUDY" &&
                        typeof live?.videosTotal === "number" &&
                        live.videosTotal > 0 && (
                          <span
                            className={cn(
                              "inline-flex items-center gap-1 font-bold",
                              (live.videosWatched ?? 0) >= live.videosTotal
                                ? "text-success"
                                : "text-foreground"
                            )}
                          >
                            <PlayCircle
                              className="size-3.5"
                              aria-hidden="true"
                            />
                            {live.videosWatched ?? 0}/{live.videosTotal} Watched
                          </span>
                        )}

                      {/* Live REVIEW progress */}
                      {item.kind === "REVIEW" &&
                        typeof live?.totalCards === "number" && (
                          <span className="font-bold text-foreground">
                            {(live.dueCards ?? 0) > 0 ||
                            (live.newCards ?? 0) > 0
                              ? `${live.dueCards ?? 0} বাকি · ${live.newCards ?? 0} নতুন`
                              : live.totalCards > 0
                                ? "সব কার্ড রিভিউ সম্পন্ন"
                                : "কার্ড নেই"}
                          </span>
                        )}

                      {/* Live PAPER read state */}
                      {item.kind === "PAPER" && live?.isRead && (
                        <span className="inline-flex items-center gap-1 font-bold text-success">
                          <CheckCircle2
                            className="size-3.5"
                            aria-hidden="true"
                          />
                          পড়া হয়েছে
                        </span>
                      )}

                      {/* Live MISTAKES count */}
                      {item.kind === "MISTAKES" &&
                        typeof live?.mistakeCount === "number" && (
                          <span
                            className={cn(
                              "font-bold",
                              live.mistakeCount > 0
                                ? "text-destructive-text"
                                : "text-success"
                            )}
                          >
                            {live.mistakeCount > 0
                              ? `${live.mistakeCount}টি ভুল প্রশ্ন বাকি`
                              : "কোনো ভুল বাকি নেই"}
                          </span>
                        )}
                    </div>

                    {/* Personal Note */}
                    {item.note && (
                      <p className="mt-1.5 inline-flex items-start gap-1.5 rounded-md bg-muted/45 px-2.5 py-1 text-xs font-medium text-foreground">
                        <StickyNote
                          className="mt-0.5 size-3.5 shrink-0 text-muted-foreground"
                          aria-hidden="true"
                        />
                        <span className="wrap-anywhere">{item.note}</span>
                      </p>
                    )}

                    {/* Smart Ready-to-Complete nudge */}
                    {live?.readyToComplete &&
                      !item.completed &&
                      !unavailable && (
                        <div className="mt-2">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              update.mutate({
                                id: item.id,
                                patch: { completed: true },
                              })
                            }
                            className="inline-flex items-center gap-1 rounded-md border border-success/35 bg-success-subtle px-2 py-0.5 text-xs font-bold text-success transition-opacity hover:opacity-85"
                          >
                            <Check className="size-3" aria-hidden="true" />
                            কাজটি হয়েছে — সম্পন্ন মার্ক করুন
                          </button>
                        </div>
                      )}
                  </div>

                  {/* Row Actions */}
                  <div className="flex w-full items-center justify-end gap-2 pl-8 sm:w-auto sm:pl-0">
                    {!unavailable && !item.completed && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        disabled={busy}
                        aria-label={
                          item.pinned
                            ? `ফোকাস থেকে সরান: ${item.title}`
                            : `আজকের ফোকাসে পিন করুন: ${item.title}`
                        }
                        title={
                          item.pinned
                            ? "আজকের ফোকাস থেকে সরান"
                            : "আজকের ফোকাসে পিন করুন"
                        }
                        onClick={() =>
                          update.mutate({
                            id: item.id,
                            patch: { pinned: !item.pinned },
                          })
                        }
                        className={cn(
                          "size-10 rounded-lg text-muted-foreground",
                          item.pinned && "bg-accent text-accent-text"
                        )}
                      >
                        {item.pinned ? (
                          <PinOff className="size-4" aria-hidden="true" />
                        ) : (
                          <Pin className="size-4" aria-hidden="true" />
                        )}
                      </Button>
                    )}

                    {unavailable ? (
                      <Button
                        type="button"
                        variant="outline"
                        disabled={busy}
                        onClick={() => remove.mutate(item.id)}
                        className="min-h-11 flex-1 rounded-lg font-bold text-destructive-text hover:text-destructive-text sm:flex-none"
                      >
                        {remove.isPending && remove.variables === item.id ? (
                          <Spinner data-icon="inline-start" />
                        ) : (
                          <Trash2
                            data-icon="inline-start"
                            aria-hidden="true"
                          />
                        )}
                        তালিকা থেকে সরান
                      </Button>
                    ) : item.kind === "PRACTICE" ||
                      item.kind === "MISTAKES" ? (
                      <Button
                        disabled={launchingId !== null || busy}
                        onClick={() => void launchDrill(item)}
                        variant="outline"
                        className="min-h-11 flex-1 rounded-lg font-bold sm:flex-none"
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
                        variant="outline"
                        className="min-h-11 flex-1 rounded-lg font-bold sm:flex-none"
                      >
                        <Link href={item.href}>
                          {primaryCtaLabel}
                          <ArrowRight
                            data-icon="inline-end"
                            aria-hidden="true"
                          />
                        </Link>
                      </Button>
                    )}

                    {!unavailable && (
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            variant="ghost"
                            size="icon"
                            disabled={busy}
                            aria-label={`আরও অপশন: ${item.title}`}
                            className="size-10 rounded-lg"
                          >
                            <MoreHorizontal aria-hidden="true" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem
                            onSelect={() => openEditDialog(item)}
                          >
                            <Pencil aria-hidden="true" />
                            সম্পাদনা করুন
                          </DropdownMenuItem>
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
                              ? "ফোকাস থেকে সরান"
                              : "আজকের ফোকাসে পিন করুন"}
                          </DropdownMenuItem>
                          {item.kind === "PAPER" && live?.paperExamId && (
                            <DropdownMenuItem asChild>
                              <Link href={`/exams/${live.paperExamId}`}>
                                <Target aria-hidden="true" />
                                প্র্যাকটিস এক্সাম দিন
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
                            {item.completed
                              ? "আবার বাকি রাখুন"
                              : "সম্পন্ন করুন"}
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            onSelect={() => remove.mutate(item.id)}
                            className="text-destructive-text"
                          >
                            <Trash2 aria-hidden="true" />
                            তালিকা থেকে সরান
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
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
        <DialogContent className="rounded-2xl sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-display text-xl font-extrabold">
              প্রস্তুতি সম্পাদনা করুন
            </DialogTitle>
            <DialogDescription className="text-sm font-medium">
              {editingItem?.title}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => void saveEditDialog(e)} className="flex flex-col gap-4">
            <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-border bg-muted/35 px-3.5 py-2.5 text-sm font-bold">
              <span className="inline-flex items-center gap-2">
                <Pin className="size-4 text-primary" aria-hidden="true" />
                আজকের ফোকাসে পিন করুন
              </span>
              <Checkbox
                checked={editPinned}
                onCheckedChange={(v) => setEditPinned(Boolean(v))}
              />
            </label>

            <div className="flex flex-col gap-2">
              <Label htmlFor="prep-edit-date" className="font-bold">
                লক্ষ্য তারিখ (ঐচ্ছিক)
              </Label>
              <div className="flex flex-wrap items-center gap-1.5">
                <Button
                  type="button"
                  size="xs"
                  variant={
                    editTargetDate === getLocalDateIso(0)
                      ? "default"
                      : "outline"
                  }
                  onClick={() => setEditTargetDate(getLocalDateIso(0))}
                >
                  আজ
                </Button>
                <Button
                  type="button"
                  size="xs"
                  variant={
                    editTargetDate === getLocalDateIso(1)
                      ? "default"
                      : "outline"
                  }
                  onClick={() => setEditTargetDate(getLocalDateIso(1))}
                >
                  আগামীকাল
                </Button>
                {editTargetDate && (
                  <Button
                    type="button"
                    size="xs"
                    variant="ghost"
                    onClick={() => setEditTargetDate("")}
                  >
                    মুছুন
                  </Button>
                )}
              </div>
              <Input
                id="prep-edit-date"
                type="date"
                value={editTargetDate}
                onChange={(e) => setEditTargetDate(e.target.value)}
                className="h-11 rounded-xl font-semibold"
              />
            </div>

            {(editingItem?.kind === "PRACTICE" ||
              editingItem?.kind === "MISTAKES") && (
              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-2">
                  <Label htmlFor="prep-edit-count" className="font-bold">
                    প্রশ্নসংখ্যা
                  </Label>
                  <Input
                    id="prep-edit-count"
                    type="number"
                    min={1}
                    max={100}
                    value={editCount}
                    onChange={(e) => setEditCount(e.target.value)}
                    className="h-11 rounded-xl font-extrabold"
                  />
                </div>
                {editingItem.kind === "PRACTICE" && (
                  <div className="flex flex-col gap-2">
                    <Label htmlFor="prep-edit-diff" className="font-bold">
                      কঠিনতা
                    </Label>
                    <Select
                      value={editDifficulty}
                      onValueChange={setEditDifficulty}
                    >
                      <SelectTrigger
                        id="prep-edit-diff"
                        className="h-11 w-full rounded-xl font-semibold"
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="ALL">মিশ্র</SelectItem>
                        <SelectItem value="1">সহজ</SelectItem>
                        <SelectItem value="3">মাঝারি</SelectItem>
                        <SelectItem value="5">কঠিন</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                )}
              </div>
            )}

            <div className="flex flex-col gap-2">
              <Label htmlFor="prep-edit-note" className="font-bold">
                নিজের নোট (ঐচ্ছিক)
              </Label>
              <Input
                id="prep-edit-note"
                maxLength={280}
                value={editNote}
                onChange={(e) => setEditNote(e.target.value)}
                placeholder="যেমন: অনুচ্ছেদ ১–৪৭ রিভিশন দিতে হবে"
                className="h-11 rounded-xl"
              />
            </div>

            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={update.isPending}
                onClick={() => setEditingItem(null)}
                className="rounded-xl font-bold"
              >
                বাতিল
              </Button>
              <Button
                type="submit"
                disabled={update.isPending}
                className="rounded-xl font-bold"
              >
                {update.isPending && <Spinner data-icon="inline-start" />}
                সংরক্ষণ করুন
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AddPreparationDialog
        open={adding}
        onOpenChange={setAdding}
        onSaved={() => {
          setStatusState("active")
          setKindState("ALL")
          setPinnedOnlyState(false)
          setSearch("")
          setPage(1)
          syncUrl({ kind: "ALL", status: "active", pinnedOnly: false, q: "" })
        }}
      />
    </div>
  )
}
