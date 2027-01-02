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
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ClipboardList,
  FilterX,
  Layers,
  MoreHorizontal,
  Plus,
  RotateCcw,
  Target,
  Trash2,
} from "lucide-react"
import { toast } from "sonner"
import api from "@/lib/api"
import { queryKeys } from "@/lib/query-client"
import type { Exam } from "@/types/domain"
import type {
  PreparationItem,
  PreparationListResponse,
} from "@/types/preparation"
import { useDebouncedValue } from "@/hooks/use-debounced-value"
import { useResettablePage } from "@/hooks/use-resettable-page"
import { cn } from "@/lib/utils"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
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
  REVIEW: { label: "প্রশ্নের সেট", action: "রিভিউ করুন", icon: Layers },
} as const

const VALID_KINDS = new Set(["ALL", "STUDY", "EXAM", "PRACTICE", "REVIEW"])
const VALID_STATUSES = new Set(["active", "completed", "all"])

function errorMessage(error: unknown) {
  return error instanceof Error
    ? error.message
    : "কাজটি করা যায়নি। আবার চেষ্টা করুন।"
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

  const [kind, setKindState] = useState(urlKind)
  const [status, setStatusState] = useState(urlStatus)
  const [search, setSearch] = useState(() =>
    (searchParams?.get("q") ?? "").trim()
  )
  const debouncedSearch = useDebouncedValue(search.trim(), 260)
  const [adding, setAdding] = useState(false)
  const [page, setPage] = useResettablePage(
    `${kind}:${status}:${debouncedSearch}`
  )
  const [launchingId, setLaunchingId] = useState<string | null>(null)
  const launchLock = useRef(false)

  const syncUrl = useCallback(
    (next: { kind?: string; status?: string; q?: string }) => {
      if (!pathname) return
      const targetKind = next.kind ?? kind
      const targetStatus = next.status ?? status
      const targetQ = next.q !== undefined ? next.q : search.trim()
      const params = new URLSearchParams()
      if (targetKind !== "ALL") params.set("kind", targetKind)
      if (targetStatus !== "active") params.set("status", targetStatus)
      if (targetQ) params.set("q", targetQ)
      const qs = params.toString()
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false })
    },
    [kind, pathname, router, search, status]
  )

  const setKind = (nextKind: string) => {
    setKindState(nextKind)
    syncUrl({ kind: nextKind })
  }

  const setStatus = (nextStatus: string) => {
    setStatusState(nextStatus)
    syncUrl({ status: nextStatus })
  }

  const list = useQuery({
    queryKey: queryKeys.preparation.list({
      kind,
      status,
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
    mutationFn: ({ id, completed }: { id: string; completed: boolean }) =>
      api.patch(`/preparation/${id}`, { completed }),
    onSuccess: refresh,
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

  const launchPractice = async (item: PreparationItem) => {
    if (launchLock.current || item.available === false) return
    launchLock.current = true
    setLaunchingId(item.id)
    try {
      const result = await api.post<{ exam: Exam }>("/exams", {
        mode: "CUSTOM_PRACTICE",
        subjectId: item.subjectId,
        topicId: item.topicId,
        maxQuestions: item.questionCount,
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
    setSearch("")
    syncUrl({ kind: "ALL", status: "active", q: "" })
  }

  const hasFiltersActive =
    kind !== "ALL" || status !== "active" || Boolean(debouncedSearch)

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
            পড়া, পরীক্ষা ও অনুশীলন—আপনার নিজের তালিকা।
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
            placeholder="বিষয়, পরীক্ষা বা সেট খুঁজুন…"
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
              : "যে বিষয় পড়বেন, পরীক্ষা দেবেন বা প্রশ্নের সেট রিভিউ করবেন—যোগ করুন।"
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
              const busy =
                (update.isPending && update.variables?.id === item.id) ||
                (remove.isPending && remove.variables === item.id)

              return (
                <li
                  key={item.id}
                  className="flex flex-wrap items-center gap-x-3 gap-y-3 p-4 sm:gap-x-4 sm:p-5"
                >
                  <Checkbox
                    checked={item.completed}
                    disabled={busy || unavailable}
                    onCheckedChange={(checked) =>
                      update.mutate({ id: item.id, completed: checked === true })
                    }
                    aria-label={`${item.completed ? "আবার বাকি রাখুন" : "সম্পন্ন চিহ্নিত করুন"}: ${item.title}`}
                    className="size-5 rounded-md"
                  />

                  <div className="min-w-0 flex-1">
                    <div className="mb-1 flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-primary">
                        <Icon className="size-3.5" aria-hidden="true" />
                        {details.label}
                      </span>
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
                    {item.subtitle && (
                      <p className="mt-1 text-sm font-medium text-muted-foreground">
                        {item.subtitle}
                      </p>
                    )}
                  </div>

                  <div className="flex w-full items-center justify-end gap-2 pl-8 sm:w-auto sm:pl-0">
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
                    ) : item.kind === "PRACTICE" ? (
                      <Button
                        disabled={launchingId !== null || busy}
                        onClick={() => void launchPractice(item)}
                        variant="outline"
                        className="min-h-11 flex-1 rounded-lg font-bold sm:flex-none"
                      >
                        {launchingId === item.id ? (
                          <Spinner data-icon="inline-start" />
                        ) : (
                          <Target
                            data-icon="inline-start"
                            aria-hidden="true"
                          />
                        )}
                        {details.action}
                      </Button>
                    ) : (
                      <Button
                        asChild
                        variant="outline"
                        className="min-h-11 flex-1 rounded-lg font-bold sm:flex-none"
                      >
                        <Link href={item.href}>
                          {details.action}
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
                            className="size-11 rounded-lg"
                          >
                            <MoreHorizontal aria-hidden="true" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem
                            onSelect={() =>
                              update.mutate({
                                id: item.id,
                                completed: !item.completed,
                              })
                            }
                          >
                            <RotateCcw aria-hidden="true" />
                            {item.completed
                              ? "আবার বাকি রাখুন"
                              : "সম্পন্ন করুন"}
                          </DropdownMenuItem>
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

      <AddPreparationDialog
        open={adding}
        onOpenChange={setAdding}
        onSaved={() => {
          setStatusState("active")
          setKindState("ALL")
          setSearch("")
          setPage(1)
          syncUrl({ kind: "ALL", status: "active", q: "" })
        }}
      />
    </div>
  )
}
