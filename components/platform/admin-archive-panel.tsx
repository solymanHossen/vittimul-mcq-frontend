"use client"

import { CARD_SURFACE_CLASS } from "@/components/ui/card-styles"
import { useMemo, useState } from "react"
import Link from "next/link"
import { Controller } from "react-hook-form"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import {
  Archive,
  ArchiveRestore,
  Bookmark,
  CheckCircle2,
  Clock,
  ExternalLink,
  History,
  PlayCircle,
  RefreshCw,
  Sparkles,
} from "lucide-react"
import api, { ApiError } from "@/lib/api"
import { queryKeys } from "@/lib/query-client"
import { useDebouncedValue } from "@/hooks/use-debounced-value"
import { useZodForm } from "@/hooks/use-zod-form"
import {
  adminArchiveExamFormSchema,
  adminBulkArchiveFormSchema,
  adminRestoreExamFormSchema,
  type AdminArchiveExamFormValues,
  type AdminBulkArchiveFormValues,
  type AdminRestoreExamFormValues,
} from "@/lib/validators/forms"
import type { ContentStatus, ExamArchiveEventDto, ExamType } from "@/types/domain"
import { Alert, AlertDescription } from "@/components/ui/alert"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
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
import { EmptyState } from "@/components/ui/empty-state"
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import {
  FilterChipsRow,
  FilterField,
  FilterPopover,
  FilterSearchInput,
  FilterSegmentGroup,
  FilterToolbar,
  type ActiveFilterChip,
} from "@/components/ui/filter-toolbar"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Textarea } from "@/components/ui/textarea"
import { cn } from "@/lib/utils"

interface AdminArchiveItem {
  id: string
  title: string
  slug: string
  type: ExamType
  status: ContentStatus
  categoryId: string | null
  categoryCode: string
  categoryName: string
  subjectId: string | null
  subjectName: string | null
  difficulty: number
  durationMin: number
  questionCount: number
  totalAttempts: number
  rankedAttempts: number
  avgScoreCenti: number
  topScoreCenti: number
  bookmarkCount: number
  archiveYear: number | null
  archiveSession: string | null
  archivedAtMs: number | null
  archivedById: string | null
  archivedByName: string | null
  archiveReason: string | null
  startsAtMs: number | null
  endsAtMs: number | null
  createdAtMs: number
  activeInProgressCount: number
  isConcludedLive: boolean
}

interface AdminArchivePayload {
  items: AdminArchiveItem[]
  summary: {
    totalActive: number
    totalArchived: number
    concludedReadyCount: number
    totalBookmarks: number
  }
}

type ArchiveAdminStatus = "ALL" | "ACTIVE" | "ARCHIVED" | "CONCLUDED"
type ArchiveAdminSort =
  | "newest"
  | "oldest"
  | "most_attempted"
  | "highest_avg"
  | "title"

const SORT_LABELS: Record<ArchiveAdminSort, string> = {
  newest: "Newest First",
  oldest: "Oldest First",
  most_attempted: "Most Attempted",
  highest_avg: "Highest Avg Score",
  title: "Title (A–Z)",
}

const STATUS_LABELS: Record<ArchiveAdminStatus, string> = {
  ALL: "All",
  ACTIVE: "Active",
  ARCHIVED: "Archived",
  CONCLUDED: "Concluded",
}

const MODAL_INPUT_CLASS =
  "h-11 rounded-md border-border bg-surface-elevated px-3.5 text-sm font-semibold sm:text-base"
const MODAL_SELECT_CLASS =
  "h-11 w-full rounded-md border-border bg-surface-elevated px-3.5 text-sm font-semibold sm:text-base"
const MODAL_TEXTAREA_CLASS =
  "rounded-md border-border bg-surface-elevated px-3.5 py-2.5 text-sm font-semibold sm:text-base"

