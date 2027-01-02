"use client"

import { useState } from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { Check, ClipboardPlus } from "lucide-react"
import { toast } from "sonner"
import api, { ApiError } from "@/lib/api"
import { queryKeys } from "@/lib/query-client"
import { usePreparationSaved } from "@/components/platform/preparation-saved-context"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { cn } from "@/lib/utils"
import type {
  PreparationCreateInput,
  PreparationItem,
} from "@/types/preparation"

export type { PreparationCreateInput as PreparationSaveTarget } from "@/types/preparation"

export function SaveToPreparationButton({
  item,
  title,
  className,
  showLabel = false,
}: {
  item: PreparationCreateInput
  title: string
  className?: string
  showLabel?: boolean
}) {
  const queryClient = useQueryClient()
  const savedCtx = usePreparationSaved()
  const [localSavedId, setLocalSavedId] = useState<string | null>(null)
  const [localRemoved, setLocalRemoved] = useState(false)

  const persistedEntry = savedCtx ? savedCtx.getSavedEntry(item) : null
  const persistedActiveId =
    persistedEntry && !persistedEntry.completed ? persistedEntry.id : null
  const effectiveSavedId = localRemoved
    ? null
    : (localSavedId ?? persistedActiveId)
  const saved = Boolean(effectiveSavedId)

  const save = useMutation({
    mutationFn: () => api.post<{ item?: PreparationItem }>("/preparation", item),
    onSuccess: (res) => {
      const createdId = res.data?.item?.id ?? "saved"
      setLocalRemoved(false)
      setLocalSavedId(createdId)
      if (savedCtx && res.data?.item?.id) {
        savedCtx.markSavedLocally(item, res.data.item.id)
      }
      void queryClient.invalidateQueries({ queryKey: ["preparation"] })
      if (savedCtx) {
        void queryClient.invalidateQueries({
          queryKey: queryKeys.workspaceSummary(true),
        })
      }
      toast.success("আমার প্রস্তুতিতে যোগ করা হয়েছে")
    },
    onError: (error) =>
      toast.error(
        error instanceof ApiError
          ? error.message
          : "যোগ করা যায়নি। আবার চেষ্টা করুন।"
      ),
  })

  const remove = useMutation({
    mutationFn: (id: string) => api.delete(`/preparation/${id}`),
    onSuccess: () => {
      setLocalSavedId(null)
      setLocalRemoved(true)
      if (savedCtx) {
        savedCtx.removeLocally(item)
      }
      void queryClient.invalidateQueries({ queryKey: ["preparation"] })
      if (savedCtx) {
        void queryClient.invalidateQueries({
          queryKey: queryKeys.workspaceSummary(true),
        })
      }
      toast.success("আমার প্রস্তুতি থেকে সরানো হয়েছে")
    },
    onError: (error) =>
      toast.error(
        error instanceof ApiError
          ? error.message
          : "সরানো যায়নি। আবার চেষ্টা করুন।"
      ),
  })

  const busy = save.isPending || remove.isPending
  const label = saved
    ? `${title} প্রস্তুতিতে যোগ করা হয়েছে`
    : `${title} আমার প্রস্তুতিতে রাখুন`

  const handleToggle = (event: React.MouseEvent<HTMLButtonElement>) => {
    event.preventDefault()
    event.stopPropagation()
    if (busy) return
    if (saved && effectiveSavedId && effectiveSavedId !== "saved") {
      remove.mutate(effectiveSavedId)
    } else if (!saved) {
      save.mutate()
    }
  }

  return (
    <Button
      type="button"
      variant={showLabel ? "outline" : "ghost"}
      size={showLabel ? "sm" : "icon-sm"}
      aria-label={label}
      aria-pressed={saved}
      title={saved ? `${label} — সরাতে ক্লিক করুন` : label}
      disabled={busy}
      onClick={handleToggle}
      className={cn(
        showLabel
          ? "h-10 shrink-0 rounded-xl px-3.5 text-sm font-bold"
          : "size-9 shrink-0 rounded-lg text-muted-foreground hover:bg-accent hover:text-primary",
        saved &&
          "border-success/35 bg-success-subtle/60 text-success hover:bg-success-subtle hover:text-success",
        className
      )}
    >
      {busy ? (
        <Spinner data-icon={showLabel ? "inline-start" : undefined} />
      ) : saved ? (
        <Check
          data-icon={showLabel ? "inline-start" : undefined}
          aria-hidden="true"
        />
      ) : (
        <ClipboardPlus
          data-icon={showLabel ? "inline-start" : undefined}
          aria-hidden="true"
        />
      )}
      {showLabel && (
        <span>{saved ? "প্রস্তুতিতে আছে" : "প্রস্তুতিতে রাখুন"}</span>
      )}
    </Button>
  )
}
