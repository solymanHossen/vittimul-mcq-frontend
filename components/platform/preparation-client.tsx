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
  Search,
  SlidersHorizontal,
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
import { Card, CardContent } from "@/components/ui/card"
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
import { Input } from "@/components/ui/input"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item"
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
    label: "পড়ব",
    action: "পড়ুন",
    icon: BookOpen,
    tone: "accent" as const,
  },
  EXAM: {
    label: "পরীক্ষা",
    action: "পরীক্ষা দিন",
    icon: ClipboardList,
    tone: "primary" as const,
  },
  PRACTICE: {
    label: "অনুশীলন",
    action: "শুরু করুন",
    icon: Target,
    tone: "success" as const,
  },
  PAPER: {
    label: "প্রশ্নব্যাংক",
    action: "খুলুন",
    icon: Database,
    tone: "warning" as const,
  },
  MISTAKES: {
    label: "ভুল প্রশ্ন",
    action: "সংশোধন করুন",
    icon: AlertCircle,
    tone: "destructive" as const,
  },
  REVIEW: {
    label: "প্রশ্নের সেট",
    action: "রিভিউ করুন",
    icon: Layers,
    tone: "accent" as const,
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
): { text: string; variant: "warning" | "accent" | "outline" } | null {
  if (!iso) return null
  const todayIso = getLocalDateIso(0)
  const tomorrowIso = getLocalDateIso(1)
  if (iso === todayIso) return { text: "আজ", variant: "accent" }
  if (iso === tomorrowIso) return { text: "আগামীকাল", variant: "outline" }
  if (!completed && iso < todayIso) {
    return { text: `মেয়াদোত্তীর্ণ (${iso})`, variant: "warning" }
  }
  return { text: iso, variant: "outline" }
}

