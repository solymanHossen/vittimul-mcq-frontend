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
  ClipboardList,
  Database,
  FilterX,
  Layers,
  MoreHorizontal,
  Pencil,
  Pin,
  PinOff,
  Plus,
  RotateCcw,
  Target,
  Trash2,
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
import { useResettablePage } from "@/hooks/use-resettable-page"
import { cn } from "@/lib/utils"
import { Alert, AlertDescription } from "@/components/ui/alert"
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
import {
  FilterField,
  FilterPopover,
  FilterSearchInput,
  FilterToolbar,
  type ActiveFilterChip,
} from "@/components/ui/filter-toolbar"
import { Input } from "@/components/ui/input"
import { PaginationBar } from "@/components/ui/pagination-bar"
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
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { AddPreparationDialog } from "@/components/platform/preparation-dialog"

export const PREPARATION_KINDS = {
  STUDY: { label: "পড়ব", action: "পড়ুন", icon: BookOpen },
  EXAM: { label: "পরীক্ষা", action: "পরীক্ষা দিন", icon: ClipboardList },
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

function getLiveSummary(
  item: PreparationItem,
  nowMs: number
): { text: string; tone: "default" | "accent" | "success" | "warning" | "destructive" } | null {
  const live = item.live
  if (!live) return null

  if (item.kind === "EXAM") {
    if (live.inProgressAttemptId) {
      return { text: "চলমান পরীক্ষা", tone: "accent" }
    }
    if ((live.attemptCount ?? 0) > 0) {
      const scorePart =
        live.bestScoreCenti !== null && live.bestScoreCenti !== undefined
          ? ` · Best ${formatCentiMarks(live.bestScoreCenti)}`
          : live.hasSealedResult
            ? " · ফলাফল অপেক্ষমাণ"
            : ""
      return { text: `Taken ${live.attemptCount}×${scorePart}`, tone: "default" }
    }
    if (typeof live.startsAtMs === "number" && live.startsAtMs > nowMs) {
      return {
        text: `শুরু: ${new Date(live.startsAtMs).toLocaleDateString()}`,
        tone: "warning",
      }
    }
    return null
  }

  if (item.kind === "STUDY") {
    const parts: string[] = []
    if (typeof live.masteryPercent === "number") {
      parts.push(`${live.masteryPercent}% দক্ষতা`)
    }
    if (typeof live.videosTotal === "number" && live.videosTotal > 0) {
      parts.push(`${live.videosWatched ?? 0}/${live.videosTotal} ভিডিও`)
    }
    if (!parts.length) return null
    const allDone =
      (live.masteryPercent ?? 0) >= 70 ||
      (typeof live.videosTotal === "number" &&
        live.videosTotal > 0 &&
        (live.videosWatched ?? 0) >= live.videosTotal)
    return { text: parts.join(" · "), tone: allDone ? "success" : "accent" }
  }

  if (item.kind === "PRACTICE") {
    if (typeof live.masteryPercent !== "number") return null
    return {
      text: `${live.masteryPercent}% দক্ষতা`,
      tone: live.masteryPercent >= 70 ? "success" : "accent",
    }
  }

  if (item.kind === "REVIEW" && typeof live.totalCards === "number") {
    if ((live.dueCards ?? 0) > 0 || (live.newCards ?? 0) > 0) {
      return {
        text: `${live.dueCards ?? 0} বাকি · ${live.newCards ?? 0} নতুন`,
        tone: "default",
      }
    }
    return {
      text: live.totalCards > 0 ? "সব কার্ড রিভিউ সম্পন্ন" : "কার্ড নেই",
      tone: live.totalCards > 0 ? "success" : "default",
    }
  }

  if (item.kind === "PAPER" && live.isRead) {
    return { text: "পড়া হয়েছে", tone: "success" }
  }

  if (item.kind === "MISTAKES" && typeof live.mistakeCount === "number") {
    return {
      text:
        live.mistakeCount > 0
          ? `${live.mistakeCount}টি ভুল প্রশ্ন বাকি`
          : "কোনো ভুল বাকি নেই",
      tone: live.mistakeCount > 0 ? "destructive" : "success",
    }
  }

  return null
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
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [search, setSearch] = useState(() =>
    (searchParams?.get("q") ?? "").trim()
  )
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
    { value: "ALL", label: "সব ধরন", count: counts?.all, icon: ClipboardList },
    { value: "STUDY", label: "পড়ব", count: counts?.study, icon: BookOpen },
    {
      value: "EXAM",
      label: "পরীক্ষা",
      count: counts?.exam,
      icon: ClipboardList,
    },
    {
      value: "PRACTICE",
      label: "অনুশীলন",
      count: counts?.practice,
      icon: Target,
    },
    {
      value: "PAPER",
      label: "প্রশ্নব্যাংক",
      count: counts?.paper,
      icon: Database,
    },
    {
      value: "MISTAKES",
      label: "ভুল প্রশ্ন",
      count: counts?.mistakes,
      icon: AlertCircle,
    },
    {
      value: "REVIEW",
      label: "প্রশ্নের সেট",
      count: counts?.review,
      icon: Layers,
    },
  ]

  const activeKindMeta =
    kind !== "ALL" ? PREPARATION_KINDS[kind as PreparationKind] : null
  const activeFacetCount = (kind !== "ALL" ? 1 : 0) + (pinnedOnly ? 1 : 0)

  const chips: ActiveFilterChip[] = []
  if (kind !== "ALL" && activeKindMeta) {
    chips.push({
      key: "kind",
      label: `ধরন: ${activeKindMeta.label}`,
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
  if (debouncedSearch) {
    chips.push({
      key: "search",
      label: `খুঁজুন: “${debouncedSearch}”`,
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
    setFiltersOpen(false)
    syncUrl({ kind: "ALL", status: "active", pinnedOnly: false, q: "" })
  }

  const hasFiltersActive =
    kind !== "ALL" ||
    status !== "active" ||
    pinnedOnly ||
    Boolean(debouncedSearch)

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

  const renderRow = (
    item: PreparationItem,
    HeadingTag: "h2" | "h3" = "h2"
  ) => {
    const details = PREPARATION_KINDS[item.kind]
    const Icon = details.icon
    const unavailable = item.available === false
    const live = item.live
    const liveSummary = getLiveSummary(item, nowMs)
    const dateMeta = getTargetDateLabel(
      item.targetDateIso ?? null,
      item.completed
    )
    const busy =
      (update.isPending && update.variables?.id === item.id) ||
      (remove.isPending && remove.variables === item.id)

    const hasResume = item.kind === "EXAM" && Boolean(live?.inProgressAttemptId)
    const primaryCtaLabel = hasResume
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
          "flex flex-col gap-3 px-4 py-4 transition-colors duration-150 hover:bg-muted/30 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-5",
          item.pinned && !item.completed && "bg-accent/15 hover:bg-accent/25"
        )}
      >
        <div className="flex min-w-0 flex-1 items-start gap-3.5">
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
            className="mt-1 size-5 shrink-0 rounded-md"
          />

          <div className="flex min-w-0 flex-1 flex-col gap-1">
            {/* Title */}
            <div className="flex items-start gap-2">
              <HeadingTag
                className={cn(
                  "font-display text-base leading-snug font-extrabold tracking-tight text-pretty wrap-anywhere text-foreground sm:text-lg",
                  (item.completed || unavailable) && "text-muted-foreground",
                  item.completed && !unavailable && "line-through"
                )}
              >
                {item.title}
              </HeadingTag>
              {item.pinned && !item.completed && (
                <Pin
                  className="mt-1 size-3.5 shrink-0 text-primary"
                  aria-label="আজকের ফোকাস"
                />
              )}
            </div>

            {/* Quiet inline meta line */}
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-semibold text-muted-foreground tabular-nums sm:text-sm">
              <span className="inline-flex items-center gap-1 text-foreground/80">
                <Icon className="size-3.5 text-primary" aria-hidden="true" />
                {details.label}
              </span>

              {item.subtitle && (
                <>
                  <span aria-hidden="true" className="opacity-45">
                    ·
                  </span>
                  <span>{item.subtitle}</span>
                </>
              )}

              {liveSummary && (
                <>
                  <span aria-hidden="true" className="opacity-45">
                    ·
                  </span>
                  <span
                    className={cn(
                      "font-bold",
                      liveSummary.tone === "success" && "text-success",
                      liveSummary.tone === "accent" && "text-accent-text",
                      liveSummary.tone === "warning" && "text-warning",
                      liveSummary.tone === "destructive" &&
                        "text-destructive-text",
                      liveSummary.tone === "default" && "text-foreground"
                    )}
                  >
                    {liveSummary.text}
                  </span>
                </>
              )}

              {dateMeta && (
                <>
                  <span aria-hidden="true" className="opacity-45">
                    ·
                  </span>
                  <span
                    className={cn(
                      "inline-flex items-center gap-1 font-bold",
                      dateMeta.tone === "overdue" && "text-warning",
                      dateMeta.tone === "today" && "text-accent-text"
                    )}
                  >
                    <Calendar className="size-3" aria-hidden="true" />
                    {dateMeta.text}
                  </span>
                </>
              )}

              {unavailable && (
                <Badge variant="warning" className="rounded-md px-1.5 py-0">
                  উপলব্ধ নয়
                </Badge>
              )}
            </div>

            {/* Personal Note (quiet single line, no heavy box) */}
            {item.note && (
              <p className="mt-0.5 text-sm font-medium wrap-anywhere text-muted-foreground">
                {item.note}
              </p>
            )}

            {/* Ready-to-complete 1-click prompt */}
            {live?.readyToComplete && !item.completed && !unavailable && (
              <div className="pt-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  disabled={busy}
                  onClick={() =>
                    update.mutate({
                      id: item.id,
                      patch: { completed: true },
                    })
                  }
                  className="h-7 bg-success-subtle px-2.5 text-xs font-bold text-success hover:bg-success-subtle/80 hover:text-success"
                >
                  <Check data-icon="inline-start" aria-hidden="true" />
                  কাজটি হয়েছে — সম্পন্ন মার্ক করুন
                </Button>
              </div>
            )}
          </div>
        </div>

        {/* Minimal Row Action: 1 primary CTA + 1 overflow menu */}
        <div className="flex shrink-0 items-center justify-end gap-1.5 pl-8 sm:pl-0">
          {unavailable ? (
            <Button
              type="button"
              variant="destructive"
              size="sm"
              disabled={busy}
              onClick={() => remove.mutate(item.id)}
              className="flex-1 rounded-lg sm:flex-none"
            >
              {remove.isPending && remove.variables === item.id ? (
                <Spinner data-icon="inline-start" />
              ) : (
                <Trash2 data-icon="inline-start" aria-hidden="true" />
              )}
              তালিকা থেকে সরান
            </Button>
          ) : item.kind === "PRACTICE" || item.kind === "MISTAKES" ? (
            <Button
              disabled={launchingId !== null || busy}
              onClick={() => void launchDrill(item)}
              variant="outline"
              size="sm"
              className="flex-1 rounded-lg sm:flex-none"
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
              variant={hasResume ? "default" : "outline"}
              size="sm"
              className="flex-1 rounded-lg sm:flex-none"
            >
              <Link href={item.href}>
                {primaryCtaLabel}
                <ArrowRight data-icon="inline-end" aria-hidden="true" />
              </Link>
            </Button>
          )}

          {!unavailable && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  disabled={busy}
                  aria-label={`আরও অপশন: ${item.title}`}
                  className="rounded-lg text-muted-foreground"
                >
                  <MoreHorizontal aria-hidden="true" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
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
                      ? "ফোকাস থেকে সরান"
                      : "আজকের ফোকাসে পিন করুন"}
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => openEditDialog(item)}>
                    <Pencil aria-hidden="true" />
                    সম্পাদনা করুন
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
                    {item.completed ? "আবার বাকি রাখুন" : "সম্পন্ন করুন"}
                  </DropdownMenuItem>
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                <DropdownMenuGroup>
                  <DropdownMenuItem
                    onSelect={() => remove.mutate(item.id)}
                    className="text-destructive-text"
                  >
                    <Trash2 aria-hidden="true" />
                    তালিকা থেকে সরান
                  </DropdownMenuItem>
                </DropdownMenuGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </li>
    )
  }

  return (
    <div lang="bn" className="flex w-full min-w-0 flex-col gap-5">
      {/* Minimal Header + Inline Progress */}
      <header className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-col gap-1">
            <h1 className="font-display text-2xl leading-tight font-extrabold tracking-tight text-foreground sm:text-3xl">
              আমার প্রস্তুতি
            </h1>
            {counts && counts.all > 0 ? (
              <div
                aria-live="polite"
                className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm font-semibold text-muted-foreground tabular-nums"
              >
                <span>
                  <strong className="font-extrabold text-foreground">
                    {remainingCount}
                  </strong>{" "}
                  বাকি
                </span>
                <span aria-hidden="true" className="opacity-45">
                  ·
                </span>
                <span>
                  <strong className="font-extrabold text-success">
                    {counts.completed}
                  </strong>{" "}
                  সম্পন্ন ({completionPct}%)
                </span>
                {counts.completed > 0 && (
                  <>
                    <span aria-hidden="true" className="opacity-45">
                      ·
                    </span>
                    <button
                      type="button"
                      disabled={clearCompleted.isPending}
                      onClick={() => clearCompleted.mutate()}
                      className="inline-flex items-center gap-1 font-bold text-muted-foreground transition-colors hover:text-destructive-text disabled:opacity-50"
                    >
                      সম্পন্নগুলো সরান
                    </button>
                  </>
                )}
              </div>
            ) : (
              <p className="text-sm font-semibold text-muted-foreground">
                পড়া, পরীক্ষা, অনুশীলন ও প্রশ্নব্যাংক—সব প্রস্তুতি এক জায়গায়।
              </p>
            )}
          </div>

          <Button
            onClick={() => openAddDialog()}
            className="min-h-10 rounded-xl px-4 font-extrabold"
          >
            <Plus data-icon="inline-start" aria-hidden="true" />
            যোগ করুন
          </Button>
        </div>

        {counts && counts.all > 0 && (
          <Progress
            value={completionPct}
            label="প্রস্তুতি সম্পন্ন হওয়ার হার"
            className="h-1"
            indicatorClassName={
              completionPct >= 100 ? "bg-success" : "bg-primary"
            }
          />
        )}
      </header>

      {/* Borderless, Minimal Control Bar */}
      <FilterToolbar
        aria-label="আমার প্রস্তুতি ফিল্টার"
        chips={chips}
        onResetAll={resetFilters}
        resetLabel="সব মুছুন"
      >
        <div className="flex flex-wrap items-center gap-3">
          <Tabs value={status} onValueChange={setStatus}>
            <TabsList
              variant="line"
              aria-label="প্রস্তুতির অবস্থা"
              className="border-b-0"
            >
              <TabsTrigger value="active" className="px-3 py-2 text-sm font-bold">
                <span>বাকি</span>
                {counts && (
                  <span className="text-xs opacity-70 tabular-nums">
                    {remainingCount}
                  </span>
                )}
              </TabsTrigger>
              <TabsTrigger
                value="completed"
                className="px-3 py-2 text-sm font-bold"
              >
                <span>সম্পন্ন</span>
                {counts && (
                  <span className="text-xs opacity-70 tabular-nums">
                    {counts.completed}
                  </span>
                )}
              </TabsTrigger>
              <TabsTrigger value="all" className="px-3 py-2 text-sm font-bold">
                <span>সব</span>
                {counts && (
                  <span className="text-xs opacity-70 tabular-nums">
                    {counts.all}
                  </span>
                )}
              </TabsTrigger>
            </TabsList>
          </Tabs>

          {pinnedCount > 0 && (
            <Button
              type="button"
              variant={pinnedOnly ? "outline-primary" : "ghost"}
              size="xs"
              aria-pressed={pinnedOnly}
              onClick={() => setPinnedOnly(!pinnedOnly)}
              className="h-8 rounded-lg px-2.5 text-xs font-bold tabular-nums"
            >
              <Pin data-icon="inline-start" aria-hidden="true" />
              ফোকাস ({pinnedCount})
            </Button>
          )}
        </div>

        <div className="flex flex-1 items-center gap-2 sm:justify-end xl:max-w-md">
          <FilterSearchInput
            value={search}
            onChange={(value) => setSearch(value)}
            placeholder="খুঁজুন…"
            ariaLabel="প্রস্তুতির তালিকায় খুঁজুন"
            className="h-10 rounded-lg"
          />

          <FilterPopover
            open={filtersOpen}
            onOpenChange={setFiltersOpen}
            activeCount={activeFacetCount}
            title="প্রস্তুতি ফিল্টার"
            buttonLabel="ফিল্টার"
            clearLabel="সব মুছুন"
            className="h-10 rounded-lg px-3"
            onClear={() => {
              setKindState("ALL")
              setPinnedOnlyState(false)
              syncUrl({ kind: "ALL", pinnedOnly: false })
            }}
          >
            <FilterField label="কাজের ধরন">
              <ToggleGroup
                type="single"
                value={kind}
                onValueChange={(next) => {
                  if (next) {
                    setKind(next)
                    setFiltersOpen(false)
                  }
                }}
                aria-label="প্রস্তুতির ধরন"
                className="grid w-full grid-cols-2 gap-1.5"
              >
                {kindOptions.map((option) => {
                  const Icon = option.icon
                  return (
                    <ToggleGroupItem
                      key={option.value}
                      value={option.value}
                      className="flex h-9 w-full items-center justify-between gap-2 rounded-lg border border-border bg-surface-elevated px-2.5 text-xs font-bold text-muted-foreground hover:border-primary/35 hover:text-foreground data-[state=on]:border-primary/45 data-[state=on]:bg-accent data-[state=on]:font-extrabold data-[state=on]:text-accent-text"
                    >
                      <span className="flex min-w-0 items-center gap-1.5">
                        <Icon className="size-3.5 shrink-0" aria-hidden="true" />
                        <span className="truncate">{option.label}</span>
                      </span>
                      {typeof option.count === "number" && (
                        <span className="shrink-0 text-xs font-extrabold opacity-75 tabular-nums">
                          {option.count}
                        </span>
                      )}
                    </ToggleGroupItem>
                  )
                })}
              </ToggleGroup>
            </FilterField>

            <Separator />

            <FilterField label="অগ্রাধিকার">
              <label className="flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-border bg-surface-elevated px-3 py-2 text-sm font-bold text-foreground">
                <span className="inline-flex items-center gap-2">
                  <Pin className="size-4 text-primary" aria-hidden="true" />
                  <span>শুধু আজকের ফোকাস</span>
                </span>
                <Checkbox
                  checked={pinnedOnly}
                  onCheckedChange={(checked) => setPinnedOnly(checked === true)}
                />
              </label>
            </FilterField>
          </FilterPopover>
        </div>
      </FilterToolbar>

      {/* Main Content */}
      {list.isPending && !list.data ? (
        <div
          role="status"
          aria-label="প্রস্তুতির তালিকা লোড হচ্ছে"
          className="flex flex-col divide-y divide-border/70 overflow-hidden rounded-xl border border-border bg-card"
        >
          {[1, 2, 3].map((id) => (
            <div key={id} className="p-4 sm:p-5">
              <Skeleton className="h-5 w-2/3 rounded-md" />
              <Skeleton className="mt-2 h-4 w-1/3 rounded-md" />
            </div>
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
      ) : !items.length ? (
        <Empty className="rounded-xl border border-border bg-card px-6 py-12">
          <EmptyHeader className="max-w-sm">
            <EmptyMedia
              variant="icon"
              className="mb-1 size-10 rounded-lg bg-muted text-muted-foreground"
            >
              {activeKindMeta ? (
                <activeKindMeta.icon aria-hidden="true" />
              ) : (
                <ClipboardList aria-hidden="true" />
              )}
            </EmptyMedia>
            <EmptyTitle className="font-display text-lg font-extrabold text-foreground">
              {counts?.all
                ? activeKindMeta
                  ? `“${activeKindMeta.label}” তালিকায় কোনো কাজ নেই`
                  : "এখানে কোনো কাজ নেই"
                : "আপনার প্রস্তুতি তালিকা ফাঁকা"}
            </EmptyTitle>
            <EmptyDescription className="text-sm font-medium text-muted-foreground">
              {counts?.all
                ? "নতুন কাজ যোগ করুন অথবা অন্য ফিল্টার দেখুন।"
                : "পড়া, পরীক্ষা বা অনুশীলন যোগ করে আজকের পরিকল্পনা শুরু করুন।"}
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <Button
                type="button"
                onClick={() => openAddDialog()}
                className="font-extrabold"
              >
                <Plus data-icon="inline-start" aria-hidden="true" />
                {activeKindMeta ? `${activeKindMeta.label} যোগ করুন` : "যোগ করুন"}
              </Button>
              {counts?.all && hasFiltersActive ? (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={resetFilters}
                  className="font-bold text-muted-foreground"
                >
                  <FilterX data-icon="inline-start" aria-hidden="true" />
                  ফিল্টার রিসেট করুন
                </Button>
              ) : null}
            </div>
          </EmptyContent>
        </Empty>
      ) : shouldGroupPinned ? (
        <div
          className={cn(
            "flex flex-col gap-5 transition-opacity",
            list.isFetching && "opacity-60"
          )}
        >
          <section aria-label="আজকের ফোকাস" className="flex flex-col gap-2">
            <h2 className="flex items-center gap-1.5 text-xs font-extrabold tracking-wide text-muted-foreground uppercase">
              <Pin className="size-3.5 text-primary" aria-hidden="true" />
              আজকের ফোকাস ({pinnedItems.length})
            </h2>
            <ul className="divide-y divide-border/70 overflow-hidden rounded-xl border border-border bg-card shadow-2xs">
              {pinnedItems.map((item) => renderRow(item, "h3"))}
            </ul>
          </section>

          <section aria-label="অন্যান্য প্রস্তুতি" className="flex flex-col gap-2">
            <h2 className="text-xs font-extrabold tracking-wide text-muted-foreground uppercase">
              বাকি কাজ ({regularItems.length})
            </h2>
            <ul className="divide-y divide-border/70 overflow-hidden rounded-xl border border-border bg-card shadow-2xs">
              {regularItems.map((item) => renderRow(item, "h3"))}
            </ul>
          </section>
        </div>
      ) : (
        <section
          aria-label="আমার প্রস্তুতির তালিকা"
          className={cn("transition-opacity", list.isFetching && "opacity-60")}
        >
          <ul className="divide-y divide-border/70 overflow-hidden rounded-xl border border-border bg-card shadow-2xs">
            {items.map((item) => renderRow(item, "h2"))}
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
        <DialogContent className="rounded-xl sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-display text-xl font-extrabold">
              প্রস্তুতি সম্পাদনা করুন
            </DialogTitle>
            <DialogDescription className="text-sm font-medium">
              {editingItem?.title}
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => void saveEditDialog(e)}
            className="flex flex-col gap-4"
          >
            <FieldGroup className="gap-4">
              <label className="flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-border bg-muted/35 px-3.5 py-2.5 text-sm font-bold">
                <span className="inline-flex items-center gap-2">
                  <Pin className="size-4 text-primary" aria-hidden="true" />
                  আজকের ফোকাসে পিন করুন
                </span>
                <Checkbox
                  checked={editPinned}
                  onCheckedChange={(v) => setEditPinned(Boolean(v))}
                />
              </label>

              <Field>
                <FieldLabel htmlFor="prep-edit-date" className="font-bold">
                  লক্ষ্য তারিখ (ঐচ্ছিক)
                </FieldLabel>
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
                  className="h-10 rounded-lg font-semibold"
                />
              </Field>

              {(editingItem?.kind === "PRACTICE" ||
                editingItem?.kind === "MISTAKES") && (
                <div className="grid grid-cols-2 gap-3">
                  <Field>
                    <FieldLabel htmlFor="prep-edit-count" className="font-bold">
                      প্রশ্নসংখ্যা
                    </FieldLabel>
                    <Input
                      id="prep-edit-count"
                      type="number"
                      min={1}
                      max={100}
                      value={editCount}
                      onChange={(e) => setEditCount(e.target.value)}
                      className="h-10 rounded-lg font-extrabold tabular-nums"
                    />
                  </Field>
                  {editingItem.kind === "PRACTICE" && (
                    <Field>
                      <FieldLabel
                        htmlFor="prep-edit-diff"
                        className="font-bold"
                      >
                        কঠিনতা
                      </FieldLabel>
                      <Select
                        value={editDifficulty}
                        onValueChange={setEditDifficulty}
                      >
                        <SelectTrigger
                          id="prep-edit-diff"
                          className="h-10 w-full rounded-lg font-semibold"
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectGroup>
                            <SelectItem value="ALL">মিশ্র</SelectItem>
                            <SelectItem value="1">সহজ</SelectItem>
                            <SelectItem value="3">মাঝারি</SelectItem>
                            <SelectItem value="5">কঠিন</SelectItem>
                          </SelectGroup>
                        </SelectContent>
                      </Select>
                    </Field>
                  )}
                </div>
              )}

              <Field>
                <FieldLabel htmlFor="prep-edit-note" className="font-bold">
                  নিজের নোট (ঐচ্ছিক)
                </FieldLabel>
                <Input
                  id="prep-edit-note"
                  maxLength={280}
                  value={editNote}
                  onChange={(e) => setEditNote(e.target.value)}
                  placeholder="যেমন: অনুচ্ছেদ ১–৪৭ রিভিশন দিতে হবে"
                  className="h-10 rounded-lg"
                />
              </Field>
            </FieldGroup>

            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={update.isPending}
                onClick={() => setEditingItem(null)}
              >
                বাতিল
              </Button>
              <Button type="submit" disabled={update.isPending}>
                {update.isPending && <Spinner data-icon="inline-start" />}
                সংরক্ষণ করুন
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
          syncUrl({ kind: "ALL", status: "active", pinnedOnly: false, q: "" })
        }}
      />
    </div>
  )
}
