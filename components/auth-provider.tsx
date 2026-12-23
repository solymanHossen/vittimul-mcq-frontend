"use client"

import * as React from "react"
import { useQueryClient } from "@tanstack/react-query"
import api from "@/lib/api"
import type { SafeUser } from "@/types/auth"

export type AuthStatus = "loading" | "authenticated" | "unauthenticated"

interface AuthContextValue {
  user: SafeUser | null
  status: AuthStatus
  refreshSession: () => Promise<SafeUser | null>
  setUser: (user: SafeUser | null) => void
  logout: () => Promise<void>
}

const AuthContext = React.createContext<AuthContextValue | undefined>(undefined)

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient()
  const [user, setUserState] = React.useState<SafeUser | null>(null)
  const [status, setStatus] = React.useState<AuthStatus>("loading")

  const setUser = React.useCallback((nextUser: SafeUser | null) => {
    setUserState(nextUser)
    setStatus(nextUser ? "authenticated" : "unauthenticated")
  }, [])

  const refreshSession = React.useCallback(async (): Promise<SafeUser | null> => {
    try {
      const { data } = await api.get<{ user: SafeUser }>("/auth/me")
      setUser(data.user)
      return data.user
    } catch {
      // Attempt silent refresh once if access token expired
      try {
        const refreshed = await api.post<{ user: SafeUser }>("/auth/refresh")
        setUser(refreshed.data.user)
        return refreshed.data.user
      } catch {
        setUser(null)
        return null
      }
    }
  }, [setUser])

  React.useEffect(() => {
    let active = true

    async function hydrateSession() {
      try {
        const { data } = await api.get<{ user: SafeUser }>("/auth/me")
        if (active) setUser(data.user)
      } catch {
        try {
          const refreshed = await api.post<{ user: SafeUser }>("/auth/refresh")
          if (active) setUser(refreshed.data.user)
        } catch {
          if (active) setUser(null)
        }
      }
    }

    void hydrateSession()
    return () => {
      active = false
    }
  }, [setUser])

  const logout = React.useCallback(async () => {
    try {
      await api.post("/auth/logout")
    } finally {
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