export function AdminArchivePanel({
  isAdmin = true,
}: {
  isAdmin?: boolean
}) {
  const queryClient = useQueryClient()
  const [statusFilter, setStatusFilter] = useState<ArchiveAdminStatus>("ALL")
  const [search, setSearch] = useState("")
  const [categoryFilter, setCategoryFilter] = useState("ALL")
  const [yearFilter, setYearFilter] = useState("ALL")
  const [sortBy, setSortBy] = useState<ArchiveAdminSort>("newest")
  const [filtersOpen, setFiltersOpen] = useState(false)
  const debouncedSearch = useDebouncedValue(search, 250)

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())

  // Single archive modal state
  const [archiveTarget, setArchiveTarget] = useState<AdminArchiveItem | null>(
    null
  )
  const archiveForm = useZodForm<AdminArchiveExamFormValues>(
    adminArchiveExamFormSchema,
    {
      defaultValues: {
        reason: "",
        archiveYear: String(new Date().getFullYear()),
        archiveSession: "",
      },
    }
  )

  // Single restore modal state
  const [restoreTarget, setRestoreTarget] = useState<AdminArchiveItem | null>(
    null
  )
  const restoreForm = useZodForm<AdminRestoreExamFormValues>(
    adminRestoreExamFormSchema,
    {
      defaultValues: {
        targetStatus: "PUBLISHED",
        reason: "",
      },
    }
  )

  // Bulk dialog state
  const [bulkMode, setBulkMode] = useState<"ARCHIVE" | "RESTORE" | null>(null)
  const bulkForm = useZodForm<AdminBulkArchiveFormValues>(
    adminBulkArchiveFormSchema,
    {
      defaultValues: { reason: "" },
    }
  )

  // Auto-archive state
  const [autoRunning, setAutoRunning] = useState(false)

  // History modal state
  const [historyTarget, setHistoryTarget] = useState<AdminArchiveItem | null>(
    null
  )

  const archiveQuery = useQuery({
    queryKey: queryKeys.admin.archive({
      status: statusFilter,
      q: debouncedSearch,
    }),
    queryFn: async () => {
      const sp = new URLSearchParams()
      if (statusFilter !== "ALL") sp.set("status", statusFilter)
      if (debouncedSearch.trim()) sp.set("q", debouncedSearch.trim())
      const { data } = await api.get<AdminArchivePayload>(
        `/admin/archive/exams?${sp.toString()}`
      )
      return data
    },
  })

  const historyQuery = useQuery({
    queryKey: queryKeys.admin.archiveHistory(historyTarget?.id ?? ""),
    enabled: Boolean(historyTarget),
    queryFn: async () => {
      const { data } = await api.get<{ history: ExamArchiveEventDto[] }>(
        `/admin/archive/exams/${historyTarget!.id}/history`
      )
      return data.history
    },
  })

  const items = useMemo(
    () => archiveQuery.data?.items ?? [],
    [archiveQuery.data?.items]
  )
  const summary = archiveQuery.data?.summary ?? {
    totalActive: 0,
    totalArchived: 0,
    concludedReadyCount: 0,
    totalBookmarks: 0,
  }

  // Derive Category and Year options from loaded items
  const categoryOptions = useMemo(() => {
    const map = new Map<string, { code: string; name: string; count: number }>()
    for (const item of items) {
      const code = item.categoryCode || "OTHER"
      const existing = map.get(code)
      if (existing) {
        existing.count += 1
      } else {
        map.set(code, {
          code,
          name: item.categoryName || code,
          count: 1,
        })
      }
    }
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name))
  }, [items])

  const yearOptions = useMemo(() => {
    const map = new Map<number, number>()
    for (const item of items) {
      if (item.archiveYear) {
        map.set(item.archiveYear, (map.get(item.archiveYear) ?? 0) + 1)
      }
    }
    return Array.from(map.entries())
      .map(([year, count]) => ({ year, count }))
      .sort((a, b) => b.year - a.year)
  }, [items])

  const filteredItems = useMemo(() => {
    const filtered = items.filter((item) => {
      if (categoryFilter !== "ALL" && item.categoryCode !== categoryFilter) {
        return false
      }
      if (yearFilter !== "ALL" && String(item.archiveYear ?? "") !== yearFilter) {
        return false
      }
      return true
    })

    return [...filtered].sort((a, b) => {
      switch (sortBy) {
        case "oldest":
          return (
            (a.archivedAtMs ?? a.createdAtMs) -
            (b.archivedAtMs ?? b.createdAtMs)
          )
        case "most_attempted":
          return b.totalAttempts - a.totalAttempts
        case "highest_avg":
          return b.avgScoreCenti - a.avgScoreCenti
        case "title":
          return a.title.localeCompare(b.title)
        case "newest":
        default:
          return (
            (b.archivedAtMs ?? b.createdAtMs) -
            (a.archivedAtMs ?? a.createdAtMs)
          )
      }
    })
  }, [items, categoryFilter, yearFilter, sortBy])

  const selectedItems = useMemo(
    () => filteredItems.filter((i) => selectedIds.has(i.id)),
    [filteredItems, selectedIds]
  )
  const selectedArchivableCount = selectedItems.filter(
    (i) => i.status !== "ARCHIVED"
  ).length
  const selectedRestorableCount = selectedItems.filter(
    (i) => i.status === "ARCHIVED"
  ).length

  const activePopoverCount = [
    categoryFilter !== "ALL",
    yearFilter !== "ALL",
    sortBy !== "newest",
  ].filter(Boolean).length

  const activeChips: ActiveFilterChip[] = []
  if (statusFilter !== "ALL") {
    activeChips.push({
      key: "status",
      label: `Status: ${STATUS_LABELS[statusFilter]}`,
      onClear: () => {
        setStatusFilter("ALL")
        setSelectedIds(new Set())
      },
    })
  }
  if (categoryFilter !== "ALL") {
    const catName =
      categoryOptions.find((c) => c.code === categoryFilter)?.name ??
      categoryFilter
    activeChips.push({
      key: "category",
      label: `Category: ${catName}`,
      onClear: () => setCategoryFilter("ALL"),
    })
  }
  if (yearFilter !== "ALL") {
    activeChips.push({
      key: "year",
      label: `Year: ${yearFilter}`,
      onClear: () => setYearFilter("ALL"),
    })
  }
  if (sortBy !== "newest") {
    activeChips.push({
      key: "sort",
      label: `Sort: ${SORT_LABELS[sortBy]}`,
      onClear: () => setSortBy("newest"),
    })
  }
  if (search.trim()) {
    activeChips.push({
      key: "search",
      label: `Search: "${search.trim()}"`,
      onClear: () => setSearch(""),
    })
  }

  const resetAllFilters = () => {
    setStatusFilter("ALL")
    setSearch("")
    setCategoryFilter("ALL")
    setYearFilter("ALL")
    setSortBy("newest")
    setSelectedIds(new Set())
  }

  const refreshAll = () => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.admin.all })
    void queryClient.invalidateQueries({ queryKey: queryKeys.archive.all })
    void queryClient.invalidateQueries({ queryKey: queryKeys.exams.all })
  }

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const toggleSelectAll = () => {
    if (
      selectedIds.size === filteredItems.length &&
      filteredItems.length > 0
    ) {
      setSelectedIds(new Set())
    } else {
      setSelectedIds(new Set(filteredItems.map((i) => i.id)))
    }
  }

  const handleConfirmArchive = async (values: AdminArchiveExamFormValues) => {
    if (!archiveTarget) return
    try {
      const target = archiveTarget
      const { data, message } = await api.post<{
        examId: string
        activeAttemptsInGrace: number
      }>(`/admin/archive/exams/${target.id}/archive`, {
        reason:
          values.reason.trim() || "Archived for practice & historical review",
        archiveYear: values.archiveYear.trim()
          ? Number(values.archiveYear)
          : undefined,
        archiveSession: values.archiveSession.trim() || undefined,
      })

      toast.success(message, {
        action: {
          label: "Undo",
          onClick: () => {
            void api
              .post(`/admin/archive/exams/${data.examId}/restore`, {
                targetStatus: "PUBLISHED",
                reason: "Undid archival from toast notification",
              })
              .then(() => {
                toast.success("Exam restored.")
                refreshAll()
              })
              .catch(() => toast.error("Could not undo archival."))
          },
        },
      })
      setArchiveTarget(null)
      archiveForm.reset({
        reason: "",
        archiveYear: String(new Date().getFullYear()),
        archiveSession: "",
      })
      refreshAll()
    } catch (err) {
      toast.error(
        err instanceof ApiError ? err.message : "Failed to archive exam."
      )
    }
  }

  const handleConfirmRestore = async (values: AdminRestoreExamFormValues) => {
    if (!restoreTarget) return
    try {
      const target = restoreTarget
      const { message } = await api.post<{
        examId: string
        slugAdjusted: boolean
      }>(`/admin/archive/exams/${target.id}/restore`, {
        targetStatus: values.targetStatus,
        reason: values.reason.trim() || "Restored by administrator",
      })
      toast.success(message, {
        action: {
          label: "Undo",
          onClick: () => {
            void api
              .post(`/admin/archive/exams/${target.id}/archive`, {
                reason: "Re-archived via undo action",
              })
              .then(() => {
                toast.success("Re-archived exam.")
                refreshAll()
              })
              .catch(() => toast.error("Could not undo restore."))
          },
        },
      })
      setRestoreTarget(null)
      restoreForm.reset({ targetStatus: "PUBLISHED", reason: "" })
      refreshAll()
    } catch (err) {
      toast.error(
        err instanceof ApiError ? err.message : "Failed to restore exam."
      )
    }
  }

  const handleBulkConfirm = async (values: AdminBulkArchiveFormValues) => {
    if (!bulkMode || selectedIds.size === 0) return
    try {
      const { message } = await api.post<{
        succeeded: number
        skipped: number
        failed: number
      }>("/admin/archive/exams/bulk", {
        action: bulkMode,
        examIds: Array.from(selectedIds),
        reason:
          values.reason.trim() ||
          (bulkMode === "ARCHIVE"
            ? "Bulk archived via Admin Studio"
            : "Bulk restored via Admin Studio"),
        targetStatus: bulkMode === "RESTORE" ? "PUBLISHED" : undefined,
      })
      toast.success(message)
      setSelectedIds(new Set())
      setBulkMode(null)
      bulkForm.reset({ reason: "" })
      refreshAll()
    } catch (err) {
      toast.error(
        err instanceof ApiError ? err.message : "Bulk operation failed."
      )
    }
  }

  const handleRunAutoArchive = async () => {
    setAutoRunning(true)
    try {
      const { message } = await api.post<{
        archivedCount: number
        activeAttemptsInGrace: number
      }>("/admin/archive/auto-run")
      toast.success(message)
      refreshAll()
    } catch (err) {
      toast.error(
        err instanceof ApiError ? err.message : "Auto-archival failed."
      )
    } finally {
      setAutoRunning(false)
    }
  }

  const kpiCards = [
    {
      label: "Active Exams",
      value: summary.totalActive.toLocaleString(),
      hint: "Live & practice catalog",
      icon: PlayCircle,
      iconClass: "bg-accent text-accent-text",
      valueClass: "text-accent-text",
    },
    {
      label: "Archived Exams",
      value: summary.totalArchived.toLocaleString(),
      hint: "In learner practice archive",
      icon: Archive,
      iconClass: "bg-muted text-foreground",
      valueClass: "text-foreground",
    },
    {
      label: "Concluded Ready",
      value: summary.concludedReadyCount.toLocaleString(),
      hint: "Past closing window",
      icon: Clock,
      iconClass:
        summary.concludedReadyCount > 0
          ? "bg-warning-subtle text-warning"
          : "bg-muted text-foreground",
      valueClass:
        summary.concludedReadyCount > 0 ? "text-warning" : "text-foreground",
    },
    {
      label: "Learner Bookmarks",
      value: summary.totalBookmarks.toLocaleString(),
      hint: "Saved archive papers",
      icon: Bookmark,
      iconClass: "bg-success-subtle text-success",
      valueClass: "text-success",
    },
  ]

  return (
    <div className="flex w-full min-w-0 flex-col gap-5">
      {/* Bold KPI Strip */}
      <section
        aria-label="Archive lifecycle metrics"
        className="grid grid-cols-2 gap-3.5 xl:grid-cols-4"
      >
        {kpiCards.map((card) => {
          const Icon = card.icon
          return (
            <div
              key={card.label}
              className={cn(
                CARD_SURFACE_CLASS,
                "flex min-w-0 flex-col gap-2.5 p-4 sm:p-5"
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-sm font-extrabold text-muted-foreground">
                  {card.label}
                </span>
                <span
                  aria-hidden="true"
                  className={cn(
                    "flex size-9 shrink-0 items-center justify-center rounded-md",
                    card.iconClass
                  )}
                >
                  <Icon className="size-4.5" strokeWidth={2.2} />
                </span>
              </div>
              <p
                className={cn(
                  "font-display text-3xl leading-none font-extrabold tracking-tight tabular-nums sm:text-4xl",
                  card.valueClass
                )}
              >
                {card.value}
              </p>
              <p className="truncate text-sm font-semibold text-muted-foreground">
                {card.hint}
              </p>
            </div>
          )
        })}
      </section>

      {/* Unified Filter Toolbar + Actions */}
      <div className="flex min-w-0 flex-col gap-3">
        <FilterToolbar aria-label="Filter archive lifecycle exams">
          <FilterSegmentGroup
            value={statusFilter}
            onValueChange={(next) => {
              setStatusFilter(next as ArchiveAdminStatus)
              setSelectedIds(new Set())
            }}
            ariaLabel="Filter exams by lifecycle status"
            options={[
              {
                value: "ALL",
                label: "All",
                count: summary.totalActive + summary.totalArchived,
              },
              {
                value: "ACTIVE",
                label: "Active",
                count: summary.totalActive,
              },
              {
                value: "ARCHIVED",
                label: "Archived",
                count: summary.totalArchived,
              },
              {
                value: "CONCLUDED",
                label: "Concluded",
                count: summary.concludedReadyCount,
              },
            ]}
          />

          <div className="flex flex-1 flex-col gap-2.5 sm:flex-row sm:items-center xl:max-w-3xl xl:justify-end">
            <FilterSearchInput
              value={search}
              onChange={setSearch}
              placeholder="Search exams, categories, or sessions..."
              ariaLabel="Search archive lifecycle exams"
            />

            <div className="flex flex-wrap items-center gap-2">
              <FilterPopover
                open={filtersOpen}
                onOpenChange={setFiltersOpen}
                activeCount={activePopoverCount}
                title="Filter & Sort Archive"
                onClear={() => {
                  setCategoryFilter("ALL")
                  setYearFilter("ALL")
                  setSortBy("newest")
                }}
              >
                <FilterField label="Category">
                  <Select
                    value={categoryFilter}
                    onValueChange={setCategoryFilter}
                  >
                    <SelectTrigger
                      aria-label="Filter by category"
                      className="h-10 w-full rounded-md border-border bg-surface-elevated px-3 text-sm font-bold text-foreground"
                    >
                      <SelectValue placeholder="All Categories" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        <SelectItem value="ALL">All Categories</SelectItem>
                        {categoryOptions.map((c) => (
                          <SelectItem key={c.code} value={c.code}>
                            {c.name} ({c.count})
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </FilterField>

                <FilterField label="Archive Year">
                  <Select value={yearFilter} onValueChange={setYearFilter}>
                    <SelectTrigger
                      aria-label="Filter by archive year"
                      className="h-10 w-full rounded-md border-border bg-surface-elevated px-3 text-sm font-bold text-foreground"
                    >
                      <SelectValue placeholder="All Years" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        <SelectItem value="ALL">All Years</SelectItem>
                        {yearOptions.map((y) => (
                          <SelectItem key={y.year} value={String(y.year)}>
                            {y.year} ({y.count})
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </FilterField>

                <FilterField label="Sort Order">
                  <Select
                    value={sortBy}
                    onValueChange={(v) => setSortBy(v as ArchiveAdminSort)}
                  >
                    <SelectTrigger
                      aria-label="Sort archive exams"
                      className="h-10 w-full rounded-md border-border bg-surface-elevated px-3 text-sm font-bold text-foreground"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        {(
                          Object.entries(SORT_LABELS) as Array<
                            [ArchiveAdminSort, string]
                          >
                        ).map(([value, label]) => (
                          <SelectItem key={value} value={value}>
                            {label}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </FilterField>
              </FilterPopover>

              {isAdmin && (
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-11 rounded-md px-4 text-sm font-extrabold shadow-2xs"
                    disabled={autoRunning}
                  >
                    {autoRunning ? (
                      <Spinner data-icon="inline-start" />
                    ) : (
                      <Sparkles data-icon="inline-start" aria-hidden="true" />
                    )}
                    <span>Auto-Archive Ended</span>
                    {summary.concludedReadyCount > 0 && (
                      <Badge
                        variant="warning"
                        className="rounded-sm px-1.5 py-0 text-xs font-extrabold tabular-nums"
                      >
                        {summary.concludedReadyCount}
                      </Badge>
                    )}
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent className="rounded-lg">
                  <AlertDialogHeader>
                    <AlertDialogTitle className="font-display text-xl font-extrabold tracking-tight sm:text-2xl">
                      Auto-archive concluded live exams?
                    </AlertDialogTitle>
                    <AlertDialogDescription className="text-sm font-semibold sm:text-base">
                      Every live model test whose closing time has passed will
                      be moved to Archived Practice with snapshot statistics.
                      Any learner currently finishing an active attempt will
                      still be able to submit normally.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel className="h-10 rounded-md px-4 text-sm font-extrabold">
                      Cancel
                    </AlertDialogCancel>
                    <AlertDialogAction
                      className="h-10 rounded-md px-4 text-sm font-extrabold"
                      onClick={() => void handleRunAutoArchive()}
                    >
                      Run Auto-Archive
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
              )}

              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label="Refresh archive list"
                className="size-11 rounded-md shadow-2xs"
                onClick={() => void archiveQuery.refetch()}
                disabled={archiveQuery.isFetching}
              >
                <RefreshCw
                  aria-hidden="true"
                  className={cn(archiveQuery.isFetching && "animate-spin")}
                />
              </Button>
            </div>
          </div>
        </FilterToolbar>

        <FilterChipsRow chips={activeChips} onResetAll={resetAllFilters} />
      </div>

      {/* Bulk Selection Toolbar */}
      {isAdmin && selectedIds.size > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-primary/30 bg-accent/55 px-4 py-3">
          <span className="text-sm font-extrabold text-accent-text tabular-nums sm:text-base">
            {selectedIds.size} exam(s) selected
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {selectedArchivableCount > 0 && (
              <Button
                type="button"
                size="sm"
                className="h-10 rounded-md px-4 text-sm font-extrabold"
                onClick={() => {
                  bulkForm.reset({ reason: "" })
                  setBulkMode("ARCHIVE")
                }}
              >
                <Archive data-icon="inline-start" aria-hidden="true" />
                Archive Selected ({selectedArchivableCount})
              </Button>
            )}
            {selectedRestorableCount > 0 && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-10 rounded-md px-4 text-sm font-extrabold"
                onClick={() => {
                  bulkForm.reset({ reason: "" })
                  setBulkMode("RESTORE")
                }}
              >
                <ArchiveRestore data-icon="inline-start" aria-hidden="true" />
                Restore Selected ({selectedRestorableCount})
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-10 rounded-md px-3 text-sm font-extrabold"
              onClick={() => setSelectedIds(new Set())}
            >
              Clear
            </Button>
          </div>
        </div>
      )}

      {/* Clean Single-Layer Management Table */}
      {archiveQuery.isLoading ? (
        <div
          className="flex flex-col gap-3"
          role="status"
          aria-label="Loading archive lifecycle table"
          aria-busy="true"
        >
          <Skeleton className="h-16 w-full rounded-lg bg-surface-elevated" />
          <Skeleton className="h-16 w-full rounded-lg bg-surface-elevated" />
          <Skeleton className="h-16 w-full rounded-lg bg-surface-elevated" />
        </div>
      ) : filteredItems.length === 0 ? (
        <EmptyState
          icon={<Archive aria-hidden="true" />}
          title="No matching exams"
          description="No exams match the current lifecycle filter, category, year, or search query."
          action={
            activeChips.length > 0 ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-10 rounded-md px-4 text-sm font-extrabold"
                onClick={resetAllFilters}
              >
                Reset all filters
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className={cn(CARD_SURFACE_CLASS, "overflow-x-auto")} >
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="h-12 w-12 px-4">
                  <Checkbox
                    checked={
                      filteredItems.length > 0 &&
                      selectedIds.size === filteredItems.length
                    }
                    onCheckedChange={toggleSelectAll}
                    aria-label="Select all exams"
                  />
                </TableHead>
                <TableHead className="h-12 px-4 text-sm font-extrabold">
                  Exam
                </TableHead>
                <TableHead className="h-12 px-4 text-sm font-extrabold">
                  Status
                </TableHead>
                <TableHead className="h-12 px-4 text-sm font-extrabold">
                  Session / Year
                </TableHead>
                <TableHead className="h-12 px-4 text-sm font-extrabold">
                  Stats
                </TableHead>
                <TableHead className="h-12 px-4 text-right text-sm font-extrabold">
                  Actions
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredItems.map((item) => (
                <TableRow key={item.id}>
                  <TableCell className="px-4 py-3.5">
                    <Checkbox
                      checked={selectedIds.has(item.id)}
                      onCheckedChange={() => toggleSelect(item.id)}
                      aria-label={`Select ${item.title}`}
                    />
                  </TableCell>
                  <TableCell className="max-w-md px-4 py-3.5 whitespace-normal">
                    <div className="flex flex-col gap-1">
                      <span className="font-display text-base leading-snug font-extrabold wrap-anywhere text-foreground sm:text-lg">
                        {item.title}
                      </span>
                      <span className="text-sm font-semibold text-muted-foreground tabular-nums">
                        {item.categoryName} · {item.questionCount} MCQs ·{" "}
                        {item.durationMin}m
                      </span>
                      {item.archiveReason && item.status === "ARCHIVED" && (
                        <span className="line-clamp-1 text-sm font-semibold text-muted-foreground">
                          Reason: {item.archiveReason}
                        </span>
                      )}
                    </div>
                  </TableCell>
                  <TableCell className="px-4 py-3.5">
                    <div className="flex flex-col gap-1.5">
                      <Badge
                        variant={
                          item.status === "PUBLISHED"
                            ? "success"
                            : item.status === "ARCHIVED"
                              ? "outline"
                              : "warning"
                        }
                        className={cn(
                          "w-fit rounded-sm px-2.5 py-0.5 text-xs font-extrabold sm:text-sm",
                          item.status === "ARCHIVED" &&
                            "border-border bg-muted/50 text-foreground"
                        )}
                      >
                        {item.status}
                      </Badge>
                      {item.isConcludedLive && (
                        <Badge
                          variant="warning"
                          className="w-fit rounded-sm px-2.5 py-0.5 text-xs font-extrabold sm:text-sm"
                        >
                          Concluded Live
                        </Badge>
                      )}
                      {item.activeInProgressCount > 0 && (
                        <span className="text-sm font-extrabold text-accent-text tabular-nums">
                          {item.activeInProgressCount} in progress
                        </span>
                      )}
                    </div>
                  </TableCell>
                  <TableCell className="px-4 py-3.5 text-sm font-bold text-foreground tabular-nums sm:text-base">
                    {item.archiveSession || item.archiveYear
                      ? [item.archiveSession, item.archiveYear]
                          .filter(Boolean)
                          .join(" · ")
                      : "—"}
                  </TableCell>
                  <TableCell className="px-4 py-3.5 tabular-nums">
                    <div className="flex flex-col gap-0.5">
                      <span className="text-sm font-extrabold text-foreground sm:text-base">
                        {item.totalAttempts.toLocaleString()} attempts
                      </span>
                      <span className="text-sm font-semibold text-muted-foreground">
                        Avg {(item.avgScoreCenti / 100).toFixed(1)} · Top{" "}
                        {(item.topScoreCenti / 100).toFixed(1)}
                      </span>
                    </div>
                  </TableCell>
                  <TableCell className="px-4 py-3.5 text-right">
                    <div className="flex items-center justify-end gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        className="size-10 rounded-md"
                        aria-label={`View lifecycle history for ${item.title}`}
                        onClick={() => setHistoryTarget(item)}
                      >
                        <History aria-hidden="true" />
                      </Button>
                      <Button
                        asChild
                        variant="outline"
                        size="icon"
                        className="size-10 rounded-md"
                        aria-label={`Open ${item.title}`}
                      >
                        <Link href={`/exams/${item.id}`}>
                          <ExternalLink aria-hidden="true" />
                        </Link>
                      </Button>
                      {isAdmin &&
                        (item.status === "ARCHIVED" ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-10 rounded-md px-3.5 text-sm font-extrabold"
                            onClick={() => {
                              restoreForm.reset({
                                targetStatus: "PUBLISHED",
                                reason: "",
                              })
                              setRestoreTarget(item)
                            }}
                          >
                            <ArchiveRestore
                              data-icon="inline-start"
                              aria-hidden="true"
                            />
                            Restore
                          </Button>
                        ) : (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline-primary"
                            className="h-10 rounded-md px-3.5 text-sm font-extrabold"
                            onClick={() => {
                              archiveForm.reset({
                                reason: "",
                                archiveYear: String(
                                  item.archiveYear ?? new Date().getFullYear()
                                ),
                                archiveSession: item.archiveSession ?? "",
                              })
                              setArchiveTarget(item)
                            }}
                          >
                            <Archive
                              data-icon="inline-start"
                              aria-hidden="true"
                            />
                            Archive
                          </Button>
                        ))}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {/* Archive Single Exam Confirmation Dialog */}
      <Dialog
        open={Boolean(archiveTarget)}
        onOpenChange={(open) => {
          if (!open) setArchiveTarget(null)
        }}
      >
        <DialogContent className="rounded-lg">
          <DialogHeader>
            <DialogTitle className="font-display text-xl font-extrabold tracking-tight sm:text-2xl">
              Archive Exam
            </DialogTitle>
            <DialogDescription className="text-sm font-semibold sm:text-base">
              Move <strong>{archiveTarget?.title}</strong> into the Learner
              Archive Explorer for unranked practice while preserving all
              historical leaderboards and scores.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={archiveForm.handleSubmit(handleConfirmArchive)}
            noValidate
            className="flex flex-col gap-4"
          >
            <FieldGroup className="gap-4 py-1">
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <Field
                  data-invalid={
                    Boolean(archiveForm.formState.errors.archiveYear) ||
                    undefined
                  }
                >
                  <FieldLabel
                    htmlFor="archive-year-input"
                    className="text-sm font-extrabold"
                  >
                    Archive Year
                  </FieldLabel>
                  <Input
                    id="archive-year-input"
                    type="number"
                    min={2000}
                    max={2100}
                    aria-invalid={
                      Boolean(archiveForm.formState.errors.archiveYear) ||
                      undefined
                    }
                    className={MODAL_INPUT_CLASS}
                    {...archiveForm.register("archiveYear")}
                  />
                  <FieldError
                    errors={[archiveForm.formState.errors.archiveYear]}
                  />
                </Field>
                <Field
                  data-invalid={
                    Boolean(archiveForm.formState.errors.archiveSession) ||
                    undefined
                  }
                >
                  <FieldLabel
                    htmlFor="archive-session-input"
                    className="text-sm font-extrabold"
                  >
                    Session / Batch Label
                  </FieldLabel>
                  <Input
                    id="archive-session-input"
                    placeholder="e.g. 47th BCS Batch"
                    aria-invalid={
                      Boolean(archiveForm.formState.errors.archiveSession) ||
                      undefined
                    }
                    className={MODAL_INPUT_CLASS}
                    {...archiveForm.register("archiveSession")}
                  />
                  <FieldError
                    errors={[archiveForm.formState.errors.archiveSession]}
                  />
                </Field>
              </div>
              <Field
                data-invalid={
                  Boolean(archiveForm.formState.errors.reason) || undefined
                }
              >
                <FieldLabel
                  htmlFor="archive-reason-input"
                  className="text-sm font-extrabold"
                >
                  Archive Reason
                </FieldLabel>
                <Textarea
                  id="archive-reason-input"
                  placeholder="e.g. Live exam concluded; moved to practice archive"
                  aria-invalid={
                    Boolean(archiveForm.formState.errors.reason) || undefined
                  }
                  rows={3}
                  className={MODAL_TEXTAREA_CLASS}
                  {...archiveForm.register("reason")}
                />
                <FieldError errors={[archiveForm.formState.errors.reason]} />
              </Field>
              {archiveTarget && archiveTarget.activeInProgressCount > 0 && (
                <Alert className="rounded-md border-warning/35 bg-warning-subtle/60">
                  <AlertDescription className="text-sm font-bold text-foreground">
                    Note: {archiveTarget.activeInProgressCount} learner(s) are
                    currently taking this exam. Archiving now will NOT interrupt
                    their active submission.
                  </AlertDescription>
                </Alert>
              )}
            </FieldGroup>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-10 rounded-md px-4 text-sm font-extrabold"
                onClick={() => setArchiveTarget(null)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                className="h-10 rounded-md px-4 text-sm font-extrabold"
                disabled={archiveForm.formState.isSubmitting}
              >
                {archiveForm.formState.isSubmitting && (
                  <Spinner data-icon="inline-start" />
                )}
                Confirm Archive
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Restore Single Exam Dialog */}
      <Dialog
        open={Boolean(restoreTarget)}
        onOpenChange={(open) => {
          if (!open) setRestoreTarget(null)
        }}
      >
        <DialogContent className="rounded-lg">
          <DialogHeader>
            <DialogTitle className="font-display text-xl font-extrabold tracking-tight sm:text-2xl">
              Restore Archived Exam
            </DialogTitle>
            <DialogDescription className="text-sm font-semibold sm:text-base">
              Restore <strong>{restoreTarget?.title}</strong> back to active
              catalog status. Any slug conflict is resolved automatically.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={restoreForm.handleSubmit(handleConfirmRestore)}
            noValidate
            className="flex flex-col gap-4"
          >
            <FieldGroup className="gap-4 py-1">
              <Controller
                control={restoreForm.control}
                name="targetStatus"
                render={({ field }) => (
                  <Field>
                    <FieldLabel
                      htmlFor="restore-status-select"
                      className="text-sm font-extrabold"
                    >
                      Target Status
                    </FieldLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger
                        id="restore-status-select"
                        className={MODAL_SELECT_CLASS}
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          <SelectItem value="PUBLISHED">
                            Published (Visible to Learners)
                          </SelectItem>
                          <SelectItem value="DRAFT">
                            Draft (Hidden from Learners)
                          </SelectItem>
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  </Field>
                )}
              />
              <Field
                data-invalid={
                  Boolean(restoreForm.formState.errors.reason) || undefined
                }
              >
                <FieldLabel
                  htmlFor="restore-reason-input"
                  className="text-sm font-extrabold"
                >
                  Restoration Note (Optional)
                </FieldLabel>
                <Input
                  id="restore-reason-input"
                  placeholder="Reason for restoring..."
                  aria-invalid={
                    Boolean(restoreForm.formState.errors.reason) || undefined
                  }
                  className={MODAL_INPUT_CLASS}
                  {...restoreForm.register("reason")}
                />
                <FieldError errors={[restoreForm.formState.errors.reason]} />
              </Field>
            </FieldGroup>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-10 rounded-md px-4 text-sm font-extrabold"
                onClick={() => setRestoreTarget(null)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                className="h-10 rounded-md px-4 text-sm font-extrabold"
                disabled={restoreForm.formState.isSubmitting}
              >
                {restoreForm.formState.isSubmitting && (
                  <Spinner data-icon="inline-start" />
                )}
                Restore Exam
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Bulk Archive / Restore Dialog */}
      <Dialog
        open={Boolean(bulkMode)}
        onOpenChange={(open) => {
          if (!open) setBulkMode(null)
        }}
      >
        <DialogContent className="rounded-lg">
          <DialogHeader>
            <DialogTitle className="font-display text-xl font-extrabold tracking-tight sm:text-2xl">
              {bulkMode === "ARCHIVE"
                ? `Archive ${selectedIds.size} Selected Exam(s)?`
                : `Restore ${selectedIds.size} Selected Exam(s)?`}
            </DialogTitle>
            <DialogDescription className="text-sm font-semibold sm:text-base">
              Every transition will be recorded in the archive lifecycle history
              and security audit trail.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={bulkForm.handleSubmit(handleBulkConfirm)}
            noValidate
            className="flex flex-col gap-4"
          >
            <Field
              className="py-1"
              data-invalid={
                Boolean(bulkForm.formState.errors.reason) || undefined
              }
            >
              <FieldLabel
                htmlFor="bulk-reason-input"
                className="text-sm font-extrabold"
              >
                Audit Reason (Optional)
              </FieldLabel>
              <Textarea
                id="bulk-reason-input"
                placeholder="Document why these exams are transitioning..."
                aria-invalid={
                  Boolean(bulkForm.formState.errors.reason) || undefined
                }
                rows={3}
                className={MODAL_TEXTAREA_CLASS}
                {...bulkForm.register("reason")}
              />
              <FieldError errors={[bulkForm.formState.errors.reason]} />
            </Field>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-10 rounded-md px-4 text-sm font-extrabold"
                onClick={() => setBulkMode(null)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                className="h-10 rounded-md px-4 text-sm font-extrabold"
                disabled={bulkForm.formState.isSubmitting}
              >
                {bulkForm.formState.isSubmitting && (
                  <Spinner data-icon="inline-start" />
                )}
                {bulkMode === "ARCHIVE" ? "Bulk Archive" : "Bulk Restore"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Lifecycle History Dialog */}
      <Dialog
        open={Boolean(historyTarget)}
        onOpenChange={(open) => {
          if (!open) setHistoryTarget(null)
        }}
      >
        <DialogContent className="rounded-lg sm:max-w-xl">
          <DialogHeader>
            <DialogTitle className="font-display text-xl font-extrabold tracking-tight sm:text-2xl">
              Lifecycle History
            </DialogTitle>
            <DialogDescription className="text-sm font-semibold sm:text-base">
              {historyTarget?.title}
            </DialogDescription>
          </DialogHeader>
          <div className="flex max-h-96 flex-col gap-3 overflow-y-auto py-1">
            {historyQuery.isLoading ? (
              <Skeleton className="h-24 w-full rounded-md" />
            ) : (historyQuery.data ?? []).length === 0 ? (
              <EmptyState
                icon={<History aria-hidden="true" />}
                title="No transitions yet"
                description="No archive or restore transitions recorded yet."
                className="py-5"
              />
            ) : (
              (historyQuery.data ?? []).map((ev) => (
                <div
                  key={ev.id}
                  className="flex flex-col gap-1.5 rounded-lg border border-border bg-muted/35 p-4 text-sm"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Badge
                      variant={
                        ev.action === "RESTORED" ? "success" : "outline"
                      }
                      className={cn(
                        "gap-1.5 rounded-sm px-2.5 py-0.5 text-xs font-extrabold sm:text-sm",
                        ev.action !== "RESTORED" &&
                          "border-border bg-surface-elevated text-foreground"
                      )}
                    >
                      <CheckCircle2 className="size-3.5" aria-hidden="true" />
                      {ev.action}
                    </Badge>
                    <span className="text-sm font-bold text-muted-foreground tabular-nums">
                      {new Date(ev.createdAtMs).toLocaleString()}
                    </span>
                  </div>
                  <p className="text-base font-extrabold text-foreground">
                    {ev.fromStatus} → {ev.toStatus}
                    {ev.actorName ? ` · by ${ev.actorName}` : ""}
                  </p>
                  {ev.reason && (
                    <p className="text-sm font-semibold text-muted-foreground">
                      {ev.reason}
                    </p>
                  )}
                </div>
              ))
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
