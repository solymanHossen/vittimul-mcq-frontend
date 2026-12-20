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
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"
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

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md rounded-3xl border-0 bg-card p-6 shadow-2xl sm:p-7">
        <DialogHeader className="gap-1">
          <div className="mb-1 flex items-center gap-3">
            <span
              className="flex size-10 items-center justify-center rounded-2xl text-white shadow-xs"
              style={{
                backgroundColor: normalizeHexColor(
                  accentColor,
                  DEFAULT_BRAND_COLOR
                ),
              }}
            >
              <CategoryBrandIcon iconKey={iconKey} className="size-5" />
            </span>
            <div>
              <DialogTitle className="text-xl font-semibold tracking-tight">
                {editingDeck ? "Edit Deck" : "Create Anki Deck"}
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground">
                Organize flashcards by subject, chapter, or exam goal.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4 pt-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="deck-name">Deck Name</Label>
            <Input
              id="deck-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. BCS English Grammar"
              maxLength={120}
              className="h-11 rounded-2xl border-0 bg-secondary/65 px-4"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="deck-desc">Short Note (optional)</Label>
            <Input
              id="deck-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Rules, tricky exceptions, past questions"
              maxLength={300}
              className="h-11 rounded-2xl border-0 bg-secondary/65 px-4"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="deck-category">Exam Category</Label>
            <Select value={categoryId} onValueChange={setCategoryId}>
              <SelectTrigger
                id="deck-category"
                className="h-11 rounded-2xl border-0 bg-secondary/65 px-4"
              >
                <SelectValue placeholder="All Categories" />
              </SelectTrigger>
              <SelectContent className="rounded-2xl border-0 shadow-xl">
                <SelectItem value="NONE">General / All Categories</SelectItem>
                {categories.map((cat) => (
                  <SelectItem key={cat.id} value={cat.id}>
                    {cat.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-col gap-2">
            <Label>Color</Label>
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
                    onClick={() => setAccentColor(preset.hex)}
                    className={cn(
                      "flex size-8 cursor-pointer items-center justify-center rounded-full text-white transition-[border-color,box-shadow] duration-150 ease-out hover:ring-2 hover:ring-ring/50",
                      selected && "ring-2 ring-foreground/40 ring-offset-2"
                    )}
                    style={{ backgroundColor: preset.hex }}
                  >
                    {selected && <Check className="size-3.5" strokeWidth={2.8} />}
                  </button>
                )
              })}
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <Label>Icon</Label>
            <div className="flex flex-wrap gap-1.5">
              {CATEGORY_ICON_OPTIONS.slice(0, 10).map((opt) => {
                const selected = iconKey === opt.key
                return (
                  <button
                    key={opt.key}
                    type="button"
                    aria-label={opt.label}
                    onClick={() => setIconKey(opt.key)}
                    className={cn(
                      "flex size-9 cursor-pointer items-center justify-center rounded-xl transition-colors",
                      selected
                        ? "bg-primary text-primary-foreground shadow-xs"
                        : "bg-secondary/65 text-muted-foreground hover:bg-secondary hover:text-foreground"
                    )}
                  >
                    <CategoryBrandIcon iconKey={opt.key} className="size-4" />
                  </button>
                )
              })}
            </div>
          </div>

          {error && (
            <p className="rounded-xl bg-destructive-subtle px-3.5 py-2 text-xs font-medium text-destructive">
              {error}
            </p>
          )}

          <DialogFooter className="flex-col gap-2 pt-2 sm:flex-col">
            <Button
              type="submit"
              size="lg"
              disabled={mutation.isPending}
              className="h-11 w-full rounded-full"
            >
              {mutation.isPending
                ? "Saving..."
                : editingDeck
                  ? "Save Changes"
                  : "Create Deck"}
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={() => onOpenChange(false)}
              className="h-10 w-full rounded-full text-muted-foreground"
            >
              Cancel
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
      void queryClient.invalidateQueries({ queryKey: ["decks", "detail", deckId] })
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

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg rounded-3xl border-0 bg-card p-6 shadow-2xl sm:p-7">
        <DialogHeader className="gap-1">
          <div className="mb-1 flex items-center gap-3">
            <span className="flex size-10 items-center justify-center rounded-2xl bg-primary/12 text-primary">
              <Plus className="size-5" />
            </span>
            <div>
              <DialogTitle className="text-xl font-semibold tracking-tight">
                {editingCard ? "Edit Flashcard" : "Add Flashcard"}
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground">
                Write your own question & answer for active recall.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4 pt-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="card-front">Front (Question / Prompt)</Label>
            <Textarea
              id="card-front"
              rows={3}
              value={front}
              onChange={(e) => setFront(e.target.value)}
              placeholder="e.g. বাংলাদেশের সংবিধানের ৭ নং অনুচ্ছেদ কী নিয়ে?"
              className="leading-relaxed wrap-anywhere text-pretty resize-none rounded-2xl border-0 bg-secondary/65 p-3.5 text-[15px]"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="card-back">Back (Answer)</Label>
            <Textarea
              id="card-back"
              rows={3}
              value={back}
              onChange={(e) => setBack(e.target.value)}
              placeholder="e.g. সংবিধানের প্রাধান্য (Supremacy of the Constitution)"
              className="leading-relaxed wrap-anywhere text-pretty resize-none rounded-2xl border-0 bg-secondary/65 p-3.5 text-[15px]"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="card-note">Explanation / Memory Tip (optional)</Label>
            <Textarea
              id="card-note"
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Short mnemonic or extra note..."
              className="leading-relaxed wrap-anywhere text-pretty resize-none rounded-2xl border-0 bg-secondary/65 p-3.5 text-sm"
            />
          </div>

          {error && (
            <p className="rounded-xl bg-destructive-subtle px-3.5 py-2 text-xs font-medium text-destructive">
              {error}
            </p>
          )}

          <DialogFooter className="flex-col gap-2 pt-1 sm:flex-col">
            <Button
              type="submit"
              size="lg"
              disabled={mutation.isPending}
              className="h-11 w-full rounded-full"
            >
              {mutation.isPending
                ? "Saving..."
                : editingCard
                  ? "Save Card"
                  : "Add Card"}
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={() => onOpenChange(false)}
              className="h-10 w-full rounded-full text-muted-foreground"
            >
              {editingCard ? "Cancel" : "Done"}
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
  const [limit, setLimit] = useState<number>(20)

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
      <DialogContent className="max-w-md rounded-3xl border-0 bg-card p-6 shadow-2xl sm:p-7">
        <DialogHeader className="gap-1">
          <div className="mb-1 flex items-center gap-3">
            <span className="flex size-10 items-center justify-center rounded-2xl bg-primary text-primary-foreground">
              <Download className="size-4.5" />
            </span>
            <div>
              <DialogTitle className="text-xl font-semibold tracking-tight">
                Import Questions
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground">
                Pull MCQs from any category, subject, chapter, or favorites.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="flex flex-col gap-4 pt-2">
          <div className="flex flex-col gap-1.5">
            <Label>Category</Label>
            <Select value={categoryId} onValueChange={setCategoryId}>
              <SelectTrigger className="h-11 rounded-2xl border-0 bg-secondary/65 px-4">
                <SelectValue placeholder="All Categories" />
              </SelectTrigger>
              <SelectContent className="rounded-2xl border-0 shadow-xl">
                <SelectItem value="ALL">All Categories</SelectItem>
                {categories.map((c) => (
                  <SelectItem key={c.id} value={c.code}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label>Subject</Label>
            <Select
              value={subjectId}
              onValueChange={(v) => {
                setSubjectId(v)
                setTopicId("ALL")
              }}
            >
              <SelectTrigger className="h-11 rounded-2xl border-0 bg-secondary/65 px-4">
                <SelectValue placeholder="All Subjects" />
              </SelectTrigger>
              <SelectContent className="rounded-2xl border-0 shadow-xl">
                <SelectItem value="ALL">All Subjects</SelectItem>
                {subjects.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label>Chapter / Topic</Label>
            <Select value={topicId} onValueChange={setTopicId}>
              <SelectTrigger className="h-11 rounded-2xl border-0 bg-secondary/65 px-4">
                <SelectValue placeholder="All Chapters" />
              </SelectTrigger>
              <SelectContent className="rounded-2xl border-0 shadow-xl">
                <SelectItem value="ALL">All Chapters</SelectItem>
                {filteredTopics.map((t) => (
                  <SelectItem key={t.id} value={t.id}>
                    {t.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label>Source</Label>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { value: "ALL", label: "All MCQs" },
                  { value: "MISTAKES", label: "Mistakes" },
                  { value: "FAVORITES", label: "Favorites" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setSourceFilter(opt.value)}
                  className={cn(
                    "h-10 cursor-pointer rounded-full text-xs font-semibold transition-colors",
                    sourceFilter === opt.value
                      ? "bg-primary text-primary-foreground shadow-xs"
                      : "bg-secondary/65 text-muted-foreground hover:bg-secondary hover:text-foreground"
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label>Max Questions</Label>
            <div className="grid grid-cols-4 gap-2">
              {IMPORT_COUNTS.map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setLimit(n)}
                  className={cn(
                    "h-10 cursor-pointer rounded-full text-sm font-semibold tabular-nums transition-colors",
                    limit === n
                      ? "bg-primary text-primary-foreground shadow-xs"
                      : "bg-secondary/65 text-muted-foreground hover:bg-secondary hover:text-foreground"
                  )}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>

          <DialogFooter className="flex-col gap-2 pt-2 sm:flex-col">
            <Button
              type="button"
              size="lg"
              disabled={importMutation.isPending}
              onClick={() => importMutation.mutate()}
              className="h-11 w-full rounded-full"
            >
              <Layers className="size-4" aria-hidden="true" />
              {importMutation.isPending ? "Importing..." : `Import up to ${limit}`}
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={() => onOpenChange(false)}
              className="h-10 w-full rounded-full text-muted-foreground"
            >
              Cancel
            </Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  )
}
