import { Skeleton } from "@/components/ui/skeleton"

export function WorkspaceLoading() {
  return (
    <div
      role="status"
      aria-label="Loading your workspace"
      className="flex w-full flex-col gap-3.5"
    >
      <span className="sr-only">Loading your workspace…</span>
      <div className="flex items-center gap-3">
        <Skeleton className="size-11 rounded-lg" />
        <div className="flex flex-col gap-1.5">
          <Skeleton className="h-6 w-48 rounded-sm" />
          <Skeleton className="h-4 w-56 rounded-sm" />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2.5 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-18 rounded-lg" />
        ))}
      </div>
      <Skeleton className="h-64 rounded-lg" />
    </div>
  )
}
