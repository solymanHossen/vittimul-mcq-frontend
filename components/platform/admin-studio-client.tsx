"use client"

import { useEffect, useState } from "react"
import api, { ApiError } from "@/lib/api"
import type { Question, QuestionReport } from "@/types/domain"
import { Button } from "@/components/ui/button"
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

export function AdminStudioClient() {
  const [questions, setQuestions] = useState<Question[]>([])
  const [reports, setReports] = useState<QuestionReport[]>([])
  const [auditLogs, setAuditLogs] = useState<AuditItem[]>([])
  const [error, setError] = useState("")
  const [info, setInfo] = useState("")

  const reload = async () => {
    const [qRes, rRes, aRes] = await Promise.all([
      api.get<{ questions: Question[] }>("/admin/questions"),
      api.get<{ reports: QuestionReport[] }>("/reports"),
      api.get<{ items: AuditItem[] }>("/audit-logs?limit=15"),
    ])
    setQuestions(qRes.data.questions)
    setReports(rRes.data.reports)
    setAuditLogs(aRes.data.items)
  }

  useEffect(() => {
    let active = true
    async function init() {
      const [qRes, rRes, aRes] = await Promise.all([
        api.get<{ questions: Question[] }>("/admin/questions"),
        api.get<{ reports: QuestionReport[] }>("/reports"),
        api.get<{ items: AuditItem[] }>("/audit-logs?limit=15"),
      ])
      if (!active) return
      setQuestions(qRes.data.questions)
      setReports(rRes.data.reports)
      setAuditLogs(aRes.data.items)
    }
    void init()
    return () => {
      active = false
    }
  }, [])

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
      setError(err instanceof ApiError ? err.message : "Failed to update report.")
    }
  }

  return (
    <div className="space-y-6">
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      {info && (
        <Alert>
          <AlertDescription>{info}</AlertDescription>
        </Alert>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg font-bold">
            <Shield className="h-5 w-5 text-primary" /> Question Review & Immutable
            Publish Studio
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
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/60 p-4"
            >
              <div className="max-w-2xl space-y-1">
                <div className="flex items-center gap-2 text-[11px] font-bold">
                  <span className="rounded bg-primary/10 px-2 py-0.5 text-primary">
                    {q.status}
                  </span>
                  <span className="text-muted-foreground">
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

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg font-bold">
            <FileWarning className="h-5 w-5 text-amber-500" /> Student Report
            Moderation Queue
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {reports.map((r) => (
            <div
              key={r.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/60 p-4"
            >
              <div className="space-y-1">
                <span className="text-xs font-bold text-amber-500">
                  {r.reason} · {r.status}
                </span>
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

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg font-bold">
            <ScrollText className="h-5 w-5 text-indigo-500" /> Live Security
            Audit Trail
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {auditLogs.map((log) => (
            <div
              key={log.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/50 px-3 py-2 text-xs"
            >
              <div className="flex items-center gap-2">
                <span
                  className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                    log.severity === "CRITICAL"
                      ? "bg-destructive/15 text-destructive"
                      : log.severity === "WARN"
                        ? "bg-amber-500/15 text-amber-600"
                        : "bg-emerald-500/15 text-emerald-600"
                  }`}
                >
                  {log.severity}
                </span>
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
    </div>
  )
}