function getLiveSummary(item: PreparationItem, nowMs: number): string | null {
  const live = item.live
  if (!live) return null

  if (item.kind === "EXAM") {
    if (live.inProgressAttemptId) return "চলমান পরীক্ষা"
    if ((live.attemptCount ?? 0) > 0) {
      const scorePart =
        live.bestScoreCenti !== null && live.bestScoreCenti !== undefined
          ? ` · Best ${formatCentiMarks(live.bestScoreCenti)}`
          : live.hasSealedResult
            ? " · ফলাফল অপেক্ষমাণ"
            : ""
      return `Taken ${live.attemptCount}×${scorePart}`
    }
    if (typeof live.startsAtMs === "number" && live.startsAtMs > nowMs) {
      return `শুরু: ${new Date(live.startsAtMs).toLocaleDateString()}`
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
    return parts.length ? parts.join(" · ") : null
  }

  if (item.kind === "PRACTICE") {
    return typeof live.masteryPercent === "number"
      ? `${live.masteryPercent}% দক্ষতা`
      : null
  }

  if (item.kind === "REVIEW" && typeof live.totalCards === "number") {
    if ((live.dueCards ?? 0) > 0 || (live.newCards ?? 0) > 0) {
      return `${live.dueCards ?? 0} বাকি · ${live.newCards ?? 0} নতুন`
    }
    return live.totalCards > 0 ? "সব কার্ড রিভিউ সম্পন্ন" : "কার্ড নেই"
  }

  if (item.kind === "PAPER" && live.isRead) {
    return "পড়া হয়েছে"
  }

  if (item.kind === "MISTAKES" && typeof live.mistakeCount === "number") {
    return live.mistakeCount > 0
      ? `${live.mistakeCount}টি ভুল প্রশ্ন বাকি`
      : "কোনো ভুল বাকি নেই"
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

  const hasChipFilters =
    kind !== "ALL" || pinnedOnly || Boolean(debouncedSearch)

  const items = list.data?.items ?? []
  const nextUpItem =
    status === "active" && !hasChipFilters
      ? (items.find((item) => !item.completed && item.available !== false) ??
        null)
      : null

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

  const renderItem = (item: PreparationItem) => {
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

    const metaParts = [details.label, item.subtitle, liveSummary].filter(
      Boolean
    )

    return (
      <Item
        key={item.id}
        variant={
          unavailable
            ? "muted"
            : item.pinned && !item.completed
              ? "highlight"
              : "outline"
        }
        className="items-start sm:items-center"
      >
        <ItemMedia>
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
          />
        </ItemMedia>

        <ItemMedia
          variant="icon"
          tone={unavailable ? "warning" : details.tone}
          className="hidden sm:flex"
          aria-hidden="true"
        >
          <Icon />
        </ItemMedia>

        <ItemContent>
          <ItemTitle
            className={cn(
              "w-full flex-wrap",
              (item.completed || unavailable) && "text-muted-foreground",
              item.completed && !unavailable && "line-through"
            )}
          >
            <span className="wrap-anywhere">{item.title}</span>
            {item.pinned && !item.completed && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Badge variant="accent">
                    <Pin aria-hidden="true" />
                    ফোকাস
                  </Badge>
                </TooltipTrigger>
                <TooltipContent>আজকের ফোকাসে পিন করা</TooltipContent>
              </Tooltip>
            )}
            {dateMeta && (
              <Badge variant={dateMeta.variant}>
                <Calendar aria-hidden="true" />
                {dateMeta.text}
              </Badge>
            )}
            {unavailable && <Badge variant="warning">উপলব্ধ নয়</Badge>}
          </ItemTitle>

          <ItemDescription className="tabular-nums">
            {metaParts.join(" · ")}
          </ItemDescription>

          {item.note && (
            <ItemDescription className="text-foreground">
              {item.note}
            </ItemDescription>
          )}

          {live?.readyToComplete && !item.completed && !unavailable && (
            <div className="pt-1">
              <Button
                type="button"
                variant="outline-primary"
                size="xs"
                disabled={busy}
                onClick={() =>
                  update.mutate({
                    id: item.id,
                    patch: { completed: true },
                  })
                }
              >
                <Check data-icon="inline-start" aria-hidden="true" />
                কাজটি হয়েছে — সম্পন্ন মার্ক করুন
              </Button>
            </div>
          )}
        </ItemContent>

        <ItemActions className="w-full justify-end sm:w-auto">
          {unavailable ? (
            <Button
              type="button"
              variant="destructive"
              size="sm"
              disabled={busy}
              onClick={() => remove.mutate(item.id)}
              className="flex-1 sm:flex-none"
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
              className="flex-1 sm:flex-none"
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
              className="flex-1 sm:flex-none"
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
                    variant="destructive"
                  >
                    <Trash2 aria-hidden="true" />
                    তালিকা থেকে সরান
                  </DropdownMenuItem>
                </DropdownMenuGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </ItemActions>
      </Item>
    )
  }

  return (
    <TooltipProvider>
      <div lang="bn" className="flex w-full min-w-0 flex-col gap-6">
        {/* Clean Modern Header */}
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-col gap-1">
            <h1 className="font-display text-2xl leading-tight font-extrabold tracking-tight text-foreground sm:text-3xl">
              আমার প্রস্তুতি
            </h1>
            <p className="text-sm font-medium text-muted-foreground sm:text-base">
              পড়া, পরীক্ষা, অনুশীলন ও প্রশ্নব্যাংক—সব প্রস্তুতি এক জায়গায়।
            </p>
          </div>

          <Button onClick={() => openAddDialog()}>
            <Plus data-icon="inline-start" aria-hidden="true" />
            যোগ করুন
          </Button>
        </header>

        {/* Clean Tabs + Soft Search & Filter Controls */}
        <section
          aria-label="আমার প্রস্তুতি ফিল্টার"
          className="flex flex-col gap-3"
        >
          <div className="flex flex-col gap-3 border-b border-border pb-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-3">
              <Tabs value={status} onValueChange={setStatus}>
                <TabsList
                  variant="line"
                  aria-label="প্রস্তুতির অবস্থা"
                  className="border-b-0"
                >
                  <TabsTrigger
                    value="active"
                    className="px-3 text-sm font-extrabold sm:text-base"
                  >
                    বাকি{counts ? ` (${remainingCount})` : ""}
                  </TabsTrigger>
                  <TabsTrigger
                    value="completed"
                    className="px-3 text-sm font-extrabold sm:text-base"
                  >
                    সম্পন্ন{counts ? ` (${counts.completed})` : ""}
                  </TabsTrigger>
                  <TabsTrigger
                    value="all"
                    className="px-3 text-sm font-extrabold sm:text-base"
                  >
                    সব{counts ? ` (${counts.all})` : ""}
                  </TabsTrigger>
                </TabsList>
              </Tabs>

              {pinnedCount > 0 && (
                <Toggle
                  variant="surface"
                  size="sm"
                  pressed={pinnedOnly}
                  onPressedChange={setPinnedOnly}
                  aria-label="শুধু আজকের ফোকাস দেখুন"
                >
                  <Pin aria-hidden="true" />
                  ফোকাস ({pinnedCount})
                </Toggle>
              )}
            </div>

            <div className="flex flex-1 items-center gap-2 lg:max-w-md lg:justify-end">
              <InputGroup className="h-10 flex-1 border-border bg-card shadow-2xs">
                <InputGroupAddon align="inline-start">
                  <Search aria-hidden="true" />
                </InputGroupAddon>
                <InputGroupInput
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="বিষয়, পরীক্ষা বা নোট খুঁজুন…"
                  aria-label="প্রস্তুতির তালিকায় খুঁজুন"
                />
                {search && (
                  <InputGroupAddon align="inline-end">
                    <InputGroupButton
                      size="icon-xs"
                      aria-label="অনুসন্ধান মুছুন"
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

              <Popover open={filtersOpen} onOpenChange={setFiltersOpen}>
                <PopoverTrigger asChild>
                  <Button
                    type="button"
                    variant={activeFacetCount > 0 ? "outline-primary" : "outline"}
                  >
                    <SlidersHorizontal
                      data-icon="inline-start"
                      aria-hidden="true"
                    />
                    ফিল্টার
                    {activeFacetCount > 0 && (
                      <Badge variant="default" className="tabular-nums">
                        {activeFacetCount}
                      </Badge>
                    )}
                  </Button>
                </PopoverTrigger>
                <PopoverContent align="end" className="w-80 p-4">
                  <PopoverHeader>
                    <PopoverTitle>প্রস্তুতি ফিল্টার</PopoverTitle>
                    <PopoverDescription>
                      ধরন বা অগ্রাধিকার অনুযায়ী তালিকা দেখুন।
                    </PopoverDescription>
                  </PopoverHeader>
                  <Separator />
                  <FieldGroup className="gap-4">
                    <Field>
                      <FieldLabel>কাজের ধরন</FieldLabel>
                      <ToggleGroup
                        type="single"
                        variant="surface"
                        size="sm"
                        value={kind}
                        onValueChange={(next) => {
                          if (next) {
                            setKind(next)
                            setFiltersOpen(false)
                          }
                        }}
                        aria-label="প্রস্তুতির ধরন"
                        className="grid w-full grid-cols-2"
                      >
                        {kindOptions.map((option) => {
                          const Icon = option.icon
                          return (
                            <ToggleGroupItem
                              key={option.value}
                              value={option.value}
                              className="h-9 w-full justify-between"
                            >
                              <span className="flex min-w-0 items-center gap-1.5">
                                <Icon aria-hidden="true" />
                                <span className="truncate">{option.label}</span>
                              </span>
                              {typeof option.count === "number" && (
                                <span className="tabular-nums">
                                  {option.count}
                                </span>
                              )}
                            </ToggleGroupItem>
                          )
                        })}
                      </ToggleGroup>
                    </Field>

                    <Separator />

                    <Field orientation="horizontal" className="justify-between">
                      <FieldLabel htmlFor="prep-filter-pinned">
                        শুধু আজকের ফোকাস
                      </FieldLabel>
                      <Switch
                        id="prep-filter-pinned"
                        checked={pinnedOnly}
                        onCheckedChange={setPinnedOnly}
                      />
                    </Field>
                  </FieldGroup>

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
                        <FilterX data-icon="inline-start" aria-hidden="true" />
                        সব মুছুন
                      </Button>
                    </>
                  )}
                </PopoverContent>
              </Popover>
            </div>
          </div>

          {hasChipFilters && (
            <div className="flex flex-wrap items-center gap-2">
              {kind !== "ALL" && activeKindMeta && (
                <Badge variant="accent">
                  ধরন: {activeKindMeta.label}
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    aria-label="ধরন ফিল্টার মুছুন"
                    onClick={() => setKind("ALL")}
                    className="size-4"
                  >
                    <X aria-hidden="true" />
                  </Button>
                </Badge>
              )}
              {pinnedOnly && (
                <Badge variant="accent">
                  আজকের ফোকাস
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    aria-label="ফোকাস ফিল্টার মুছুন"
                    onClick={() => setPinnedOnly(false)}
                    className="size-4"
                  >
                    <X aria-hidden="true" />
                  </Button>
                </Badge>
              )}
              {debouncedSearch && (
                <Badge variant="accent">
                  খুঁজুন: “{debouncedSearch}”
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    aria-label="অনুসন্ধান ফিল্টার মুছুন"
                    onClick={() => {
                      setSearch("")
                      syncUrl({ q: "" })
                    }}
                    className="size-4"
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
              >
                <FilterX data-icon="inline-start" aria-hidden="true" />
                সব মুছুন
              </Button>
            </div>
          )}
        </section>

        {/* Calm Modern Focus & Progress Summary Banner (Spaced Review style) */}
        {counts && counts.all > 0 && !hasChipFilters && (
          <Card size="sm">
            <CardContent className="flex flex-col gap-4 py-1 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 items-center gap-4">
                <ItemMedia
                  variant="icon"
                  tone={remainingCount === 0 ? "success" : "accent"}
                  aria-hidden="true"
                >
                  {remainingCount === 0 ? <Check /> : <ClipboardList />}
                </ItemMedia>

                <div className="flex min-w-0 flex-col gap-1.5">
                  <p
                    aria-live="polite"
                    className="font-display text-lg leading-snug font-extrabold text-foreground sm:text-xl"
                  >
                    {remainingCount > 0
                      ? `${remainingCount}টি প্রস্তুতি কাজ বাকি আছে`
                      : "সব প্রস্তুতি কাজ সম্পন্ন হয়েছে"}
                  </p>
                  <div className="flex flex-wrap items-center gap-3 text-sm font-semibold text-muted-foreground tabular-nums">
                    <span>
                      {counts.completed}/{counts.all} সম্পন্ন ({completionPct}%)
                    </span>
                    <Progress
                      value={completionPct}
                      label="প্রস্তুতি সম্পন্ন হওয়ার হার"
                      className="h-1.5 w-28"
                    />
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {counts.completed > 0 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={clearCompleted.isPending}
                    onClick={() => clearCompleted.mutate()}
                  >
                    {clearCompleted.isPending ? (
                      <Spinner data-icon="inline-start" />
                    ) : (
                      <Trash2 data-icon="inline-start" aria-hidden="true" />
                    )}
                    সম্পন্নগুলো সরান
                  </Button>
                )}

                {nextUpItem &&
                  (nextUpItem.kind === "PRACTICE" ||
                  nextUpItem.kind === "MISTAKES" ? (
                    <Button
                      disabled={launchingId !== null}
                      onClick={() => void launchDrill(nextUpItem)}
                    >
                      {launchingId === nextUpItem.id && (
                        <Spinner data-icon="inline-start" />
                      )}
                      এখনই শুরু করুন
                      <ArrowRight data-icon="inline-end" aria-hidden="true" />
                    </Button>
                  ) : (
                    <Button asChild>
                      <Link href={nextUpItem.href}>
                        এখনই শুরু করুন
                        <ArrowRight data-icon="inline-end" aria-hidden="true" />
                      </Link>
                    </Button>
                  ))}
              </div>
            </CardContent>
          </Card>
        )}

        {/* Main Content */}
        {list.isPending && !list.data ? (
          <ItemGroup role="status" aria-label="প্রস্তুতির তালিকা লোড হচ্ছে">
            {[1, 2, 3].map((id) => (
              <Item key={id} variant="outline">
                <ItemMedia>
                  <Skeleton className="size-5 rounded-md" />
                </ItemMedia>
                <ItemMedia>
                  <Skeleton className="size-11 rounded-xl" />
                </ItemMedia>
                <ItemContent>
                  <Skeleton className="h-5 w-2/3" />
                  <Skeleton className="h-4 w-1/3" />
                </ItemContent>
                <ItemActions>
                  <Skeleton className="h-9 w-24" />
                </ItemActions>
              </Item>
            ))}
          </ItemGroup>
        ) : list.isError ? (
          <Alert variant="destructive">
            <AlertCircle aria-hidden="true" />
            <AlertTitle>তালিকা লোড করা যায়নি</AlertTitle>
            <AlertDescription>{errorMessage(list.error)}</AlertDescription>
            <AlertAction>
              <Button
                variant="outline"
                size="sm"
                onClick={() => void list.refetch()}
              >
                আবার চেষ্টা করুন
              </Button>
            </AlertAction>
          </Alert>
        ) : !items.length ? (
          <Card>
            <CardContent className="py-4">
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
                        ? `“${activeKindMeta.label}” তালিকায় কোনো কাজ নেই`
                        : "এখানে কোনো কাজ নেই"
                      : "আপনার প্রস্তুতি তালিকা ফাঁকা"}
                  </EmptyTitle>
                  <EmptyDescription>
                    {counts?.all
                      ? "নতুন কাজ যোগ করুন অথবা অন্য ফিল্টার দেখুন।"
                      : "পড়া, পরীক্ষা বা অনুশীলন যোগ করে আজকের পরিকল্পনা শুরু করুন।"}
                  </EmptyDescription>
                </EmptyHeader>
                <EmptyContent>
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <Button type="button" onClick={() => openAddDialog()}>
                      <Plus data-icon="inline-start" aria-hidden="true" />
                      {activeKindMeta
                        ? `${activeKindMeta.label} যোগ করুন`
                        : "যোগ করুন"}
                    </Button>
                    {counts?.all && hasFiltersActive ? (
                      <Button
                        type="button"
                        variant="outline"
                        onClick={resetFilters}
                      >
                        <FilterX data-icon="inline-start" aria-hidden="true" />
                        ফিল্টার রিসেট করুন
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
            <section aria-label="আজকের ফোকাস" className="flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-lg font-extrabold text-foreground">
                  আজকের ফোকাস
                </h2>
                <Badge variant="accent" className="tabular-nums">
                  {pinnedItems.length}
                </Badge>
              </div>
              <ItemGroup>{pinnedItems.map(renderItem)}</ItemGroup>
            </section>

            <section aria-label="বাকি কাজ" className="flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-lg font-extrabold text-foreground">
                  অন্যান্য প্রস্তুতি
                </h2>
                <Badge variant="secondary" className="tabular-nums">
                  {regularItems.length}
                </Badge>
              </div>
              <ItemGroup>{regularItems.map(renderItem)}</ItemGroup>
            </section>
          </div>
        ) : (
          <section
            aria-label="আমার প্রস্তুতির তালিকা"
            className={cn("transition-opacity", list.isFetching && "opacity-60")}
          >
            <ItemGroup>{items.map(renderItem)}</ItemGroup>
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
              <DialogTitle>প্রস্তুতি সম্পাদনা করুন</DialogTitle>
              <DialogDescription>{editingItem?.title}</DialogDescription>
            </DialogHeader>
            <form
              onSubmit={(e) => void saveEditDialog(e)}
              className="flex flex-col gap-4"
            >
              <FieldGroup className="gap-4">
                <Field orientation="horizontal" className="justify-between">
                  <FieldLabel htmlFor="prep-edit-pinned">
                    আজকের ফোকাসে পিন করুন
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
                    লক্ষ্য তারিখ (ঐচ্ছিক)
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
                      aria-label="দ্রুত তারিখ বাছুন"
                    >
                      <ToggleGroupItem value={todayIso}>আজ</ToggleGroupItem>
                      <ToggleGroupItem value={tomorrowIso}>
                        আগামীকাল
                      </ToggleGroupItem>
                    </ToggleGroup>
                    {editTargetDate && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="xs"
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
                  />
                </Field>

                {(editingItem?.kind === "PRACTICE" ||
                  editingItem?.kind === "MISTAKES") && (
                  <div className="grid grid-cols-2 gap-3">
                    <Field>
                      <FieldLabel htmlFor="prep-edit-count">
                        প্রশ্নসংখ্যা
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
                        <FieldLabel htmlFor="prep-edit-diff">কঠিনতা</FieldLabel>
                        <Select
                          value={editDifficulty}
                          onValueChange={setEditDifficulty}
                        >
                          <SelectTrigger id="prep-edit-diff" className="w-full">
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
                  <FieldLabel htmlFor="prep-edit-note">
                    নিজের নোট (ঐচ্ছিক)
                  </FieldLabel>
                  <Input
                    id="prep-edit-note"
                    maxLength={280}
                    value={editNote}
                    onChange={(e) => setEditNote(e.target.value)}
                    placeholder="যেমন: অনুচ্ছেদ ১–৪৭ রিভিশন দিতে হবে"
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
