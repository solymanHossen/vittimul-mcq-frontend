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
  const [localSaved, setLocalSaved] = useState(false)
  const persistedSaved = savedCtx ? savedCtx.isActiveSaved(item) : false
  const saved = localSaved || persistedSaved

  const save = useMutation({
    mutationFn: () => api.post<{ item?: PreparationItem }>("/preparation", item),
    onSuccess: (res) => {
      setLocalSaved(true)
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

  const label = saved
    ? `${title} প্রস্তুতিতে যোগ করা হয়েছে`
    : `${title} আমার প্রস্তুতিতে রাখুন`

  return (
    <Button
      type="button"
      variant={showLabel ? "outline" : "ghost"}
      size={showLabel ? "sm" : "icon-sm"}
      aria-label={label}
      title={label}
      disabled={save.isPending || saved}
      onClick={(event) => {
        event.preventDefault()
        event.stopPropagation()
        save.mutate()
      }}
      className={cn(
        showLabel
          ? "h-10 shrink-0 rounded-xl px-3.5 text-sm font-bold"
          : "size-9 shrink-0 rounded-lg text-muted-foreground hover:bg-accent hover:text-primary",
        saved && "text-success disabled:opacity-100",
        className
      )}
    >
      {save.isPending ? (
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
