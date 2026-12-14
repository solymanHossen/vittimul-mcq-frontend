import { Skeleton } from "@/components/ui/skeleton"

export function AuthLoading() {
  return (
    <div
      className="flex w-full flex-col gap-7"
      role="status"
      aria-label="Loading account form"
    >
      <span className="sr-only">Loading account form</span>
      <div className="flex flex-col gap-3">
        <Skeleton className="h-9 w-3/4 rounded-xl" />
        <Skeleton className="h-5 w-full rounded-lg" />
      </div>
      <Skeleton className="h-12 w-full rounded-full sm:h-13" />
      <div className="flex flex-col gap-5">
        <Skeleton className="h-13 w-full rounded-2xl sm:h-14" />
        <Skeleton className="h-13 w-full rounded-2xl sm:h-14" />
      </div>
      <Skeleton className="h-13 w-full rounded-full sm:h-14" />
    </div>
  )
}
