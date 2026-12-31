"use client"

import { useEffect, useRef } from "react"
import { usePathname, useRouter } from "next/navigation"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import api from "@/lib/api"
import { queryKeys } from "@/lib/query-client"
import { sanitizeNotificationHref } from "@/lib/notifications"
import type { WorkspaceNotification } from "@/types/domain"

interface NotificationSummaryPayload {
  unreadCount: number
  latestId: string | null
  latestNotification: WorkspaceNotification | null
}

/**
 * Lightweight, normal-server-friendly notification sync hook.
 * - Zero WebSockets or long-held SSE sockets (safe on shared/Hostinger Node hosts).
 * - Polls a tiny index-only summary endpoint every 60s ONLY while tab is visible.
 * - Instantly refreshes on window focus and after local mutations.
 */
export function useNotificationPoll(enabled = true) {
  const pathname = usePathname()
  const router = useRouter()
  const queryClient = useQueryClient()
  const lastSeenRef = useRef<{ initialized: boolean; latestId: string | null }>({
    initialized: false,
    latestId: null,
  })

  const query = useQuery({
    queryKey: queryKeys.notifications.summary,
    enabled,
    staleTime: 30_000,
    refetchInterval: 60_000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
    queryFn: async ({ signal }) => {
      const res = await api.get<NotificationSummaryPayload>(
        "/notifications?summary=1",
        { signal }
      )
      return res.data
    },
  })

  useEffect(() => {
    const data = query.data
    if (!data) return

    if (!lastSeenRef.current.initialized) {
      lastSeenRef.current = {
        initialized: true,
        latestId: data.latestId,
      }
      return
    }

    const latest = data.latestNotification
    if (
      latest &&
      data.latestId &&
      data.latestId !== lastSeenRef.current.latestId &&
      data.unreadCount > 0
    ) {
      lastSeenRef.current.latestId = data.latestId

      // Keep the workspace bell and full notifications page in sync
      void queryClient.invalidateQueries({
        queryKey: queryKeys.workspaceSummary(true),
      })
      void queryClient.invalidateQueries({
        queryKey: ["notifications", "list"],
      })

      // Never distract students inside an active exam room
      const inExamRoom =
        pathname.startsWith("/exams/") && pathname.length > "/exams/".length
      if (!inExamRoom) {
        const safeHref = sanitizeNotificationHref(latest.href)
        toast.info(latest.title, {
          description: latest.body,
          action: {
            label: "View",
            onClick: () => router.push(safeHref),
          },
        })
      }
    } else if (data.latestId !== lastSeenRef.current.latestId) {
      lastSeenRef.current.latestId = data.latestId
    }
  }, [pathname, query.data, queryClient, router])

  return query
}
