"use client"

import { useMemo, useState } from "react"
import Link from "next/link"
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
import type { ContentStatus, ExamArchiveEventDto, ExamType } from "@/types/domain"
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
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { SearchInput } from "@/components/ui/search-input"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { StatCard } from "@/components/ui/stat-card"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Textarea } from "@/components/ui/textarea"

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

export function AdminArchivePanel() {
  const queryClient = useQueryClient()
  const [statusFilter, setStatusFilter] = useState<
    "ALL" | "ACTIVE" | "ARCHIVED" | "CONCLUDED"
  >("ALL")
  const [search, setSearch] = useState("")
  const debouncedSearch = useDebouncedValue(search, 250)

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())

  // Single archive modal state
  const [archiveTarget, setArchiveTarget] = useState<AdminArchiveItem | null>(
    null
  )
  const [archiveReason, setArchiveReason] = useState("")
  const [archiveYear, setArchiveYear] = useState(
    String(new Date().getFullYear())
  )
  const [archiveSession, setArchiveSession] = useState("")
  const [archiveBusy, setArchiveBusy] = useState(false)

  // Single restore modal state
  const [restoreTarget, setRestoreTarget] = useState<AdminArchiveItem | null>(
    null
  )
  const [restoreStatus, setRestoreStatus] = useState<"PUBLISHED" | "DRAFT">(
    "PUBLISHED"
  )
  const [restoreReason, setRestoreReason] = useState("")
  const [restoreBusy, setRestoreBusy] = useState(false)

  // Bulk dialog state
  const [bulkMode, setBulkMode] = useState<"ARCHIVE" | "RESTORE" | null>(null)
  const [bulkReason, setBulkReason] = useState("")
  const [bulkBusy, setBulkBusy] = useState(false)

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

  const selectedItems = useMemo(
    () => items.filter((i) => selectedIds.has(i.id)),
    [items, selectedIds]
  )
  const selectedArchivableCount = selectedItems.filter(
    (i) => i.status !== "ARCHIVED"
  ).length
  const selectedRestorableCount = selectedItems.filter(
    (i) => i.status === "ARCHIVED"
  ).length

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
    if (selectedIds.size === items.length && items.length > 0) {
      setSelectedIds(new Set())
    } else {
      setSelectedIds(new Set(items.map((i) => i.id)))
    }
  }

  const handleConfirmArchive = async () => {
    if (!archiveTarget) return
    setArchiveBusy(true)
    try {
      const target = archiveTarget
      const { data, message } = await api.post<{
        examId: string
        activeAttemptsInGrace: number
      }>(`/admin/archive/exams/${target.id}/archive`, {
        reason: archiveReason.trim() || "Archived for practice & historical review",
        archiveYear: archiveYear ? Number(archiveYear) : undefined,
        archiveSession: archiveSession.trim() || undefined,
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
      setArchiveReason("")
      setArchiveSession("")
      refreshAll()
    } catch (err) {
      toast.error(
        err instanceof ApiError ? err.message : "Failed to archive exam."
      )
    } finally {
      setArchiveBusy(false)
    }
  }

  const handleConfirmRestore = async () => {
    if (!restoreTarget) return
    setRestoreBusy(true)
    try {
      const target = restoreTarget
      const { message } = await api.post<{
        examId: string
        slugAdjusted: boolean
      }>(`/admin/archive/exams/${target.id}/restore`, {
        targetStatus: restoreStatus,
        reason: restoreReason.trim() || "Restored by administrator",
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
      setRestoreReason("")
      refreshAll()
    } catch (err) {
      toast.error(
        err instanceof ApiError ? err.message : "Failed to restore exam."
      )
    } finally {
      setRestoreBusy(false)
    }
  }

  const handleBulkConfirm = async () => {
    if (!bulkMode || selectedIds.size === 0) return
    setBulkBusy(true)
    try {
      const { message } = await api.post<{
        succeeded: number
        skipped: number
        failed: number
      }>("/admin/archive/exams/bulk", {
        action: bulkMode,
        examIds: Array.from(selectedIds),
        reason:
          bulkReason.trim() ||
          (bulkMode === "ARCHIVE"
            ? "Bulk archived via Admin Studio"
            : "Bulk restored via Admin Studio"),
        targetStatus: bulkMode === "RESTORE" ? "PUBLISHED" : undefined,
      })
      toast.success(message)
      setSelectedIds(new Set())
      setBulkMode(null)
      setBulkReason("")
      refreshAll()
    } catch (err) {
      toast.error(
        err instanceof ApiError ? err.message : "Bulk operation failed."
      )
    } finally {
      setBulkBusy(false)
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

  return (
    <div className="flex flex-col gap-6">
      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard
          label="Active Exams"
          value={summary.totalActive}
          icon={<PlayCircle className="size-5 text-primary" />}
        />
        <StatCard
          label="Archived Exams"
          value={summary.totalArchived}
          icon={<Archive className="size-5 text-primary" />}
        />
        <StatCard
          label="Concluded Live Ready"
          value={summary.concludedReadyCount}
          hint="Past endsAt window"
          icon={<Clock className="size-5 text-warning" />}
        />
        <StatCard
          label="Learner Bookmarks"
          value={summary.totalBookmarks}
          icon={<Bookmark className="size-5 text-success" />}
        />
      </div>

      {/* Management Table Card */}
      <Card>
        <CardHeader className="flex flex-col justify-between gap-4 xl:flex-row xl:items-center">
          <div className="flex flex-col gap-1">
            <CardTitle className="flex items-center gap-2">
              <Archive className="size-5 text-primary" />
              Exam Archive Lifecycle
            </CardTitle>
            <p className="text-sm text-muted-foreground">
              Archive concluded exams into practice mode, restore with automatic
              slug-conflict resolution, and audit every transition.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="gap-1.5 rounded-full"
                  disabled={autoRunning}
                >
                  {autoRunning ? (
                    <Spinner data-icon="inline-start" />
                  ) : (
                    <Sparkles className="size-4" data-icon="inline-start" />
                  )}
                  Auto-Archive Concluded ({summary.concludedReadyCount})
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>
                    Auto-archive concluded live exams?
                  </AlertDialogTitle>
                  <AlertDialogDescription>
                    Every live model test whose closing time has passed will be
                    moved to Archived Practice with snapshot statistics. Any
                    learner currently finishing an active attempt will still be
                    able to submit normally.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction
                    onClick={() => void handleRunAutoArchive()}
                  >
                    Run Auto-Archive
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>

            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="Refresh archive list"
              onClick={() => void archiveQuery.refetch()}
            >
              <RefreshCw className="size-4" />
            </Button>
          </div>
        </CardHeader>

        <CardContent className="flex flex-col gap-4">
          {/* Filters & Search */}
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { value: "ALL", label: "All" },
                  { value: "ACTIVE", label: "Active" },
                  { value: "ARCHIVED", label: "Archived" },
                  {
                    value: "CONCLUDED",
                    label: `Concluded (${summary.concludedReadyCount})`,
                  },
                ] as const
              ).map((tab) => (
                <Button
                  key={tab.value}
                  type="button"
                  size="sm"
                  variant={statusFilter === tab.value ? "default" : "outline"}
                  className="rounded-full"
                  onClick={() => {
                    setStatusFilter(tab.value)
                    setSelectedIds(new Set())
                  }}
                >
                  {tab.label}
                </Button>
              ))}
            </div>

            <SearchInput
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search exams or sessions..."
              containerClassName="w-full sm:w-72"
            />
          </div>

          {/* Bulk Selection Toolbar */}
          {selectedIds.size > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/30 bg-accent/60 px-4 py-2.5">
              <span className="text-sm font-bold text-foreground">
                {selectedIds.size} exam(s) selected
              </span>
              <div className="flex flex-wrap items-center gap-2">
                {selectedArchivableCount > 0 && (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => setBulkMode("ARCHIVE")}
                  >
                    <Archive className="size-3.5" data-icon="inline-start" />
                    Archive Selected ({selectedArchivableCount})
                  </Button>
                )}
                {selectedRestorableCount > 0 && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setBulkMode("RESTORE")}
                  >
                    <ArchiveRestore
                      className="size-3.5"
                      data-icon="inline-start"
                    />
                    Restore Selected ({selectedRestorableCount})
                  </Button>
                )}
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setSelectedIds(new Set())}
                >
                  Clear
                </Button>
              </div>
            </div>
          )}

          {/* Table */}
          {archiveQuery.isLoading ? (
            <div className="flex flex-col gap-2.5">
              <Skeleton className="h-12 w-full rounded-xl" />
              <Skeleton className="h-12 w-full rounded-xl" />
              <Skeleton className="h-12 w-full rounded-xl" />
            </div>
          ) : items.length === 0 ? (
            <div className="py-10 text-center text-sm text-muted-foreground">
              No exams match the current lifecycle filter.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-border/60">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-10">
                      <Checkbox
                        checked={
                          items.length > 0 && selectedIds.size === items.length
                        }
                        onCheckedChange={toggleSelectAll}
                        aria-label="Select all exams"
                      />
                    </TableHead>
                    <TableHead>Exam</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Session / Year</TableHead>
                    <TableHead>Stats</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((item) => (
                    <TableRow key={item.id}>
                      <TableCell>
                        <Checkbox
                          checked={selectedIds.has(item.id)}
                          onCheckedChange={() => toggleSelect(item.id)}
                          aria-label={`Select ${item.title}`}
                        />
                      </TableCell>
                      <TableCell className="max-w-xs">
                        <div className="flex flex-col gap-0.5">
                          <span className="truncate font-bold text-foreground">
                            {item.title}
                          </span>
                          <span className="text-xs text-muted-foreground">
                            {item.categoryName} · {item.questionCount} MCQs ·{" "}
                            {item.durationMin}m
                          </span>
                          {item.archiveReason && item.status === "ARCHIVED" && (
                            <span className="line-clamp-1 text-xs text-muted-foreground">
                              Reason: {item.archiveReason}
                            </span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-col gap-1">
                          <Badge
                            variant={
                              item.status === "ARCHIVED"
                                ? "secondary"
                                : "default"
                            }
                            className="w-fit rounded-full text-[11px]"
                          >
                            {item.status}
                          </Badge>
                          {item.isConcludedLive && (
                            <Badge
                              variant="outline"
                              className="w-fit rounded-full border-warning text-[10px] text-warning"
                            >
                              Concluded Live
                            </Badge>
                          )}
                          {item.activeInProgressCount > 0 && (
                            <span className="text-[11px] font-semibold text-primary">
                              {item.activeInProgressCount} in progress
                            </span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {item.archiveSession || item.archiveYear
                          ? [item.archiveSession, item.archiveYear]
                              .filter(Boolean)
                              .join(" · ")
                          : "—"}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        <div className="flex flex-col gap-0.5">
                          <span>{item.totalAttempts} attempts</span>
                          <span>
                            Avg {(item.avgScoreCenti / 100).toFixed(1)} · Top{" "}
                            {(item.topScoreCenti / 100).toFixed(1)}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`View lifecycle history for ${item.title}`}
                            onClick={() => setHistoryTarget(item)}
                          >
                            <History className="size-4" />
                          </Button>
                          <Button
                            asChild
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Open ${item.title}`}
                          >
                            <Link href={`/exams/${item.id}`}>
                              <ExternalLink className="size-4" />
                            </Link>
                          </Button>
                          {item.status === "ARCHIVED" ? (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="rounded-full"
                              onClick={() => {
                                setRestoreTarget(item)
                                setRestoreStatus("PUBLISHED")
                                setRestoreReason("")
                              }}
                            >
                              <ArchiveRestore
                                className="size-3.5"
                                data-icon="inline-start"
                              />
                              Restore
                            </Button>
                          ) : (
                            <Button
                              type="button"
                              size="sm"
                              variant="secondary"
                              className="rounded-full"
                              onClick={() => {
                                setArchiveTarget(item)
                                setArchiveReason("")
                                setArchiveYear(
                                  String(
                                    item.archiveYear ??
                                      new Date().getFullYear()
                                  )
                                )
                                setArchiveSession(item.archiveSession ?? "")
                              }}
                            >
                              <Archive
                                className="size-3.5"
                                data-icon="inline-start"
                              />
                              Archive
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Archive Single Exam Confirmation Dialog */}
      <Dialog
        open={Boolean(archiveTarget)}
        onOpenChange={(open) => {
          if (!open) setArchiveTarget(null)
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Archive Exam</DialogTitle>
            <DialogDescription>
              Move <strong>{archiveTarget?.title}</strong> into the Learner
              Archive Explorer for unranked practice while preserving all
              historical leaderboards and scores.
            </DialogDescription>
          </DialogHeader>
          <FieldGroup className="gap-4 py-2">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field>
                <FieldLabel htmlFor="archive-year-input">
                  Archive Year
                </FieldLabel>
                <Input
                  id="archive-year-input"
                  type="number"
                  min={1990}
                  max={2100}
                  value={archiveYear}
                  onChange={(e) => setArchiveYear(e.target.value)}
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="archive-session-input">
                  Session / Batch Label
                </FieldLabel>
                <Input
                  id="archive-session-input"
                  placeholder="e.g. 47th BCS Batch"
                  value={archiveSession}
                  onChange={(e) => setArchiveSession(e.target.value)}
                />
              </Field>
            </div>
            <Field>
              <FieldLabel htmlFor="archive-reason-input">
                Archive Reason
              </FieldLabel>
              <Textarea
                id="archive-reason-input"
                placeholder="e.g. Live exam concluded; moved to practice archive"
                value={archiveReason}
                onChange={(e) => setArchiveReason(e.target.value)}
                rows={3}
              />
            </Field>
            {archiveTarget && archiveTarget.activeInProgressCount > 0 && (
              <p className="rounded-xl bg-accent/60 p-3 text-xs font-medium text-foreground">
                Note: {archiveTarget.activeInProgressCount} learner(s) are
                currently taking this exam. Archiving now will NOT interrupt
                their active submission.
              </p>
            )}
          </FieldGroup>
          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              onClick={() => setArchiveTarget(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={archiveBusy}
              onClick={() => void handleConfirmArchive()}
            >
              {archiveBusy && <Spinner data-icon="inline-start" />}
              Confirm Archive
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Restore Single Exam Dialog */}
      <Dialog
        open={Boolean(restoreTarget)}
        onOpenChange={(open) => {
          if (!open) setRestoreTarget(null)
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Restore Archived Exam</DialogTitle>
            <DialogDescription>
              Restore <strong>{restoreTarget?.title}</strong> back to active
              catalog status. Any slug conflict is resolved automatically.
            </DialogDescription>
          </DialogHeader>
          <FieldGroup className="gap-4 py-2">
            <Field>
              <FieldLabel htmlFor="restore-status-select">
                Target Status
              </FieldLabel>
              <select
                id="restore-status-select"
                value={restoreStatus}
                onChange={(e) =>
                  setRestoreStatus(e.target.value as "PUBLISHED" | "DRAFT")
                }
                className="h-10 w-full rounded-xl border border-border bg-background px-3 text-sm font-medium text-foreground"
              >
                <option value="PUBLISHED">Published (Visible to Learners)</option>
                <option value="DRAFT">Draft (Hidden from Learners)</option>
              </select>
            </Field>
            <Field>
              <FieldLabel htmlFor="restore-reason-input">
                Restoration Note (Optional)
              </FieldLabel>
              <Input
                id="restore-reason-input"
                placeholder="Reason for restoring..."
                value={restoreReason}
                onChange={(e) => setRestoreReason(e.target.value)}
              />
            </Field>
          </FieldGroup>
          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              onClick={() => setRestoreTarget(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={restoreBusy}
              onClick={() => void handleConfirmRestore()}
            >
              {restoreBusy && <Spinner data-icon="inline-start" />}
              Restore Exam
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Bulk Archive / Restore Dialog */}
      <Dialog
        open={Boolean(bulkMode)}
        onOpenChange={(open) => {
          if (!open) setBulkMode(null)
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {bulkMode === "ARCHIVE"
                ? `Archive ${selectedIds.size} Selected Exam(s)?`
                : `Restore ${selectedIds.size} Selected Exam(s)?`}
            </DialogTitle>
            <DialogDescription>
              Every transition will be recorded in the archive lifecycle history
              and security audit trail.
            </DialogDescription>
          </DialogHeader>
          <Field className="py-2">
            <FieldLabel htmlFor="bulk-reason-input">
              Audit Reason (Optional)
            </FieldLabel>
            <Textarea
              id="bulk-reason-input"
              placeholder="Document why these exams are transitioning..."
              value={bulkReason}
              onChange={(e) => setBulkReason(e.target.value)}
              rows={3}
            />
          </Field>
          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              onClick={() => setBulkMode(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={bulkBusy}
              onClick={() => void handleBulkConfirm()}
            >
              {bulkBusy && <Spinner data-icon="inline-start" />}
              {bulkMode === "ARCHIVE" ? "Bulk Archive" : "Bulk Restore"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Lifecycle History Dialog */}
      <Dialog
        open={Boolean(historyTarget)}
        onOpenChange={(open) => {
          if (!open) setHistoryTarget(null)
        }}
      >
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>Lifecycle History</DialogTitle>
            <DialogDescription>{historyTarget?.title}</DialogDescription>
          </DialogHeader>
          <div className="flex max-h-[60vh] flex-col gap-3 overflow-y-auto py-2">
            {historyQuery.isLoading ? (
              <Skeleton className="h-20 w-full rounded-xl" />
            ) : (historyQuery.data ?? []).length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                No archive or restore transitions recorded yet.
              </p>
            ) : (
              (historyQuery.data ?? []).map((ev) => (
                <div
                  key={ev.id}
                  className="flex flex-col gap-1 rounded-xl border border-border/60 bg-muted/30 p-3.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <Badge
                      variant={
                        ev.action === "RESTORED" ? "default" : "secondary"
                      }
                      className="gap-1 rounded-full text-[11px]"
                    >
                      <CheckCircle2 className="size-3" />
                      {ev.action}
                    </Badge>
                    <span className="text-muted-foreground">
                      {new Date(ev.createdAtMs).toLocaleString()}
                    </span>
                  </div>
                  <p className="font-semibold text-foreground">
                    {ev.fromStatus} → {ev.toStatus}
                    {ev.actorName ? ` · by ${ev.actorName}` : ""}
                  </p>
                  {ev.reason && (
                    <p className="text-muted-foreground">{ev.reason}</p>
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
