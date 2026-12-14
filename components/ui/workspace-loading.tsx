import { Skeleton } from "@/components/ui/skeleton"

export function WorkspaceLoading() {
  return (
    <div
      role="status"
      aria-label="Loading your workspace"
      className="flex w-full flex-col gap-8"
    >
      <span className="sr-only">Loading your workspace…</span>
      <Skeleton className="h-9 w-52 max-w-full" />
      <div className="grid grid-cols-2 gap-3 sm:gap-5 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-44 rounded-3xl" />
        ))}
      </div>
      <Skeleton className="h-80 rounded-3xl" />
    </div>
  )
}
