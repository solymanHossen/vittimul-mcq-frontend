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
        toast.error(
          "ব্রাউজার স্টোরেজ পূর্ণ বা সীমাবদ্ধ — অফলাইন সেভ করা যায়নি।"
        )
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
        />
        <div className="flex flex-1 flex-wrap items-center justify-end gap-2">
          <FilterSearchInput
            value={search}
            onChange={setSearch}
            placeholder="PDF, সিলেবাস বা OMR খুঁজুন..."
            ariaLabel="Search study resources"
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setOmrOpen(true)}
            className="h-10 rounded-md px-3.5 text-xs font-extrabold"
          >
            <Printer data-icon="inline-start" aria-hidden="true" />
            200-Mark OMR PDF
          </Button>
        </div>
      </FilterToolbar>

      {query.isLoading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Skeleton className="h-44 rounded-xl" />
          <Skeleton className="h-44 rounded-xl" />
        </div>
      ) : query.isError ? (
        <EmptyState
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
              className="rounded-md font-bold"
            >
              আবার চেষ্টা করুন
            </Button>
          }
        />
      ) : resources.length === 0 ? (
        <EmptyState
          icon={<FileText aria-hidden="true" />}
          title="কোনো PDF বা স্টাডি ম্যাটেরিয়াল পাওয়া যায়নি"
          description="ফিল্টার পরিবর্তন করে আবার চেষ্টা করুন।"
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {resources.map((res) => {
            const saved = isSavedOffline(`resource:${res.id}`)
            return (
              <article
                key={res.id}
                className={cn(
                  CARD_SURFACE_CLASS,
                  CARD_INTERACTIVE_CLASS,
                  "flex flex-col justify-between gap-4 p-4 transition-colors"
                )}
              >
                <div className="flex flex-col gap-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge
                        variant={res.kind === "OMR_SHEET" ? "warning" : "accent"}
                        className="rounded-sm text-xs font-extrabold"
                      >
                        {RESOURCE_KIND_LABELS[res.kind]}
                      </Badge>
                      {res.isFree && (
                        <Badge
                          variant="success"
                          className="rounded-sm text-xs font-bold"
                        >
                          Free
                        </Badge>
                      )}
                      {res.categoryName && (
                        <Badge
                          variant="outline"
                          className="rounded-sm text-xs font-semibold"
                        >
                          {res.categoryName}
                        </Badge>
                      )}
                    </div>
                    <span className="text-xs font-bold text-muted-foreground tabular-nums">
                      {res.pageCount} {res.pageCount === 1 ? "page" : "pages"}
                    </span>
                  </div>

                  <h3 className="font-display text-base font-extrabold text-foreground">
                    {res.title}
                  </h3>
                  {res.description && (
                    <p className="line-clamp-2 text-xs leading-relaxed font-medium text-muted-foreground">
                      {res.description}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 border-t border-border/60 pt-3">
                  {res.isLocked ? (
                    <Button
                      asChild
                      size="sm"
                      className="h-9 flex-1 rounded-md text-xs font-extrabold"
                    >
                      <a href="/plans">Pro প্ল্যানে আনলক করুন</a>
                    </Button>
                  ) : res.kind === "OMR_SHEET" ? (
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => setOmrOpen(true)}
                      className="h-9 flex-1 rounded-md text-xs font-extrabold"
                    >
                      <Printer data-icon="inline-start" aria-hidden="true" />
                      Print / Save OMR
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => setActiveResource(res)}
                      className="h-9 flex-1 rounded-md text-xs font-extrabold"
                    >
                      <BookOpen data-icon="inline-start" aria-hidden="true" />
                      পড়ুন (Open Sheet)
                    </Button>
                  )}

                  {!res.isLocked && isSafeExternalHttpUrl(res.fileUrl) && (
                    <Button
                      asChild
                      variant="outline"
                      size="sm"
                      className="h-9 rounded-md px-3 text-xs font-bold"
                    >
                      <a
                        href={res.fileUrl!}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <ExternalLink
                          data-icon="inline-start"
                          aria-hidden="true"
                        />
                        PDF
                      </a>
                    </Button>
                  )}

                  {!res.isLocked && (
                    <Button
                      type="button"
                      variant={saved ? "secondary" : "outline"}
                      size="sm"
                      onClick={() => toggleOffline(res)}
                      className="h-9 rounded-md px-3 text-xs font-bold"
                    >
                      {saved ? (
                        <>
                          <CheckCircle2
                            data-icon="inline-start"
                            aria-hidden="true"
                          />
                          Offline Ready
                        </>
                      ) : (
                        <>
                          <CloudDownload
                            data-icon="inline-start"
                            aria-hidden="true"
                          />
                          Save Offline
                        </>
                      )}
                    </Button>
                  )}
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
        <DialogContent className="max-h-[85svh] max-w-2xl overflow-y-auto rounded-xl border border-border bg-surface-elevated p-6">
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
          <div className="prose prose-sm dark:prose-invert max-w-none rounded-lg border border-border bg-muted/30 p-4 text-sm leading-relaxed text-foreground">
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
  { label: string; badgeVariant: "accent" | "success" | "warning" | "secondary" }
> = {
  DYNAMIC_INFO: { label: "Dynamic Info", badgeVariant: "accent" },
  CURRENT_AFFAIRS: { label: "সাম্প্রতিক সমাচার", badgeVariant: "success" },
  ENCYCLOPEDIA: { label: "তথ্যকল্পদ্রুম", badgeVariant: "secondary" },
  CORRECTION: { label: "সংশোধনী পোস্ট", badgeVariant: "warning" },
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
        />
        <FilterSearchInput
          value={search}
          onChange={setSearch}
          placeholder="ডাইনামিক তথ্য, সাম্প্রতিক বা সংশোধনী খুঁজুন..."
          ariaLabel="Search knowledge hub"
        />
      </FilterToolbar>

      {query.isLoading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Skeleton className="h-48 rounded-xl" />
          <Skeleton className="h-48 rounded-xl" />
        </div>
      ) : query.isError ? (
        <EmptyState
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
              className="rounded-md font-bold"
            >
              আবার চেষ্টা করুন
            </Button>
          }
        />
      ) : entries.length === 0 ? (
        <EmptyState
          icon={<Newspaper aria-hidden="true" />}
          title="কোনো আপডেট পাওয়া যায়নি"
          description="অন্য ট্যাব বা কিওয়ার্ড দিয়ে খুঁজে দেখুন।"
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {entries.map((entry) => {
            const meta = KNOWLEDGE_META[entry.kind]
            return (
              <article
                key={entry.id}
                className={cn(CARD_SURFACE_CLASS, "flex flex-col gap-3 p-4")}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <Badge
                      variant={meta.badgeVariant}
                      className="rounded-sm text-xs font-extrabold"
                    >
                      {entry.kind === "CORRECTION" ? (
                        <ShieldAlert
                          className="mr-1 size-3"
                          aria-hidden="true"
                        />
                      ) : (
                        <Sparkles
                          className="mr-1 size-3"
                          aria-hidden="true"
                        />
                      )}
                      {meta.label}
                    </Badge>
                    {entry.categoryTag && (
                      <Badge
                        variant="outline"
                        className="rounded-sm text-xs font-semibold"
                      >
                        {entry.categoryTag}
                      </Badge>
                    )}
                  </div>
                  {entry.isPinned && (
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-accent-text">
                      <Pin className="size-3" aria-hidden="true" />
                      Pinned
                    </span>
                  )}
                </div>

                <h3 className="font-display text-base font-extrabold text-foreground">
                  {entry.title}
                </h3>

                {entry.summary && (
                  <p className="text-xs font-semibold text-muted-foreground">
                    {entry.summary}
                  </p>
                )}

                <div className="rounded-lg border border-border/60 bg-muted/35 p-3.5 text-sm leading-relaxed whitespace-pre-line text-foreground">
                  <SafeRichText as="div" content={entry.content} />
                </div>

                <div className="mt-auto flex items-center justify-between text-[11px] font-semibold text-muted-foreground">
                  <span>
                    {entry.subjectName ?? "General Knowledge"}
                  </span>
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
        icon={<CloudOff aria-hidden="true" />}
        title="অফলাইন সেকশন এখনো খালি"
        description="PDF, সিলেবাস বা কোয়েশ্চেন ব্যাংক পেপার থেকে 'Save Offline' চাপলে ইন্টারনেট ছাড়াই এখান থেকে পড়তে পারবেন।"
      />
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {packs.map((pack) => (
          <article
            key={pack.id}
            className={cn(
              CARD_SURFACE_CLASS,
              "flex flex-col justify-between gap-3 p-4"
            )}
          >
            <div>
              <div className="mb-2 flex items-center justify-between gap-2">
                <Badge variant="success" className="rounded-sm text-xs font-bold">
                  Offline Ready
                </Badge>
                <span className="text-xs font-semibold text-muted-foreground">
                  {new Date(pack.savedAtMs).toLocaleDateString("en-GB")}
                </span>
              </div>
              <h3 className="font-display text-base font-extrabold text-foreground">
                {pack.title}
              </h3>
              {pack.subtitle && (
                <p className="mt-1 line-clamp-2 text-xs font-medium text-muted-foreground">
                  {pack.subtitle}
                </p>
              )}
            </div>

            <div className="flex items-center gap-2 border-t border-border/60 pt-3">
              <Button
                type="button"
                size="sm"
                onClick={() => setActivePack(pack)}
                className="h-9 flex-1 rounded-md text-xs font-extrabold"
              >
                <BookOpen data-icon="inline-start" aria-hidden="true" />
                Open Offline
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
                className="size-9 rounded-md text-muted-foreground hover:text-destructive-text"
              >
                <Trash2 className="size-4" aria-hidden="true" />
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
        <DialogContent className="max-h-[85svh] max-w-2xl overflow-y-auto rounded-xl border border-border bg-surface-elevated p-6">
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
                  <div className="font-bold">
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
