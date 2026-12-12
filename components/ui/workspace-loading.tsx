import { Skeleton } from "@/components/ui/skeleton"

export function WorkspaceLoading() {
  return (
    <div
      role="status"
      aria-label="Loading your workspace"
      className="mx-auto flex min-h-screen w-full max-w-7xl flex-col gap-8 bg-background p-6 sm:p-10"
    >
      <span className="sr-only">Loading your workspace…</span>
      <Skeleton className="h-12 w-52 rounded-full" />
      <div className="flex flex-col gap-3">
        <Skeleton className="h-10 w-64 max-w-full" />
        <Skeleton className="h-5 w-96 max-w-full" />
      </div>
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-36 rounded-3xl" />
        ))}
      </div>
      <Skeleton className="h-80 rounded-3xl" />
    </div>
  )
}
