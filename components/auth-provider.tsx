"use client"

import * as React from "react"
import { usePathname } from "next/navigation"
import { useQueryClient } from "@tanstack/react-query"
import api, { refreshAuthSession } from "@/lib/api"
import { isProtectedRoute } from "@/auth.config"
import { useWorkspaceStore } from "@/stores/use-workspace-store"
import type { SafeUser } from "@/types/auth"

export type AuthStatus = "loading" | "authenticated" | "unauthenticated"

const PROACTIVE_REFRESH_INTERVAL_MS = 12 * 60 * 1000
const VISIBILITY_REFRESH_THRESHOLD_MS = 10 * 60 * 1000

function hasSessionHintCookie(): boolean {
  if (typeof document === "undefined") return false
  return /(?:^|;\s*)vittimul_session_hint=1(?:;|$)/.test(document.cookie)
}

interface AuthContextValue {
  user: SafeUser | null
  status: AuthStatus
  refreshSession: () => Promise<SafeUser | null>
  setUser: (user: SafeUser | null) => void
  logout: () => Promise<void>
}

const AuthContext = React.createContext<AuthContextValue | undefined>(undefined)

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const queryClient = useQueryClient()
  const [user, setUserState] = React.useState<SafeUser | null>(null)
  const [status, setStatus] = React.useState<AuthStatus>("loading")
  const lastVerifiedAtRef = React.useRef<number>(0)
  const sessionGenerationRef = React.useRef(0)

  const setUser = React.useCallback((nextUser: SafeUser | null) => {
    sessionGenerationRef.current += 1
    setUserState(nextUser)
    setStatus(nextUser ? "authenticated" : "unauthenticated")
    if (nextUser) {
      lastVerifiedAtRef.current = Date.now()
    }
  }, [])

  const refreshSession =
    React.useCallback(async (): Promise<SafeUser | null> => {
      const generation = sessionGenerationRef.current
      try {
        const { data } = await api.get<{ user: SafeUser }>("/auth/me")
        if (generation !== sessionGenerationRef.current) return null
        setUser(data.user)
        return data.user
      } catch {
        if (generation !== sessionGenerationRef.current) return null
        const refreshedUser = await refreshAuthSession()
        if (generation !== sessionGenerationRef.current) return null
        setUser(refreshedUser)
        return refreshedUser
      }
    }, [setUser])

  React.useEffect(() => {
    let active = true

    async function hydrateSession() {
      const generation = sessionGenerationRef.current
      // On public pages without the non-HttpOnly session hint cookie, skip guaranteed 401 calls
      const onProtected = pathname ? isProtectedRoute(pathname) : false
      if (!onProtected && !hasSessionHintCookie()) {
        if (active && generation === sessionGenerationRef.current) setUser(null)
        return
      }

      try {
        const { data } = await api.get<{ user: SafeUser }>("/auth/me")
        if (active && generation === sessionGenerationRef.current)
          setUser(data.user)
      } catch {
        if (!active || generation !== sessionGenerationRef.current) return
        const refreshedUser = await refreshAuthSession()
        if (active && generation === sessionGenerationRef.current)
          setUser(refreshedUser)
      }
    }

    void hydrateSession()
    return () => {
      active = false
    }
    // Hydrate once on mount; protected route navigation or explicit login updates state via setUser
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Proactively rotate short-lived 15-minute access cookie during long exams or idle tabs
  React.useEffect(() => {
    if (status !== "authenticated") return
    let active = true

    const refreshCurrentSession = () => {
      const generation = sessionGenerationRef.current
      void refreshAuthSession().then((refreshed) => {
        if (!active || generation !== sessionGenerationRef.current) return
        if (refreshed) {
          setUser(refreshed)
          lastVerifiedAtRef.current = Date.now()
        } else {
          void refreshSession()
        }
      })
    }
    const timer = window.setInterval(
      refreshCurrentSession,
      PROACTIVE_REFRESH_INTERVAL_MS
    )

    const onVisibilityChange = () => {
      if (document.visibilityState !== "visible") return
      if (
        Date.now() - lastVerifiedAtRef.current <
        VISIBILITY_REFRESH_THRESHOLD_MS
      ) {
        return
      }
      refreshCurrentSession()
    }

    document.addEventListener("visibilitychange", onVisibilityChange)
    return () => {
      active = false
      window.clearInterval(timer)
      document.removeEventListener("visibilitychange", onVisibilityChange)
    }
  }, [status, user?.id, setUser, refreshSession])

  const logout = React.useCallback(async () => {
    // Ignore requests started before logout, even if they resolve successfully later.
    sessionGenerationRef.current += 1
    try {
      await api.post("/auth/logout")
    } finally {
      useWorkspaceStore.getState().reset()
      queryClient.clear()
      setUser(null)
    }
  }, [queryClient, setUser])

  const value = React.useMemo<AuthContextValue>(
    () => ({
      user,
      status,
      refreshSession,
      setUser,
      logout,
    }),
    [user, status, refreshSession, setUser, logout]
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const context = React.useContext(AuthContext)
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider")
  }
  return context
}
