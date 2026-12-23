"use client"

import { useMemo, useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import api, { ApiError } from "@/lib/api"
import { queryKeys } from "@/lib/query-client"
import { cn } from "@/lib/utils"
import {
  BRAND_COLOR_PRESETS,
  DEFAULT_BRAND_COLOR,
  normalizeHexColor,
} from "@/lib/brand-colors"
import {
  CATEGORY_ICON_OPTIONS,
  CategoryBrandIcon,
  normalizeBrandIcon,
} from "@/lib/category-icons"
import { useWorkspaceCategory } from "@/components/platform/workspace-category-context"
import type { Subject, Topic } from "@/types/domain"
import type { StudyDeckCardItem, StudyDeckSummary } from "@/types/study-deck"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { Textarea } from "@/components/ui/textarea"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Check, Download, Layers, Plus } from "lucide-react"

interface DeckFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  editingDeck?: StudyDeckSummary | null
  initialName?: string
  onSaved?: (deck: StudyDeckSummary) => void
}

export function DeckFormDialog({
  open,
  onOpenChange,
  editingDeck,
  initialName = "",
  onSaved,
}: DeckFormDialogProps) {
  const queryClient = useQueryClient()
  const { categories, activeCategory } = useWorkspaceCategory()

  const initialKey =
    editingDeck?.id ?? `new-${activeCategory?.id ?? "all"}-${initialName}`
  const [formKey, setFormKey] = useState(initialKey)
  const [name, setName] = useState(editingDeck?.name ?? initialName)
  const [description, setDescription] = useState(editingDeck?.description ?? "")
  const [categoryId, setCategoryId] = useState<string>(
    editingDeck?.categoryId ?? activeCategory?.id ?? "NONE"
  )
  const [accentColor, setAccentColor] = useState(
    editingDeck?.accentColor ?? activeCategory?.brandColor ?? DEFAULT_BRAND_COLOR
  )
  const [iconKey, setIconKey] = useState(
    editingDeck?.iconKey ?? activeCategory?.brandIcon ?? "layers"
  )
  const [error, setError] = useState("")

  if (open && formKey !== initialKey) {
    setFormKey(initialKey)
    setName(editingDeck?.name ?? initialName)
    setDescription(editingDeck?.description ?? "")
    setCategoryId(editingDeck?.categoryId ?? activeCategory?.id ?? "NONE")
    setAccentColor(
      editingDeck?.accentColor ??
        activeCategory?.brandColor ??
        DEFAULT_BRAND_COLOR
    )
    setIconKey(editingDeck?.iconKey ?? activeCategory?.brandIcon ?? "layers")
    setError("")
  }

  const mutation = useMutation({
    mutationFn: async () => {
      const payload = {
        name: name.trim(),
        description: description.trim(),
        categoryId: categoryId === "NONE" ? null : categoryId,
        accentColor: normalizeHexColor(accentColor, DEFAULT_BRAND_COLOR),
        iconKey: normalizeBrandIcon(iconKey),
      }
      if (editingDeck) {
        const res = await api.patch<{ deck: StudyDeckSummary }>(
          `/decks/${encodeURIComponent(editingDeck.id)}`,
          payload
        )
        return res.data.deck
      }
      const res = await api.post<{ deck: StudyDeckSummary }>("/decks", payload)
      return res.data.deck
    },
    onSuccess: (deck) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.decks.all })
      toast.success(editingDeck ? "Deck updated" : "Deck created")
      setName("")
      setDescription("")
      setFormKey("")
      onOpenChange(false)
      if (deck) onSaved?.(deck)
    },
    onError: (err) => {
      setError(err instanceof ApiError ? err.message : "Could not save deck.")
    },
  })

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) {
      setError("Please enter a deck name.")
      return
    }
    setError("")
    mutation.mutate()
  }

  const nameInvalid = Boolean(error) && !name.trim()

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md gap-3.5 rounded-lg border border-border bg-surface-elevated p-4 shadow-md sm:p-5">
        <DialogHeader className="gap-1">
          <div className="flex items-center gap-3">
            <span
              className="flex size-10 shrink-0 items-center justify-center rounded-lg text-primary-foreground shadow-2xs"
              style={{
                backgroundColor: normalizeHexColor(
                  accentColor,
                  DEFAULT_BRAND_COLOR
                ),
              }}
            >
              <CategoryBrandIcon iconKey={iconKey} className="size-5" />
            </span>
            <div className="min-w-0">
              <DialogTitle className="font-display text-lg font-extrabold tracking-tight text-foreground">
                {editingDeck ? "Edit Deck" : "Create Anki Deck"}
              </DialogTitle>
              <DialogDescription className="text-xs font-medium text-muted-foreground">
                Organize flashcards by subject, chapter, or exam goal.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
          <FieldGroup className="gap-3">
            <Field data-invalid={nameInvalid ? true : undefined}>
              <FieldLabel
                htmlFor="deck-name"
                className="text-xs font-extrabold text-foreground"
              >
                Deck Name
              </FieldLabel>
              <Input
                id="deck-name"
                value={name}
                onChange={(e) => {
                  setName(e.target.value)
                  if (error) setError("")
                }}
                aria-invalid={nameInvalid ? true : undefined}
                placeholder="e.g. BCS English Grammar"
                maxLength={120}
                className="h-9 rounded-md"
              />
            </Field>

            <Field>
              <FieldLabel
                htmlFor="deck-desc"
                className="text-xs font-extrabold text-foreground"
              >
                Short Note (optional)
              </FieldLabel>
              <Input
                id="deck-desc"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Rules, tricky exceptions, past questions"
                maxLength={300}
                className="h-9 rounded-md"
              />
            </Field>

            <Field>
              <FieldLabel
                htmlFor="deck-category"
                className="text-xs font-extrabold text-foreground"
              >
                Exam Category
              </FieldLabel>
              <Select value={categoryId} onValueChange={setCategoryId}>
                <SelectTrigger
                  id="deck-category"
                  className="h-9 w-full rounded-md border-border bg-surface-elevated px-3 text-sm font-semibold"
                >
                  <SelectValue placeholder="All Categories" />
                </SelectTrigger>
                <SelectContent className="rounded-lg border border-border bg-popover shadow-md">
                  <SelectGroup>
                    <SelectItem value="NONE">
                      General / All Categories
                    </SelectItem>
                    {categories.map((cat) => (
                      <SelectItem key={cat.id} value={cat.id}>
                        {cat.name}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </Field>

            <Field>
              <FieldLabel className="text-xs font-extrabold text-foreground">
                Color
              </FieldLabel>
              <div className="flex flex-wrap gap-2">
                {BRAND_COLOR_PRESETS.slice(0, 8).map((preset) => {
                  const selected =
                    normalizeHexColor(accentColor, DEFAULT_BRAND_COLOR) ===
                    preset.hex.toLowerCase()
                  return (
                    <button
                      key={preset.hex}
                      type="button"
                      aria-label={preset.name}
                      aria-pressed={selected}
                      onClick={() => setAccentColor(preset.hex)}
                      className={cn(
                        "flex size-8 cursor-pointer items-center justify-center rounded-md text-primary-foreground transition-[border-color,box-shadow] duration-150 ease-out hover:ring-2 hover:ring-ring/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                        selected &&
                          "ring-2 ring-foreground ring-offset-2 ring-offset-surface-elevated"
                      )}
                      style={{ backgroundColor: preset.hex }}
                    >
                      {selected && (
                        <Check
                          className="size-3.5"
                          strokeWidth={2.8}
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  )
                })}
              </div>
            </Field>

            <Field>
              <FieldLabel className="text-xs font-extrabold text-foreground">
                Icon
              </FieldLabel>
              <div className="flex flex-wrap gap-1.5">
                {CATEGORY_ICON_OPTIONS.slice(0, 10).map((opt) => {
                  const selected = iconKey === opt.key
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      aria-label={opt.label}
                      aria-pressed={selected}
                      onClick={() => setIconKey(opt.key)}
                      className={cn(
                        "flex size-8 cursor-pointer items-center justify-center rounded-md border transition-[background-color,border-color] duration-150 ease-out focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring",
                        selected
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border bg-muted/40 text-muted-foreground hover:border-primary/40 hover:bg-muted/70 hover:text-foreground"
                      )}
                    >
                      <CategoryBrandIcon
                        iconKey={opt.key}
                        className="size-4"
                      />
                    </button>
                  )
                })}
              </div>
            </Field>
          </FieldGroup>

          {error && (
            <Alert variant="destructive" className="px-3 py-2">
              <AlertDescription className="text-xs font-semibold">
                {error}
              </AlertDescription>
            </Alert>
          )}

          <DialogFooter className="pt-3">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onOpenChange(false)}
              className="h-9 rounded-md font-bold"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={mutation.isPending}
              className="h-9 rounded-md font-extrabold"
            >
              {mutation.isPending && <Spinner data-icon="inline-start" />}
              {mutation.isPending
                ? "Saving..."
                : editingDeck
                  ? "Save Changes"
                  : "Create Deck"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

interface ManualCardDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  deckId: string
  editingCard?: StudyDeckCardItem | null
}

export function ManualCardDialog({
  open,
  onOpenChange,
  deckId,
  editingCard,
}: ManualCardDialogProps) {
  const queryClient = useQueryClient()
  const initialKey = editingCard?.id ?? `new-card-${deckId}`
  const [formKey, setFormKey] = useState(initialKey)
  const [front, setFront] = useState(editingCard?.front ?? "")
  const [back, setBack] = useState(editingCard?.back ?? "")
  const [note, setNote] = useState(editingCard?.note ?? "")
  const [error, setError] = useState("")

  if (open && formKey !== initialKey) {
    setFormKey(initialKey)
    setFront(editingCard?.front ?? "")
    setBack(editingCard?.back ?? "")
    setNote(editingCard?.note ?? "")
    setError("")
  }

  const mutation = useMutation({
    mutationFn: async () => {
      if (editingCard) {
        await api.patch(
          `/decks/${encodeURIComponent(deckId)}/cards/${encodeURIComponent(editingCard.id)}`,
          { front: front.trim(), back: back.trim(), note: note.trim() }
        )
        return "updated" as const
      }
      await api.post(`/decks/${encodeURIComponent(deckId)}/cards`, {
        mode: "MANUAL",
        front: front.trim(),
        back: back.trim(),
        note: note.trim(),
      })
      return "created" as const
    },
    onSuccess: (status) => {
      void queryClient.invalidateQueries({
        queryKey: ["decks", "detail", deckId],
      })
      void queryClient.invalidateQueries({ queryKey: ["decks", "list"] })
      toast.success(status === "updated" ? "Card updated" : "Flashcard added")
      setFront("")
      setBack("")
      setNote("")
      if (status === "updated") {
        setFormKey("")
        onOpenChange(false)
      }
    },
    onError: (err) => {
      setError(err instanceof ApiError ? err.message : "Could not save card.")
    },
  })

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!front.trim() || !back.trim()) {
      setError("Both Front and Back are required.")
      return
    }
    setError("")
    mutation.mutate()
  }

  const frontInvalid = Boolean(error) && !front.trim()
  const backInvalid = Boolean(error) && !back.trim()

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg gap-3.5 rounded-lg border border-border bg-surface-elevated p-4 shadow-md sm:p-5">
        <DialogHeader className="gap-1">
          <div className="flex items-center gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-text">
              <Plus className="size-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <DialogTitle className="font-display text-lg font-extrabold tracking-tight text-foreground">
                {editingCard ? "Edit Flashcard" : "Add Flashcard"}
              </DialogTitle>
              <DialogDescription className="text-xs font-medium text-muted-foreground">
                Write your own question &amp; answer for active recall.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
          <FieldGroup className="gap-3">
            <Field data-invalid={frontInvalid ? true : undefined}>
              <FieldLabel
                htmlFor="card-front"
                className="text-xs font-extrabold text-foreground"
              >
                Front (Question / Prompt)
              </FieldLabel>
              <Textarea
                id="card-front"
                rows={3}
                value={front}
                onChange={(e) => {
                  setFront(e.target.value)
                  if (error) setError("")
                }}
                aria-invalid={frontInvalid ? true : undefined}
                placeholder="e.g. বাংলাদেশের সংবিধানের ৭ নং অনুচ্ছেদ কী নিয়ে?"
                className="min-h-20 resize-none rounded-md text-sm leading-relaxed wrap-anywhere text-pretty"
              />
            </Field>

            <Field data-invalid={backInvalid ? true : undefined}>
              <FieldLabel
                htmlFor="card-back"
                className="text-xs font-extrabold text-foreground"
              >
                Back (Answer)
              </FieldLabel>
              <Textarea
                id="card-back"
                rows={3}
                value={back}
                onChange={(e) => {
                  setBack(e.target.value)
                  if (error) setError("")
                }}
                aria-invalid={backInvalid ? true : undefined}
                placeholder="e.g. সংবিধানের প্রাধান্য (Supremacy of the Constitution)"
                className="min-h-20 resize-none rounded-md text-sm leading-relaxed wrap-anywhere text-pretty"
              />
            </Field>

            <Field>
              <FieldLabel
                htmlFor="card-note"
                className="text-xs font-extrabold text-foreground"
              >
                Explanation / Memory Tip (optional)
              </FieldLabel>
              <Textarea
                id="card-note"
                rows={2}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Short mnemonic or extra note..."
                className="min-h-16 resize-none rounded-md text-sm leading-relaxed wrap-anywhere text-pretty"
              />
            </Field>
          </FieldGroup>

          {error && (
            <Alert variant="destructive" className="px-3 py-2">
              <AlertDescription className="text-xs font-semibold">
                {error}
              </AlertDescription>
            </Alert>
          )}

          <DialogFooter className="pt-3">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onOpenChange(false)}
              className="h-9 rounded-md font-bold"
            >
              {editingCard ? "Cancel" : "Done"}
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={mutation.isPending}
              className="h-9 rounded-md font-extrabold"
            >
              {mutation.isPending && <Spinner data-icon="inline-start" />}
              {mutation.isPending
                ? "Saving..."
                : editingCard
                  ? "Save Card"
                  : "Add Card"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

interface ImportQuestionsDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  deckId: string
  defaultCategoryId?: string | null
}

const IMPORT_COUNTS = [10, 15, 25, 50] as const

export function ImportQuestionsDialog({
  open,
  onOpenChange,
  deckId,
  defaultCategoryId,
}: ImportQuestionsDialogProps) {
  const queryClient = useQueryClient()
  const { categories } = useWorkspaceCategory()

  const [categoryId, setCategoryId] = useState<string>(
    defaultCategoryId || "ALL"
  )
  const [subjectId, setSubjectId] = useState<string>("ALL")
  const [topicId, setTopicId] = useState<string>("ALL")
  const [sourceFilter, setSourceFilter] = useState<
    "ALL" | "MISTAKES" | "FAVORITES"
  >("ALL")
  const [limit, setLimit] = useState<number>(25)

  const curriculumQuery = useQuery({
    queryKey: queryKeys.curriculum.list({}),
    queryFn: async ({ signal }) => {
      const res = await api.get<{ subjects: Subject[]; topics: Topic[] }>(
        "/curriculum",
        { signal }
      )
      return res.data
    },
    enabled: open,
    staleTime: 5 * 60 * 1000,
  })

  const subjects = curriculumQuery.data?.subjects ?? []
  const filteredTopics = useMemo(() => {
    const allTopics = curriculumQuery.data?.topics ?? []
    if (subjectId === "ALL") return allTopics
    return allTopics.filter((t) => t.subjectId === subjectId)
  }, [curriculumQuery.data?.topics, subjectId])

  const importMutation = useMutation({
    mutationFn: async () => {
      const res = await api.post<{ addedCount: number }>(
        `/decks/${encodeURIComponent(deckId)}/cards`,
        {
          mode: "IMPORT",
          ...(categoryId !== "ALL" ? { categoryId } : {}),
          ...(subjectId !== "ALL" ? { subjectId } : {}),
          ...(topicId !== "ALL" ? { topicId } : {}),
          onlyMistakes: sourceFilter === "MISTAKES",
          onlyFavorites: sourceFilter === "FAVORITES",
          limit,
        }
      )
      return res.data
    },
    onSuccess: (data) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.decks.all })
      if (data.addedCount > 0) {
        toast.success(`Imported ${data.addedCount} questions into your deck`)
        onOpenChange(false)
      } else {
        toast.info("No new matching questions found (duplicates are skipped).")
      }
    },
    onError: (err) => {
      toast.error(err instanceof ApiError ? err.message : "Import failed.")
    },
  })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md gap-3.5 rounded-lg border border-border bg-surface-elevated p-4 shadow-md sm:p-5">
        <DialogHeader className="gap-1">
          <div className="flex items-center gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <Download className="size-4.5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <DialogTitle className="font-display text-lg font-extrabold tracking-tight text-foreground">
                Import Questions
              </DialogTitle>
              <DialogDescription className="text-xs font-medium text-muted-foreground">
                Pull MCQs from any category, subject, chapter, or favorites.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="flex flex-col gap-3.5">
          <FieldGroup className="gap-3">
            <Field>
              <FieldLabel
                htmlFor="import-category"
                className="text-xs font-extrabold text-foreground"
              >
                Category
              </FieldLabel>
              <Select value={categoryId} onValueChange={setCategoryId}>
                <SelectTrigger
                  id="import-category"
                  className="h-9 w-full rounded-md border-border bg-surface-elevated px-3 text-sm font-semibold"
                >
                  <SelectValue placeholder="All Categories" />
                </SelectTrigger>
                <SelectContent className="rounded-lg border border-border bg-popover shadow-md">
                  <SelectGroup>
                    <SelectItem value="ALL">All Categories</SelectItem>
                    {categories.map((c) => (
                      <SelectItem key={c.id} value={c.code}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </Field>

            <Field>
              <FieldLabel
                htmlFor="import-subject"
                className="text-xs font-extrabold text-foreground"
              >
                Subject
              </FieldLabel>
              <Select
                value={subjectId}
                onValueChange={(v) => {
                  setSubjectId(v)
                  setTopicId("ALL")
                }}
              >
                <SelectTrigger
                  id="import-subject"
                  className="h-9 w-full rounded-md border-border bg-surface-elevated px-3 text-sm font-semibold"
                >
                  <SelectValue placeholder="All Subjects" />
                </SelectTrigger>
                <SelectContent className="rounded-lg border border-border bg-popover shadow-md">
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

            <Field>
              <FieldLabel
                htmlFor="import-topic"
                className="text-xs font-extrabold text-foreground"
              >
                Chapter / Topic
              </FieldLabel>
              <Select value={topicId} onValueChange={setTopicId}>
                <SelectTrigger
                  id="import-topic"
                  className="h-9 w-full rounded-md border-border bg-surface-elevated px-3 text-sm font-semibold"
                >
                  <SelectValue placeholder="All Chapters" />
                </SelectTrigger>
                <SelectContent className="rounded-lg border border-border bg-popover shadow-md">
                  <SelectGroup>
                    <SelectItem value="ALL">All Chapters</SelectItem>
                    {filteredTopics.map((t) => (
                      <SelectItem key={t.id} value={t.id}>
                        {t.name}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </Field>

            <Field>
              <FieldLabel className="text-xs font-extrabold text-foreground">
                Source
              </FieldLabel>
              <ToggleGroup
                type="single"
                value={sourceFilter}
                onValueChange={(v) => {
                  if (v) setSourceFilter(v as "ALL" | "MISTAKES" | "FAVORITES")
                }}
                aria-label="Question source"
                className="grid w-full grid-cols-3 gap-1.5 rounded-md border border-border bg-muted/40 p-1"
              >
                {(
                  [
                    { value: "ALL", label: "All MCQs" },
                    { value: "MISTAKES", label: "Mistakes" },
                    { value: "FAVORITES", label: "Favorites" },
                  ] as const
                ).map((opt) => (
                  <ToggleGroupItem
                    key={opt.value}
                    value={opt.value}
                    size="sm"
                    className="h-8 rounded-sm px-2 text-xs font-bold text-muted-foreground hover:text-foreground data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
                  >
                    {opt.label}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            </Field>

            <Field>
              <FieldLabel className="text-xs font-extrabold text-foreground">
                Max Questions
              </FieldLabel>
              <ToggleGroup
                type="single"
                value={String(limit)}
                onValueChange={(v) => {
                  if (v) setLimit(Number(v))
                }}
                aria-label="Max questions to import"
                className="grid w-full grid-cols-4 gap-1.5 rounded-md border border-border bg-muted/40 p-1"
              >
                {IMPORT_COUNTS.map((n) => (
                  <ToggleGroupItem
                    key={n}
                    value={String(n)}
                    size="sm"
                    className="h-8 rounded-sm px-2 text-xs font-extrabold text-muted-foreground tabular-nums hover:text-foreground data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
                  >
                    {n}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            </Field>
          </FieldGroup>

          <DialogFooter className="pt-3">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onOpenChange(false)}
              className="h-9 rounded-md font-bold"
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={importMutation.isPending}
              onClick={() => importMutation.mutate()}
              className="h-9 rounded-md font-extrabold"
            >
              {importMutation.isPending ? (
                <Spinner data-icon="inline-start" />
              ) : (
                <Layers data-icon="inline-start" aria-hidden="true" />
              )}
              {importMutation.isPending
                ? "Importing..."
                : `Import up to ${limit}`}
            </Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  )
}
