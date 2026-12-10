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
import { Shield, CheckCircle2, FileWarning, ScrollText } from "lucide-react"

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
      setInfo("Question published and immutable QuestionRevision minted!")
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
        resolutionNote: `Marked ${status} by Admin Studio`,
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
      <div className="space-y-4" aria-label="Loading Admin Studio">
        <Skeleton className="h-12 w-80" />
        <Skeleton className="h-72 w-full" />
      </div>
    )
  }

  const pendingReports = reports.filter((r) => r.status === "PENDING").length
  const draftQuestions = questions.filter(
    (q) => q.status !== "PUBLISHED"
  ).length

  return (
    <div className="space-y-6">
      {error && (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      {info && (
        <Alert className="border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400">
          <AlertDescription className="font-semibold">{info}</AlertDescription>
        </Alert>
      )}

      {/* Segmented Tab Bar */}
      <div
        role="tablist"
        aria-label="Admin Studio sections"
        className="inline-flex flex-wrap gap-1 rounded-2xl border border-border/70 bg-secondary/50 p-1.5"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "QUESTIONS"}
          onClick={() => setActiveTab("QUESTIONS")}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-all ${
            activeTab === "QUESTIONS"
              ? "bg-card text-foreground shadow-xs"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <Shield className="h-3.5 w-3.5" />
          Questions Studio
          {draftQuestions > 0 && (
            <Badge variant="warning" className="px-1.5 py-0 text-[10px]">
              {draftQuestions}
            </Badge>
          )}
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "REPORTS"}
          onClick={() => setActiveTab("REPORTS")}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-all ${
            activeTab === "REPORTS"
              ? "bg-card text-foreground shadow-xs"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <FileWarning className="h-3.5 w-3.5" />
          Report Queue
          {pendingReports > 0 && (
            <Badge variant="destructive" className="px-1.5 py-0 text-[10px]">
              {pendingReports}
            </Badge>
          )}
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "AUDIT"}
          onClick={() => setActiveTab("AUDIT")}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-all ${
            activeTab === "AUDIT"
              ? "bg-card text-foreground shadow-xs"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <ScrollText className="h-3.5 w-3.5" />
          Security Audit Trail
        </button>
      </div>

      {activeTab === "QUESTIONS" && (
        <Card className="border-border/70 shadow-xs">
          <CardHeader>
            <CardTitle className="text-lg font-extrabold">
              Question Review & Immutable Publish Studio
            </CardTitle>
            <CardDescription className="text-xs">
              Enforces Self-Approval Guard, 1-correct-option invariant, and
              contentHash deduplication.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {questions.map((q) => (
              <div
                key={q.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border/70 bg-background/60 p-4"
              >
                <div className="max-w-2xl space-y-1.5">
                  <div className="flex items-center gap-2">
                    <Badge
                      variant={
                        q.status === "PUBLISHED" ? "success" : "warning"
                      }
                    >
                      {q.status}
                    </Badge>
                    <span className="font-mono text-[11px] text-muted-foreground">
                      v{q.latestVersion} · {q.id}
                    </span>
                  </div>
                  <p className="text-sm font-semibold">{q.statement}</p>
                </div>
                {q.status !== "PUBLISHED" && (
                  <Button
                    size="sm"
                    onClick={() => void publishQuestion(q.id)}
                    className="gap-1.5 font-bold"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" /> Publish Revision
                  </Button>
                )}
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {activeTab === "REPORTS" && (
        <Card className="border-border/70 shadow-xs">
          <CardHeader>
            <CardTitle className="text-lg font-extrabold">
              Student Report Moderation Queue
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {reports.map((r) => (
              <div
                key={r.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border/70 bg-background/60 p-4"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Badge
                      variant={
                        r.status === "PENDING"
                          ? "warning"
                          : r.status === "RESOLVED"
                            ? "success"
                            : "outline"
                      }
                    >
                      {r.status}
                    </Badge>
                    <span className="text-xs font-bold text-foreground">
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
                    <Button
                      size="sm"
                      onClick={() => void resolveReport(r.id, "RESOLVED")}
                    >
                      Resolve
                    </Button>
                    <Button
                      size="sm"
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
        <Card className="border-border/70 shadow-xs">
          <CardHeader className="gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle className="text-lg font-extrabold">
                Live Security Audit Trail
              </CardTitle>
              <div
                className="flex gap-1.5"
                role="group"
                aria-label="Filter audit severity"
              >
                {(["ALL", "INFO", "WARN", "CRITICAL"] as const).map((sev) => (
                  <button
                    key={sev}
                    type="button"
                    onClick={() => setSeverityFilter(sev)}
                    className={`rounded-full px-3 py-1 text-[11px] font-bold transition-all ${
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
          <CardContent className="space-y-2">
            {filteredAuditLogs.map((log) => (
              <div
                key={log.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/60 bg-background/60 px-3.5 py-2.5 text-xs"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <Badge
                    variant={
                      log.severity === "CRITICAL"
                        ? "destructive"
                        : log.severity === "WARN"
                          ? "warning"
                          : "success"
                    }
                  >
                    {log.severity}
                  </Badge>
                  <span className="font-mono font-semibold">{log.action}</span>
                  {log.actorEmail && (
                    <span className="text-muted-foreground">
                      ({log.actorEmail})
                    </span>
                  )}
                </div>
                <span className="font-mono text-[11px] text-muted-foreground">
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
