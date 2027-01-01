"use client"

import {
  CARD_SURFACE_CLASS,
  CARD_INTERACTIVE_CLASS,
} from "@/components/ui/card-styles"
import { useEffect, useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { toast } from "sonner"
import api, { ApiError } from "@/lib/api"
import { queryKeys } from "@/lib/query-client"
import { cn } from "@/lib/utils"
import {
  isSavedOffline,
  listOfflinePacks,
  removeOfflinePack,
  saveOfflinePack,
  type OfflinePackItem,
} from "@/lib/offline-cache"
import { PrintableOmrDialog } from "@/components/platform/question-tools"
import { useWorkspaceCategory } from "@/components/platform/workspace-category-context"
import { SafeRichText } from "@/components/ui/safe-rich-text"
import type {
  KnowledgeEntryDto,
  KnowledgeEntryKind,
  StudyResourceDto,
  StudyResourceKind,
} from "@/types/domain"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { EmptyState } from "@/components/ui/empty-state"
import {
  FilterSearchInput,
  FilterSegmentGroup,
  FilterToolbar,
  type FilterSegmentOption,
} from "@/components/ui/filter-toolbar"
import { Skeleton } from "@/components/ui/skeleton"
import {
  BookOpen,
  CheckCircle2,
  CloudDownload,
  CloudOff,
  ExternalLink,
  FileText,
  Layers,
  Newspaper,
  Pin,
  Printer,
  ShieldAlert,
  Sparkles,
  Trash2,
} from "lucide-react"

/* -------------------------------------------------------------------------- */
/* 1. PDF Lecture Sheets, Syllabus & Printable OMR Panel                      */
/* -------------------------------------------------------------------------- */

const RESOURCE_KIND_LABELS: Record<StudyResourceKind, string> = {
  PDF_LECTURE: "PDF Lecture",
  SYLLABUS: "Syllabus",
  OMR_SHEET: "OMR Sheet",
  STUDY_NOTE: "Study Note",
}

const RESOURCE_VISUAL_META: Record<
  StudyResourceKind,
  {
    icon: typeof FileText
    badgeVariant: "accent" | "success" | "warning" | "secondary"
    chartVar: string
    iconClass: string
  }
> = {
  PDF_LECTURE: {
    icon: FileText,
    badgeVariant: "accent",
    chartVar: "var(--chart-1)",
    iconClass: "text-accent-text",
  },
  SYLLABUS: {
    icon: Layers,
    badgeVariant: "success",
    chartVar: "var(--chart-2)",
    iconClass: "text-success",
  },
  OMR_SHEET: {
    icon: Printer,
    badgeVariant: "warning",
    chartVar: "var(--chart-3)",
    iconClass: "text-warning",
  },
  STUDY_NOTE: {
    icon: BookOpen,
    badgeVariant: "secondary",
    chartVar: "var(--chart-4)",
    iconClass: "text-success",
  },
}

function isSafeExternalHttpUrl(url: string | null | undefined): boolean {
  if (!url) return false
  try {
    const parsed = new URL(url)
    return parsed.protocol === "https:" || parsed.protocol === "http:"
  } catch {
    return false
  }
}

export function StudyResourcesPanel({
  examIdFilter,
}: {
  examIdFilter?: string
}) {
  const { selectedCode } = useWorkspaceCategory()
  const [kind, setKind] = useState<StudyResourceKind | "ALL">("ALL")
  const [search, setSearch] = useState("")
  const [activeResource, setActiveResource] = useState<StudyResourceDto | null>(
    null
  )
  const [omrOpen, setOmrOpen] = useState(false)
  const [offlineTick, setOfflineTick] = useState(0)

  const query = useQuery({
    queryKey: queryKeys.studyResources.list({
      kind,
      category: selectedCode,
      examId: examIdFilter ?? "ALL",
      q: search.trim(),
    }),
    queryFn: async ({ signal }) => {
      const params = new URLSearchParams()
      if (kind !== "ALL") params.set("kind", kind)
      if (selectedCode && selectedCode !== "ALL") {
        params.set("category", selectedCode)
      }
      if (examIdFilter && examIdFilter !== "ALL") {
        params.set("examId", examIdFilter)
      }
      if (search.trim()) params.set("q", search.trim())
      const qs = params.toString()
      const res = await api.get<{ resources: StudyResourceDto[] }>(
        qs ? `/study-resources?${qs}` : "/study-resources",
        { signal }
      )
      return res.data.resources ?? []
    },
  })

  const resources = query.data ?? []

  const kindOptions: FilterSegmentOption[] = [
    { value: "ALL", label: "All" },
    { value: "PDF_LECTURE", label: "PDFs" },
    { value: "SYLLABUS", label: "Syllabus" },
    { value: "OMR_SHEET", label: "OMR" },
    { value: "STUDY_NOTE", label: "Notes" },
  ]

  const toggleOffline = (res: StudyResourceDto) => {
    if (res.isLocked) {
      toast.error("এই প্রিমিয়াম শিটটি সেভ করতে Pro/Ultimate প্ল্যান প্রয়োজন।")
      return
    }
    const key = `resource:${res.id}`
    if (isSavedOffline(key)) {
      removeOfflinePack(key)
      toast.success("অফলাইন সেভ থেকে সরানো হয়েছে।")
    } else {
      const ok = saveOfflinePack({
        id: key,
        kind: "STUDY_RESOURCE",
        title: res.title,
        subtitle: res.description ?? RESOURCE_KIND_LABELS[res.kind],
        payload: res,
      })
      if (ok) {
        toast.success("অফলাইন পড়ার জন্য সেভ হয়েছে!")
      } else {
        toast.error("ব্রাউজার স্টোরেজ পূর্ণ বা সীমাবদ্ধ — অফলাইন সেভ করা যায়নি।")
      }
    }
    setOfflineTick((t) => t + 1)
  }

  return (
    <div className="flex flex-col gap-4" data-offline-tick={offlineTick}>
      <FilterToolbar aria-label="Filter PDFs and syllabus">
        <FilterSegmentGroup
          value={kind}
          onValueChange={(v) => setKind(v as StudyResourceKind | "ALL")}
          options={kindOptions}
          ariaLabel="Filter resource type"
          className="[&_[data-slot=toggle-group-item]]:min-h-11"
        />
        <div className="flex flex-1 flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-end">
          <FilterSearchInput
            value={search}
            onChange={setSearch}
            placeholder="PDF, সিলেবাস বা OMR খুঁজুন..."
            ariaLabel="Search study resources"
            className="h-12 rounded-xl"
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setOmrOpen(true)}
            className="h-11 rounded-xl font-bold"
          >
            <Printer data-icon="inline-start" aria-hidden="true" />
            Print OMR
          </Button>
        </div>
      </FilterToolbar>

      {query.isLoading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          <Skeleton className="h-48 rounded-[20px]" />
          <Skeleton className="h-48 rounded-[20px]" />
          <Skeleton className="h-48 rounded-[20px]" />
        </div>
      ) : query.isError ? (
        <EmptyState
          className={cn(CARD_SURFACE_CLASS, "border-dashed")}
          icon={<FileText aria-hidden="true" />}
          title={
            query.error instanceof ApiError &&
            query.error.code === "LIVE_EXAM_IN_PROGRESS"
              ? "লাইভ পরীক্ষা চলমান"
              : "PDF ও স্টাডি ম্যাটেরিয়াল লোড করা যায়নি"
          }
          description={
            query.error instanceof ApiError
              ? query.error.message
              : "নেটওয়ার্ক চেক করে আবার চেষ্টা করুন।"
          }
          action={
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void query.refetch()}
              className="min-h-11 rounded-xl font-bold"
            >
              আবার চেষ্টা করুন
            </Button>
          }
        />
      ) : resources.length === 0 ? (
        <EmptyState
          className={cn(CARD_SURFACE_CLASS, "border-dashed")}
          icon={<FileText aria-hidden="true" />}
          title="কোনো PDF বা স্টাডি ম্যাটেরিয়াল পাওয়া যায়নি"
          description="ফিল্টার পরিবর্তন করে আবার চেষ্টা করুন।"
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {resources.map((res) => {
            const saved = isSavedOffline(`resource:${res.id}`)
            const visual = RESOURCE_VISUAL_META[res.kind]
            const Icon = visual.icon
            return (
              <article
                key={res.id}
                className={cn(
                  CARD_SURFACE_CLASS,
                  CARD_INTERACTIVE_CLASS,
                  "flex min-w-0 flex-col justify-between gap-4 p-5"
                )}
              >
                <div className="flex flex-col gap-3">
                  <div className="flex items-start justify-between gap-3">
                    <span
                      className={cn(
                        "flex size-10 shrink-0 items-center justify-center rounded-xl",
                        visual.iconClass
                      )}
                      style={{
                        backgroundColor: `color-mix(in oklch, ${visual.chartVar} 14%, transparent)`,
                      }}
                    >
                      <Icon className="size-5" aria-hidden="true" />
                    </span>
                    <div className="flex flex-wrap items-center justify-end gap-1.5">
                      <Badge variant={visual.badgeVariant}>
                        {RESOURCE_KIND_LABELS[res.kind]}
                      </Badge>
                      {res.isFree && <Badge variant="success">Free</Badge>}
                    </div>
                  </div>

                  <div className="flex flex-col gap-1">
                    <h3 className="line-clamp-2 font-display text-lg leading-snug font-extrabold text-foreground">
                      {res.title}
                    </h3>
                    <p className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs font-medium text-muted-foreground tabular-nums">
                      <span>
                        {res.pageCount} {res.pageCount === 1 ? "page" : "pages"}
                      </span>
                      {res.categoryName && <span>{res.categoryName}</span>}
                    </p>
                  </div>
                </div>

                <div className="mt-auto border-t border-border/60 pt-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      className={cn(
                        "text-xs font-bold",
                        res.isLocked
                          ? "text-warning"
                          : saved
                            ? "text-success"
                            : "text-muted-foreground"
                      )}
                    >
                      {res.isLocked
                        ? "Pro Required"
                        : saved
                          ? "Offline Ready"
                          : "Available"}
                    </span>

                    <div className="flex flex-wrap items-center gap-2">
                      {!res.isLocked && (
                        <Button
                          type="button"
                          variant="outline"
                          size="icon-sm"
                          aria-label={
                            saved
                              ? `Remove ${res.title} from offline`
                              : `Save ${res.title} offline`
                          }
                          onClick={() => toggleOffline(res)}
                          className={cn(
                            "size-11 rounded-xl",
                            saved &&
                              "border-success/30 bg-success-subtle text-success hover:bg-success-subtle/80 hover:text-success"
                          )}
                        >
                          {saved ? (
                            <CheckCircle2 aria-hidden="true" />
                          ) : (
                            <CloudDownload aria-hidden="true" />
                          )}
                        </Button>
                      )}

                      {res.isLocked ? (
                        <Button
                          asChild
                          size="sm"
                          className="h-11 rounded-xl px-4 text-sm font-extrabold"
                        >
                          <a href="/plans">Unlock</a>
                        </Button>
                      ) : res.kind === "OMR_SHEET" ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setOmrOpen(true)}
                          className="h-11 rounded-xl px-4 text-sm font-extrabold"
                        >
                          Open
                        </Button>
                      ) : !res.contentMd &&
                        isSafeExternalHttpUrl(res.fileUrl) ? (
                        <Button
                          asChild
                          className="h-11 rounded-xl px-4 text-sm font-extrabold"
                        >
                          <a
                            href={res.fileUrl!}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            Open PDF{" "}
                            <ExternalLink
                              data-icon="inline-end"
                              aria-hidden="true"
                            />
                          </a>
                        </Button>
                      ) : (
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => setActiveResource(res)}
                          className="h-11 rounded-xl px-4 text-sm font-extrabold"
                        >
                          Read Now
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      )}

      {/* Study Resource Reader Dialog */}
      <Dialog
        open={Boolean(activeResource)}
        onOpenChange={(open) => {
          if (!open) setActiveResource(null)
        }}
      >
        <DialogContent className="max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-2xl overflow-y-auto rounded-[20px] border border-border bg-surface-elevated p-4 sm:max-w-2xl sm:p-6 [&_[data-slot=dialog-close]]:size-11">
          <DialogHeader>
            <DialogTitle className="font-display text-xl font-extrabold">
              {activeResource?.title}
            </DialogTitle>
            {activeResource?.description && (
              <DialogDescription className="text-sm font-medium">
                {activeResource.description}
              </DialogDescription>
            )}
          </DialogHeader>
          {activeResource && isSafeExternalHttpUrl(activeResource.fileUrl) && (
            <Button
              asChild
              variant="outline"
              className="h-11 w-fit rounded-xl font-bold"
            >
              <a
                href={activeResource.fileUrl!}
                target="_blank"
                rel="noopener noreferrer"
              >
                Open PDF{" "}
                <ExternalLink data-icon="inline-end" aria-hidden="true" />
              </a>
            </Button>
          )}
          <div className="prose prose-sm dark:prose-invert max-w-none rounded-xl border border-border bg-muted/30 p-4 text-sm leading-relaxed text-foreground">
            {activeResource?.contentMd ? (
              <SafeRichText as="div" content={activeResource.contentMd} />
            ) : (
              <p>এই ডকুমেন্টটি এক্সটার্নাল PDF লিংক থেকে ওপেন করুন।</p>
            )}
          </div>
        </DialogContent>
      </Dialog>

      <PrintableOmrDialog open={omrOpen} onOpenChange={setOmrOpen} />
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/* 2. Knowledge Hub: Dynamic Info + Current Affairs + তথ্যকল্পদ্রুম + সংশোধনী   */
/* -------------------------------------------------------------------------- */

const KNOWLEDGE_META: Record<
  KnowledgeEntryKind,
  {
    label: string
    badgeVariant: "accent" | "success" | "warning" | "secondary"
    icon: typeof Sparkles
    chartVar: string
    iconClass: string
  }
> = {
  DYNAMIC_INFO: {
    label: "Dynamic Info",
    badgeVariant: "accent",
    icon: Sparkles,
    chartVar: "var(--chart-1)",
    iconClass: "text-accent-text",
  },
  CURRENT_AFFAIRS: {
    label: "সাম্প্রতিক সমাচার",
    badgeVariant: "success",
    icon: Newspaper,
    chartVar: "var(--chart-2)",
    iconClass: "text-success",
  },
  ENCYCLOPEDIA: {
    label: "তথ্যকল্পদ্রুম",
    badgeVariant: "secondary",
    icon: BookOpen,
    chartVar: "var(--chart-4)",
    iconClass: "text-success",
  },
  CORRECTION: {
    label: "সংশোধনী পোস্ট",
    badgeVariant: "warning",
    icon: ShieldAlert,
    chartVar: "var(--chart-3)",
    iconClass: "text-warning",
  },
}

export function KnowledgeHubPanel() {
  const [kind, setKind] = useState<KnowledgeEntryKind | "ALL">("ALL")
  const [search, setSearch] = useState("")

  const query = useQuery({
    queryKey: queryKeys.knowledge.list({ kind, q: search.trim() }),
    queryFn: async ({ signal }) => {
      const params = new URLSearchParams()
      if (kind !== "ALL") params.set("kind", kind)
      if (search.trim()) params.set("q", search.trim())
      const qs = params.toString()
      const res = await api.get<{ entries: KnowledgeEntryDto[] }>(
        qs ? `/knowledge?${qs}` : "/knowledge",
        { signal }
      )
      return res.data.entries ?? []
    },
  })

  const entries = query.data ?? []

  const kindOptions: FilterSegmentOption[] = [
    { value: "ALL", label: "সব" },
    { value: "DYNAMIC_INFO", label: "Dynamic Info" },
    { value: "CURRENT_AFFAIRS", label: "সাম্প্রতিক" },
    { value: "ENCYCLOPEDIA", label: "তথ্যকল্পদ্রুম" },
    { value: "CORRECTION", label: "সংশোধনী" },
  ]

  return (
    <div className="flex flex-col gap-4">
      <FilterToolbar aria-label="Filter knowledge updates">
        <FilterSegmentGroup
          value={kind}
          onValueChange={(v) => setKind(v as KnowledgeEntryKind | "ALL")}
          options={kindOptions}
          ariaLabel="Filter knowledge category"
          className="[&_[data-slot=toggle-group-item]]:min-h-11"
        />
        <FilterSearchInput
          value={search}
          onChange={setSearch}
          placeholder="ডাইনামিক তথ্য, সাম্প্রতিক বা সংশোধনী খুঁজুন..."
          ariaLabel="Search knowledge hub"
          className="h-12 rounded-xl"
        />
      </FilterToolbar>

      {query.isLoading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          <Skeleton className="h-52 rounded-[20px]" />
          <Skeleton className="h-52 rounded-[20px]" />
          <Skeleton className="h-52 rounded-[20px]" />
        </div>
      ) : query.isError ? (
        <EmptyState
          className={cn(CARD_SURFACE_CLASS, "border-dashed")}
          icon={<Newspaper aria-hidden="true" />}
          title={
            query.error instanceof ApiError &&
            query.error.code === "LIVE_EXAM_IN_PROGRESS"
              ? "লাইভ পরীক্ষা চলমান"
              : "আপডেট লোড করা যায়নি"
          }
          description={
            query.error instanceof ApiError
              ? query.error.message
              : "নেটওয়ার্ক চেক করে আবার চেষ্টা করুন।"
          }
          action={
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void query.refetch()}
              className="min-h-11 rounded-xl font-bold"
            >
              আবার চেষ্টা করুন
            </Button>
          }
        />
      ) : entries.length === 0 ? (
        <EmptyState
          className={cn(CARD_SURFACE_CLASS, "border-dashed")}
          icon={<Newspaper aria-hidden="true" />}
          title="কোনো আপডেট পাওয়া যায়নি"
          description="অন্য ট্যাব বা কিওয়ার্ড দিয়ে খুঁজে দেখুন।"
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {entries.map((entry) => {
            const meta = KNOWLEDGE_META[entry.kind]
            const Icon = meta.icon
            return (
              <article
                key={entry.id}
                className={cn(
                  CARD_SURFACE_CLASS,
                  "flex min-w-0 flex-col gap-3.5 p-5"
                )}
              >
                <div className="flex items-start justify-between gap-3">
                  <span
                    className={cn(
                      "flex size-10 shrink-0 items-center justify-center rounded-xl",
                      meta.iconClass
                    )}
                    style={{
                      backgroundColor: `color-mix(in oklch, ${meta.chartVar} 14%, transparent)`,
                    }}
                  >
                    <Icon className="size-5" aria-hidden="true" />
                  </span>
                  <div className="flex flex-wrap items-center justify-end gap-1.5">
                    <Badge variant={meta.badgeVariant}>{meta.label}</Badge>
                    {entry.isPinned && (
                      <Badge variant="outline">
                        <Pin className="size-3" aria-hidden="true" />
                        Pinned
                      </Badge>
                    )}
                  </div>
                </div>

                <div className="flex flex-col gap-1">
                  <h3 className="font-display text-lg leading-snug font-extrabold text-foreground">
                    {entry.title}
                  </h3>
                  {entry.summary && (
                    <p className="text-xs font-medium text-muted-foreground">
                      {entry.summary}
                    </p>
                  )}
                </div>

                <details className="rounded-xl border border-border/60 bg-muted/35">
                  <summary className="min-h-11 cursor-pointer rounded-xl px-3 py-3 text-sm font-extrabold text-accent-text focus-visible:outline-2 focus-visible:outline-ring">
                    Read update
                  </summary>
                  <div className="border-t border-border/60 p-3.5 text-sm leading-relaxed whitespace-pre-line text-foreground">
                    <SafeRichText as="div" content={entry.content} />
                  </div>
                </details>

                <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-1 text-xs font-medium text-muted-foreground tabular-nums">
                  <span>{entry.subjectName ?? "General Knowledge"}</span>
                  <span>
                    Updated{" "}
                    {new Date(
                      entry.verifiedAtMs ?? entry.createdAtMs
                    ).toLocaleDateString("en-GB", {
                      day: "2-digit",
                      month: "short",
                      year: "numeric",
                    })}
                  </span>
                </div>
              </article>
            )
          })}
        </div>
      )}
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/* 3. Offline Saved Packs Viewer                                              */
/* -------------------------------------------------------------------------- */

export function OfflinePacksPanel() {
  const [packs, setPacks] = useState<OfflinePackItem[]>([])
  const [activePack, setActivePack] = useState<OfflinePackItem | null>(null)

  useEffect(() => {
    const load = () => setPacks(listOfflinePacks())
    load()
    window.addEventListener("vittimul:offline-updated", load)
    return () => window.removeEventListener("vittimul:offline-updated", load)
  }, [])

  if (packs.length === 0) {
    return (
      <EmptyState
        className={cn(CARD_SURFACE_CLASS, "border-dashed")}
        icon={<CloudOff aria-hidden="true" />}
        title="অফলাইন সেকশন এখনো খালি"
        description="PDF, সিলেবাস বা কোয়েশ্চেন ব্যাংক পেপার থেকে 'Save Offline' চাপলে ইন্টারনেট ছাড়াই এখান থেকে পড়তে পারবেন।"
      />
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {packs.map((pack) => (
          <article
            key={pack.id}
            className={cn(
              CARD_SURFACE_CLASS,
              CARD_INTERACTIVE_CLASS,
              "flex min-w-0 flex-col justify-between gap-4 p-5"
            )}
          >
            <div className="flex flex-col gap-3">
              <div className="flex items-start justify-between gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-success-subtle text-success">
                  <CloudDownload className="size-5" aria-hidden="true" />
                </span>
                <Badge variant="success">Offline Ready</Badge>
              </div>
              <div className="flex flex-col gap-1">
                <h3 className="line-clamp-2 font-display text-lg leading-snug font-extrabold text-foreground">
                  {pack.title}
                </h3>
                <p className="truncate text-xs font-medium text-muted-foreground tabular-nums">
                  Saved {new Date(pack.savedAtMs).toLocaleDateString("en-GB")}
                </p>
              </div>
              {pack.subtitle && (
                <p className="line-clamp-2 text-xs font-medium text-muted-foreground">
                  {pack.subtitle}
                </p>
              )}
            </div>

            <div className="mt-auto flex items-center gap-2 pt-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setActivePack(pack)}
                className="h-11 flex-1 rounded-xl font-extrabold"
              >
                <BookOpen data-icon="inline-start" aria-hidden="true" />
                Open
              </Button>
              <Button
                type="button"
                variant="outline"
                size="icon-sm"
                aria-label={`Remove ${pack.title} from offline`}
                onClick={() => {
                  removeOfflinePack(pack.id)
                  setPacks(listOfflinePacks())
                  toast.success("অফলাইন প্যাক মুছে ফেলা হয়েছে।")
                }}
                className="size-11 rounded-xl text-muted-foreground hover:text-destructive-text"
              >
                <Trash2 aria-hidden="true" />
              </Button>
            </div>
          </article>
        ))}
      </div>

      <Dialog
        open={Boolean(activePack)}
        onOpenChange={(open) => {
          if (!open) setActivePack(null)
        }}
      >
        <DialogContent className="max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-2xl overflow-y-auto rounded-[20px] border border-border bg-surface-elevated p-4 sm:max-w-2xl sm:p-6 [&_[data-slot=dialog-close]]:size-11">
          <DialogHeader>
            <DialogTitle className="font-display text-lg font-extrabold">
              {activePack?.title}
            </DialogTitle>
            <DialogDescription className="text-xs font-semibold">
              Saved locally for offline reading
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-3 text-sm leading-relaxed text-foreground">
            {activePack?.kind === "STUDY_RESOURCE" &&
            activePack.payload &&
            typeof activePack.payload === "object" &&
            "contentMd" in activePack.payload ? (
              <SafeRichText
                as="div"
                content={String(
                  (activePack.payload as StudyResourceDto).contentMd ??
                    (activePack.payload as StudyResourceDto).description ??
                    ""
                )}
              />
            ) : Array.isArray(activePack?.payload) ? (
              (
                activePack.payload as Array<{
                  id?: string
                  statement?: string
                  explanation?: string
                  options?: Array<{
                    optionKey?: string
                    label?: string
                    isCorrect?: boolean
                  }>
                }>
              ).map((q, i) => (
                <div
                  key={q.id ?? i}
                  className="flex flex-col gap-2 rounded-lg border border-border bg-muted/30 p-3.5"
                >
                  <div className="min-h-11 rounded-xl font-bold">
                    <span>{i + 1}. </span>
                    <SafeRichText as="span" content={q.statement ?? ""} />
                  </div>
                  {Array.isArray(q.options) && q.options.length > 0 && (
                    <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                      {q.options.map((opt, oi) => (
                        <div
                          key={opt.optionKey ?? oi}
                          className={cn(
                            "rounded-md border px-2.5 py-1.5 text-xs font-semibold",
                            opt.isCorrect
                              ? "border-success/40 bg-success-subtle text-success"
                              : "border-border/60 bg-surface-elevated text-foreground"
                          )}
                        >
                          <span className="mr-1.5 font-extrabold">
                            {opt.optionKey ?? String.fromCharCode(65 + oi)}.
                          </span>
                          <SafeRichText as="span" content={opt.label ?? ""} />
                        </div>
                      ))}
                    </div>
                  )}
                  {q.explanation && (
                    <div className="mt-1 rounded-md bg-accent/35 p-2.5 text-xs text-muted-foreground">
                      <SafeRichText as="div" content={q.explanation} />
                    </div>
                  )}
                </div>
              ))
            ) : (
              <p className="text-muted-foreground">Offline content ready.</p>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
