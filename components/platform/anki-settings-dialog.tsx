"use client"

import { useState } from "react"
import { cn } from "@/lib/utils"
import {
  clearPendingRatings,
  type AnkiStudyPrefs,
  type AnkiSyncMode,
} from "@/lib/anki-sync"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "@/components/ui/field"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import { Spinner } from "@/components/ui/spinner"
import { Switch } from "@/components/ui/switch"
import {
  CheckCircle2,
  Clock,
  CloudUpload,
  Database,
  RefreshCw,
  Settings,
  Trash2,
} from "lucide-react"

const SYNC_MODE_OPTIONS: Array<{
  value: AnkiSyncMode
  title: string
  badge?: string
  description: string
}> = [
  {
    value: "AUTO",
    title: "Auto-save to database",
    badge: "Recommended",
    description:
      "Saves every rating straight to MySQL immediately so progress is never lost.",
  },
  {
    value: "ON_EXIT",
    title: "Save locally, sync on exit",
    description:
      "Reviews feel instant while studying and auto-sync to the database when you exit or close the tab.",
  },
  {
    value: "BEFORE_STUDY",
    title: "Sync before study / manual",
    description:
      "Refreshes cards before opening a deck and keeps ratings queued until you click Sync.",
  },
]

const NEW_CARD_LIMITS = [5, 10, 20, 30, 50, 100] as const
const REVIEW_LIMITS = [20, 50, 100, 200, 500] as const

function formatLastSynced(ts: number | null): string {
  if (!ts) return "Not synced yet in this browser"
  try {
    return new Intl.DateTimeFormat("en-US", {
      hour: "numeric",
      minute: "2-digit",
      day: "numeric",
      month: "short",
    }).format(new Date(ts))
  } catch {
    return "Recently"
  }
}

interface AnkiSettingsDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  prefs: AnkiStudyPrefs
  pendingCount: number
  lastSyncedAtMs: number | null
  isSaving: boolean
  isSyncing: boolean
  onSave: (next: AnkiStudyPrefs) => Promise<unknown> | void
  onSyncNow: () => Promise<unknown> | void
}

