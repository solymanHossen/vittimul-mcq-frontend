"use client"

import { useEffect, useMemo, useState } from "react"
import api, { ApiError } from "@/lib/api"
import type { Question, QuestionReport } from "@/types/domain"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { Alert, AlertDescription } from "@/components/ui/alert"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"

interface AuditItem {
  id: string
  timestamp: string
  action: string
  severity: "INFO" | "WARN" | "CRITICAL"
  actorEmail: string | null
  ip: string
}

type StudioTab = "QUESTIONS" | "REPORTS" | "AUDIT"

export function AdminStudioClient() {
  const [activeTab, setActiveTab] = useState<StudioTab>("QUESTIONS")
  const [severityFilter, setSeverityFilter] = useState<
    "ALL" | "INFO" | "WARN" | "CRITICAL"
  >("ALL")
  const [questions, setQuestions] = useState<Question[]>([])
  const [reports, setReports] = useState<QuestionReport[]>([])
  const [auditLogs, setAuditLogs] = useState<AuditItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [info, setInfo] = useState("")

  const reload = async () => {
    const [qRes, rRes, aRes] = await Promise.all([
      api.get<{ questions: Question[] }>("/admin/questions"),
      api.get<{ reports: QuestionReport[] }>("/reports"),
      api.get<{ items: AuditItem[] }>("/audit-logs?limit=25"),
    ])
    setQuestions(qRes.data.questions)
    setReports(rRes.data.reports)
    setAuditLogs(aRes.data.items)
  }

  useEffect(() => {
    let active = true
    async function init() {
      try {
        const [qRes, rRes, aRes] = await Promise.all([
          api.get<{ questions: Question[] }>("/admin/questions"),
          api.get<{ reports: QuestionReport[] }>("/reports"),
          api.get<{ items: AuditItem[] }>("/audit-logs?limit=25"),
        ])
        if (!active) return
        setQuestions(qRes.data.questions)
        setReports(rRes.data.reports)
        setAuditLogs(aRes.data.items)
      } finally {
        if (active) setLoading(false)
      }
    }
    void init()
    return () => {
      active = false
    }
  }, [])

  const filteredAuditLogs = useMemo(() => {
    if (severityFilter === "ALL") return auditLogs
    return auditLogs.filter((l) => l.severity === severityFilter)
  }, [auditLogs, severityFilter])

  const publishQuestion = async (id: string) => {
    setError("")
    setInfo("")
    try {
      await api.post(`/admin/questions/${id}/publish`)
      setInfo("Question published.")
      await reload()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Publish failed.")
    }
  }

  const resolveReport = async (id: string, status: "RESOLVED" | "REJECTED") => {
    setError("")
    setInfo("")
    try {
      await api.patch(`/reports/${id}`, {
        status,
        resolutionNote: `Marked ${status} by Admin`,
      })
      setInfo(`Report ${status.toLowerCase()}.`)
      await reload()
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Failed to update report."
      )
    }
  }

  if (loading) {
    return (
      <div className="space-y-4" aria-label="Loading Admin">
        <Skeleton className="h-12 w-80 rounded-full" />
        <Skeleton className="h-72 w-full rounded-3xl" />
      </div>
    )
  }

  const pendingReports = reports.filter((r) => r.status === "PENDING").length
  const draftQuestions = questions.filter(
    (q) => q.status !== "PUBLISHED"
  ).length

  return (
    <div className="space-y-8">
      {error && (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      {info && (
        <Alert className="border-border bg-secondary text-foreground">
          <AlertDescription className="font-medium">{info}</AlertDescription>
        </Alert>
      )}

      <div
        role="tablist"
        aria-label="Admin sections"
        className="inline-flex flex-wrap gap-2 rounded-2xl border border-border bg-secondary p-1.5"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "QUESTIONS"}
          onClick={() => setActiveTab("QUESTIONS")}
          className={`inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-medium transition-colors ${
            activeTab === "QUESTIONS"
              ? "bg-background text-foreground shadow-xs"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          Questions
          {draftQuestions > 0 && (
            <Badge variant="secondary">{draftQuestions}</Badge>
          )}
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "REPORTS"}
          onClick={() => setActiveTab("REPORTS")}
          className={`inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-medium transition-colors ${
            activeTab === "REPORTS"
              ? "bg-background text-foreground shadow-xs"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          Reports
          {pendingReports > 0 && (
            <Badge variant="destructive">{pendingReports}</Badge>
          )}
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "AUDIT"}
          onClick={() => setActiveTab("AUDIT")}
          className={`inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-medium transition-colors ${
            activeTab === "AUDIT"
              ? "bg-background text-foreground shadow-xs"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          Security Audit Trail
        </button>
      </div>

      {activeTab === "QUESTIONS" && (
        <Card>
          <CardHeader>
            <CardTitle>Question Review</CardTitle>
            <CardDescription>
              Review and publish question drafts.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {questions.map((q) => (
              <div
                key={q.id}
                className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-border bg-secondary/30 p-5"
              >
                <div className="max-w-2xl space-y-2">
                  <div className="flex items-center gap-2">
                    <Badge
                      variant={
                        q.status === "PUBLISHED" ? "secondary" : "default"
                      }
                    >
                      {q.status}
                    </Badge>
                    <span className="font-mono text-xs text-muted-foreground">
                      v{q.latestVersion} · {q.id}
                    </span>
                  </div>
                  <p className="text-base font-medium">{q.statement}</p>
                </div>
                {q.status !== "PUBLISHED" && (
                  <Button onClick={() => void publishQuestion(q.id)}>
                    Publish Revision
                  </Button>
                )}
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {activeTab === "REPORTS" && (
        <Card>
          <CardHeader>
            <CardTitle>Student Reports</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {reports.map((r) => (
              <div
                key={r.id}
                className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-border bg-secondary/30 p-5"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2">
                    <Badge variant="outline">{r.status}</Badge>
                    <span className="text-sm font-semibold text-foreground">
                      {r.reason}
                    </span>
                  </div>
                  <p className="text-sm">{r.details}</p>
                  <p className="text-xs text-muted-foreground">
                    Question: {r.questionId} · By {r.reportedByName}
                  </p>
                </div>
                {r.status === "PENDING" && (
                  <div className="flex gap-2">
                    <Button onClick={() => void resolveReport(r.id, "RESOLVED")}>
                      Resolve
                    </Button>
                    <Button
                      variant="outline"
                      onClick={() => void resolveReport(r.id, "REJECTED")}
                    >
                      Reject
                    </Button>
                  </div>
                )}
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {activeTab === "AUDIT" && (
        <Card>
          <CardHeader className="gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <CardTitle>Security Audit Trail</CardTitle>
              <div
                className="flex gap-2"
                role="group"
                aria-label="Filter audit severity"
              >
                {(["ALL", "INFO", "WARN", "CRITICAL"] as const).map((sev) => (
                  <button
                    key={sev}
                    type="button"
                    onClick={() => setSeverityFilter(sev)}
                    className={`rounded-full px-4 py-1.5 text-xs font-medium transition-colors ${
                      severityFilter === sev
                        ? "bg-primary text-primary-foreground"
                        : "bg-secondary text-secondary-foreground"
                    }`}
                  >
                    {sev}
                  </button>
                ))}
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {filteredAuditLogs.map((log) => (
              <div
                key={log.id}
                className="flex flex-col justify-between gap-2 rounded-xl border border-border bg-secondary/20 px-4 py-3 text-sm sm:flex-row sm:items-center"
              >
                <div className="flex flex-wrap items-center gap-2.5">
                  <Badge
                    variant={
                      log.severity === "CRITICAL" ? "destructive" : "secondary"
                    }
                  >
                    {log.severity}
                  </Badge>
                  <span className="font-mono font-medium">{log.action}</span>
                  {log.actorEmail && (
                    <span className="text-muted-foreground">
                      ({log.actorEmail})
                    </span>
                  )}
                </div>
                <span className="font-mono text-xs text-muted-foreground">
                  {log.ip} · {new Date(log.timestamp).toLocaleTimeString()}
                </span>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  )
}