function AnkiSettingsForm({
  initialPrefs,
  pendingCount,
  lastSyncedAtMs,
  isSaving,
  isSyncing,
  onSave,
  onSyncNow,
  onClose,
}: {
  initialPrefs: AnkiStudyPrefs
  pendingCount: number
  lastSyncedAtMs: number | null
  isSaving: boolean
  isSyncing: boolean
  onSave: (next: AnkiStudyPrefs) => Promise<unknown> | void
  onSyncNow: () => Promise<unknown> | void
  onClose: () => void
}) {
  const [draft, setDraft] = useState<AnkiStudyPrefs>(initialPrefs)
  const [confirmDiscard, setConfirmDiscard] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    await onSave(draft)
    onClose()
  }

  return (
    <form
      onSubmit={(e) => void handleSubmit(e)}
      className="flex flex-col gap-4"
    >
      {/* Live Database Sync Status */}
      <Alert
        className={cn(
          "rounded-xl",
          pendingCount > 0
            ? "border-warning/35 bg-warning-subtle/60"
            : "border-success/30 bg-success-subtle/60"
        )}
      >
        {pendingCount > 0 ? (
          <CloudUpload className="text-warning" aria-hidden="true" />
        ) : (
          <CheckCircle2 className="text-success" aria-hidden="true" />
        )}
        <AlertTitle className="flex flex-wrap items-center justify-between gap-2 text-sm font-bold text-foreground">
          <span>
            {pendingCount > 0
              ? `${pendingCount} pending review${pendingCount === 1 ? "" : "s"} queued locally`
              : "All reviews synced with database"}
          </span>
          <Badge variant="outline" className="rounded-full text-[11px] font-semibold">
            <Clock data-icon="inline-start" aria-hidden="true" />
            {formatLastSynced(lastSyncedAtMs)}
          </Badge>
        </AlertTitle>
        <AlertDescription className="mt-2 flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="xs"
            variant="outline"
            disabled={isSyncing || pendingCount === 0}
            onClick={() => void onSyncNow()}
            className="rounded-full bg-surface-elevated"
          >
            {isSyncing ? (
              <Spinner data-icon="inline-start" />
            ) : (
              <RefreshCw data-icon="inline-start" aria-hidden="true" />
            )}
            Sync now
          </Button>
          {pendingCount > 0 && !confirmDiscard && (
            <Button
              type="button"
              size="xs"
              variant="ghost"
              onClick={() => setConfirmDiscard(true)}
              className="rounded-full text-destructive-text hover:text-destructive-text"
            >
              <Trash2 data-icon="inline-start" aria-hidden="true" />
              Discard queue
            </Button>
          )}
          {pendingCount > 0 && confirmDiscard && (
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                size="xs"
                variant="destructive"
                className="rounded-full"
                onClick={() => {
                  clearPendingRatings()
                  setConfirmDiscard(false)
                }}
              >
                Confirm discard
              </Button>
              <Button
                type="button"
                size="xs"
                variant="ghost"
                className="rounded-full"
                onClick={() => setConfirmDiscard(false)}
              >
                Cancel
              </Button>
            </div>
          )}
        </AlertDescription>
      </Alert>

      <FieldGroup className="gap-4">
        {/* Sync timing mode */}
        <FieldSet className="gap-2.5">
          <FieldLegend className="flex items-center gap-1.5 text-xs font-extrabold tracking-wide text-muted-foreground uppercase">
            <Database className="size-3.5" aria-hidden="true" />
            Database sync timing
          </FieldLegend>
          <RadioGroup
            value={draft.syncMode}
            onValueChange={(value) => {
              const mode = value as AnkiSyncMode
              setDraft((prev) => ({
                ...prev,
                syncMode: mode,
                autoSyncOnExit:
                  mode === "ON_EXIT" ? true : prev.autoSyncOnExit,
                syncBeforeStudy:
                  mode === "BEFORE_STUDY" ? true : prev.syncBeforeStudy,
              }))
            }}
            className="gap-2"
          >
            {SYNC_MODE_OPTIONS.map((option) => {
              const selected = draft.syncMode === option.value
              const id = `sync-mode-${option.value.toLowerCase()}`
              return (
                <label
                  key={option.value}
                  htmlFor={id}
                  className={cn(
                    "flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition-colors",
                    selected
                      ? "border-primary bg-accent/55"
                      : "border-border bg-surface-elevated hover:bg-muted/40"
                  )}
                >
                  <RadioGroupItem
                    value={option.value}
                    id={id}
                    className="mt-0.5"
                  />
                  <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-foreground">
                        {option.title}
                      </span>
                      {option.badge && (
                        <Badge
                          variant="secondary"
                          className="rounded-full text-[10px] font-bold"
                        >
                          {option.badge}
                        </Badge>
                      )}
                    </div>
                    <span className="text-xs font-medium text-muted-foreground">
                      {option.description}
                    </span>
                  </div>
                </label>
              )
            })}
          </RadioGroup>
        </FieldSet>

        <Separator />

        {/* Sync switches */}
        <div className="flex flex-col gap-3">
          <Field orientation="horizontal" className="items-center justify-between gap-4">
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <FieldLabel
                htmlFor="anki-sync-before-study"
                className="text-sm font-semibold text-foreground"
              >
                Sync before opening a deck
              </FieldLabel>
              <FieldDescription className="text-xs">
                Always pull the latest deck counts and FSRS schedule before starting.
              </FieldDescription>
            </div>
            <Switch
              id="anki-sync-before-study"
              checked={draft.syncBeforeStudy}
              onCheckedChange={(checked) =>
                setDraft((prev) => ({ ...prev, syncBeforeStudy: checked }))
              }
            />
          </Field>

          <Field orientation="horizontal" className="items-center justify-between gap-4">
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <FieldLabel
                htmlFor="anki-auto-sync-exit"
                className="text-sm font-semibold text-foreground"
              >
                Auto-sync on exit
              </FieldLabel>
              <FieldDescription className="text-xs">
                Push queued local ratings automatically when leaving a deck or hiding the tab.
              </FieldDescription>
            </div>
            <Switch
              id="anki-auto-sync-exit"
              checked={draft.autoSyncOnExit}
              onCheckedChange={(checked) =>
                setDraft((prev) => ({ ...prev, autoSyncOnExit: checked }))
              }
            />
          </Field>
        </div>

        <Separator />

        {/* Daily session limits */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field>
            <FieldLabel
              htmlFor="anki-new-limit"
              className="text-xs font-bold text-foreground"
            >
              New cards per session
            </FieldLabel>
            <Select
              value={String(draft.dailyNewLimit)}
              onValueChange={(val) =>
                setDraft((prev) => ({ ...prev, dailyNewLimit: Number(val) }))
              }
            >
              <SelectTrigger
                id="anki-new-limit"
                className="h-9 w-full rounded-lg border-border bg-surface-elevated text-sm font-semibold"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="rounded-lg border border-border bg-popover shadow-md">
                <SelectGroup>
                  {NEW_CARD_LIMITS.map((num) => (
                    <SelectItem key={num} value={String(num)}>
                      {num} new cards
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          </Field>

          <Field>
            <FieldLabel
              htmlFor="anki-review-limit"
              className="text-xs font-bold text-foreground"
            >
              Review cap per session
            </FieldLabel>
            <Select
              value={String(draft.dailyReviewLimit)}
              onValueChange={(val) =>
                setDraft((prev) => ({
                  ...prev,
                  dailyReviewLimit: Number(val),
                }))
              }
            >
              <SelectTrigger
                id="anki-review-limit"
                className="h-9 w-full rounded-lg border-border bg-surface-elevated text-sm font-semibold"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="rounded-lg border border-border bg-popover shadow-md">
                <SelectGroup>
                  {REVIEW_LIMITS.map((num) => (
                    <SelectItem key={num} value={String(num)}>
                      {num} cards
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          </Field>
        </div>

        {/* Study experience switches */}
        <div className="flex flex-col gap-3">
          <Field orientation="horizontal" className="items-center justify-between gap-4">
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <FieldLabel
                htmlFor="anki-interval-previews"
                className="text-sm font-semibold text-foreground"
              >
                Show interval previews
              </FieldLabel>
              <FieldDescription className="text-xs">
                Display next review time above Again, Hard, Good, and Easy.
              </FieldDescription>
            </div>
            <Switch
              id="anki-interval-previews"
              checked={draft.showIntervalPreviews}
              onCheckedChange={(checked) =>
                setDraft((prev) => ({ ...prev, showIntervalPreviews: checked }))
              }
            />
          </Field>

          <Field orientation="horizontal" className="items-center justify-between gap-4">
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <FieldLabel
                htmlFor="anki-keyboard-shortcuts"
                className="text-sm font-semibold text-foreground"
              >
                Keyboard shortcuts
              </FieldLabel>
              <FieldDescription className="text-xs">
                Press Space to reveal answers and keys 1–4 to rate.
              </FieldDescription>
            </div>
            <Switch
              id="anki-keyboard-shortcuts"
              checked={draft.keyboardShortcuts}
              onCheckedChange={(checked) =>
                setDraft((prev) => ({ ...prev, keyboardShortcuts: checked }))
              }
            />
          </Field>
        </div>
      </FieldGroup>

      <DialogFooter className="gap-2 pt-1">
        <Button
          type="button"
          variant="outline"
          onClick={onClose}
          className="rounded-full"
        >
          Cancel
        </Button>
        <Button
          type="submit"
          disabled={isSaving}
          className="rounded-full px-5 font-bold"
        >
          {isSaving && <Spinner data-icon="inline-start" />}
          Save settings
        </Button>
      </DialogFooter>
    </form>
  )
}

export function AnkiSettingsDialog({
  open,
  onOpenChange,
  prefs,
  pendingCount,
  lastSyncedAtMs,
  isSaving,
  isSyncing,
  onSave,
  onSyncNow,
}: AnkiSettingsDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] max-w-lg gap-4 overflow-y-auto rounded-2xl border border-border bg-surface-elevated p-5 shadow-lg sm:p-6">
        <DialogHeader className="gap-1">
          <div className="flex items-center gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-text">
              <Settings className="size-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <DialogTitle className="font-display text-lg font-extrabold tracking-tight text-foreground">
                Study &amp; Sync Settings
              </DialogTitle>
              <DialogDescription className="text-xs font-medium text-muted-foreground">
                Control when reviews save to the database and tune your Anki session.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {open && (
          <AnkiSettingsForm
            key="anki-settings-open"
            initialPrefs={prefs}
            pendingCount={pendingCount}
            lastSyncedAtMs={lastSyncedAtMs}
            isSaving={isSaving}
            isSyncing={isSyncing}
            onSave={onSave}
            onSyncNow={onSyncNow}
            onClose={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}
