"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import api, { ApiError } from "@/lib/api"
import type {
  Exam,
  ExamCategory,
  OptionKey,
  Question,
  QuestionBankFolder,
  QuestionReport,
  Subject,
  Topic,
} from "@/types/domain"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { StatCard } from "@/components/ui/stat-card"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  BookOpen,
  CheckCircle2,
  Database,
  ExternalLink,
  FilePlus2,
  FolderPlus,
  Layers,
  Plus,
  Search,
  Shield,
  Tags,
  Timer,
  Trash2,
  Users,
} from "lucide-react"

interface AuditItem {
  id: string
  timestamp: string
  action: string
  severity: "INFO" | "WARN" | "CRITICAL"
  actorEmail: string | null
  ip: string
}

interface AdminUserItem {
  id: string
  name: string | null
  email: string
  phone: string | null
  role: string
  isActive: boolean
  targetTrack: string
  categoryName: string | null
  contributorPoints: number
  streakDays: number
  attemptCount: number
  createdAtMs: number
}

interface AdminOverviewStats {
  totalUsers: number
  activeCategories: number
  totalSubjects: number
  totalTopics: number
  publishedQuestions: number
  draftQuestions: number
  totalFolders: number
  totalTestSets: number
  liveExams: number
  totalAttempts: number
  pendingReports: number
}

interface AdminFolderRow extends QuestionBankFolder {
  parentName: string | null
}

interface AdminExamRow extends Exam {
  attemptCount: number
  isArchivePaper: boolean
}

type StudioTab =
  | "QUESTIONS"
  | "CATEGORIES"
  | "CURRICULUM"
  | "QUESTION_BANK"
  | "EXAMS"
  | "USERS"
  | "REPORTS"
  | "AUDIT"

export function AdminStudioClient() {
  const [activeTab, setActiveTab] = useState<StudioTab>("QUESTIONS")
  const [severityFilter, setSeverityFilter] = useState<
    "ALL" | "INFO" | "WARN" | "CRITICAL"
  >("ALL")
  const [questionSearch, setQuestionSearch] = useState("")
  const [questionStatusFilter, setQuestionStatusFilter] = useState<string>("ALL")
  const [userSearch, setUserSearch] = useState("")
  const [showArchiveExams, setShowArchiveExams] = useState(false)

  // Live MySQL State
  const [overview, setOverview] = useState<AdminOverviewStats | null>(null)
  const [questions, setQuestions] = useState<Question[]>([])
  const [categories, setCategories] = useState<ExamCategory[]>([])
  const [subjects, setSubjects] = useState<
    Array<Subject & { topicCount?: number }>
  >([])
  const [topics, setTopics] = useState<
    Array<Topic & { subjectName?: string; questionCount?: number }>
  >([])
  const [qbFolders, setQbFolders] = useState<AdminFolderRow[]>([])
  const [exams, setExams] = useState<AdminExamRow[]>([])
  const [users, setUsers] = useState<AdminUserItem[]>([])
  const [reports, setReports] = useState<QuestionReport[]>([])
  const [auditLogs, setAuditLogs] = useState<AuditItem[]>([])

  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [info, setInfo] = useState("")

  // Dialog states
  const [catDialogOpen, setCatDialogOpen] = useState(false)
  const [editingCat, setEditingCat] = useState<ExamCategory | null>(null)
  const [catName, setCatName] = useState("")
  const [catCode, setCatCode] = useState("")
  const [catDesc, setCatDesc] = useState("")
  const [catOrder, setCatOrder] = useState("1")

  const [subjectDialogOpen, setSubjectDialogOpen] = useState(false)
  const [subjectName, setSubjectName] = useState("")

  const [topicDialogOpen, setTopicDialogOpen] = useState(false)
  const [topicSubjectId, setTopicSubjectId] = useState("")
  const [topicName, setTopicName] = useState("")
  const [topicDesc, setTopicDesc] = useState("")

  const [questionDialogOpen, setQuestionDialogOpen] = useState(false)
  const [qTopicId, setQTopicId] = useState("")
  const [qStatement, setQStatement] = useState("")
  const [qExplanation, setQExplanation] = useState("")
  const [qDifficulty, setQDifficulty] = useState("2")
  const [qSources, setQSources] = useState("")
  const [qOptA, setQOptA] = useState("")
  const [qOptB, setQOptB] = useState("")
  const [qOptC, setQOptC] = useState("")
  const [qOptD, setQOptD] = useState("")
  const [qCorrect, setQCorrect] = useState<OptionKey>("A")
  const [qPublishNow, setQPublishNow] = useState(true)

  const [folderDialogOpen, setFolderDialogOpen] = useState(false)
  const [folderName, setFolderName] = useState("")
  const [folderShortCode, setFolderShortCode] = useState("")
  const [folderSubtitle, setFolderSubtitle] = useState("")
  const [folderCategoryId, setFolderCategoryId] = useState("")
  const [folderParentId, setFolderParentId] = useState<string>("ROOT")

  const [paperDialogOpen, setPaperDialogOpen] = useState(false)
  const [paperFolderId, setPaperFolderId] = useState("")
  const [paperTitle, setPaperTitle] = useState("")
  const [paperSubtitle, setPaperSubtitle] = useState("")
  const [paperUnit, setPaperUnit] = useState("Set 1")
  const [paperYear, setPaperYear] = useState("2025-26")
  const [paperDuration, setPaperDuration] = useState("60")
  const [paperNegCenti, setPaperNegCenti] = useState("25")
  const [paperSelectedQIds, setPaperSelectedQIds] = useState<string[]>([])

  const [examDialogOpen, setExamDialogOpen] = useState(false)
  const [examTitle, setExamTitle] = useState("")
  const [examType, setExamType] = useState<"LIVE_MODEL_TEST" | "PRACTICE">(
    "LIVE_MODEL_TEST"
  )
  const [examCategoryId, setExamCategoryId] = useState("")
  const [examDuration, setExamDuration] = useState("30")
  const [examNegCenti, setExamNegCenti] = useState("25")
  const [examStartsAt, setExamStartsAt] = useState("")
  const [examSelectedQIds, setExamSelectedQIds] = useState<string[]>([])

  const reload = useCallback(async () => {
    const settled = await Promise.allSettled([
      api.get<{ questions: Question[] }>("/admin/questions"),
      api.get<{ reports: QuestionReport[] }>("/reports"),
      api.get<{ items: AuditItem[] }>("/audit-logs?limit=40"),
      api.get<{ stats: AdminOverviewStats }>("/admin/overview"),
      api.get<{ categories: ExamCategory[] }>("/admin/categories"),
      api.get<{
        subjects: Array<Subject & { topicCount?: number }>
        topics: Array<Topic & { subjectName?: string; questionCount?: number }>
      }>("/admin/curriculum"),
      api.get<{ folders: AdminFolderRow[] }>("/admin/question-bank"),
      api.get<{ exams: AdminExamRow[] }>("/admin/exams"),
      api.get<{ users: AdminUserItem[] }>("/admin/users"),
    ])

    const [qR, rR, aR, ovR, catR, curR, qbR, exR, uR] = settled

    if (qR.status === "fulfilled" && Array.isArray(qR.value.data?.questions)) {
      setQuestions(qR.value.data.questions)
    }
    if (rR.status === "fulfilled" && Array.isArray(rR.value.data?.reports)) {
      setReports(rR.value.data.reports)
    }
    if (aR.status === "fulfilled" && Array.isArray(aR.value.data?.items)) {
      setAuditLogs(aR.value.data.items)
    }
    if (ovR.status === "fulfilled" && ovR.value.data?.stats) {
      setOverview(ovR.value.data.stats)
    }
    if (
      catR.status === "fulfilled" &&
      Array.isArray(catR.value.data?.categories)
    ) {
      setCategories(catR.value.data.categories)
    }
    if (curR.status === "fulfilled" && curR.value.data) {
      if (Array.isArray(curR.value.data.subjects)) {
        setSubjects(curR.value.data.subjects)
      }
      if (Array.isArray(curR.value.data.topics)) {
        setTopics(curR.value.data.topics)
      }
    }
    if (qbR.status === "fulfilled" && Array.isArray(qbR.value.data?.folders)) {
      setQbFolders(qbR.value.data.folders)
    }
    if (exR.status === "fulfilled" && Array.isArray(exR.value.data?.exams)) {
      setExams(exR.value.data.exams)
    }
    if (uR.status === "fulfilled" && Array.isArray(uR.value.data?.users)) {
      setUsers(uR.value.data.users)
    }
  }, [])

  useEffect(() => {
    let active = true
    async function init() {
      try {
        await reload()
      } finally {
        if (active) setLoading(false)
      }
    }
    void init()
    return () => {
      active = false
    }
  }, [reload])

  const notifyCategoriesChanged = () => {
    try {
      window.dispatchEvent(new CustomEvent("vittimul:categories-updated"))
    } catch {
      // ignore
    }
  }

  const runAction = async (
    action: () => Promise<void>,
    successMsg: string
  ) => {
    setBusy(true)
    setError("")
    setInfo("")
    try {
      await action()
      setInfo(successMsg)
      await reload()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Operation failed.")
    } finally {
      setBusy(false)
    }
  }

  /* ---- Handlers: Categories ---- */
  const openCreateCategory = () => {
    setEditingCat(null)
    setCatName("")
    setCatCode("")
    setCatDesc("")
    setCatOrder(String(categories.length + 1))
    setCatDialogOpen(true)
  }

  const openEditCategory = (cat: ExamCategory) => {
    setEditingCat(cat)
    setCatName(cat.name)
    setCatCode(cat.code)
    setCatDesc(cat.description)
    setCatOrder(String(cat.order))
    setCatDialogOpen(true)
  }

  const saveCategory = async () => {
    if (!catName.trim()) return
    await runAction(async () => {
      if (editingCat) {
        await api.patch(`/admin/categories/${editingCat.id}`, {
          name: catName.trim(),
          code: catCode.trim() || undefined,
          description: catDesc.trim(),
          order: Number(catOrder) || 0,
        })
      } else {
        await api.post("/admin/categories", {
          name: catName.trim(),
          code: catCode.trim() || undefined,
          description: catDesc.trim(),
          order: Number(catOrder) || categories.length + 1,
          isActive: true,
        })
      }
      setCatDialogOpen(false)
      notifyCategoriesChanged()
    }, editingCat ? "Category updated across the platform." : "New dynamic category added.")
  }

  const toggleCategoryActive = async (cat: ExamCategory) => {
    await runAction(async () => {
      await api.patch(`/admin/categories/${cat.id}`, {
        isActive: !cat.isActive,
      })
      notifyCategoriesChanged()
    }, `${cat.name} ${cat.isActive ? "paused" : "activated"}.`)
  }

  const deleteCategory = async (cat: ExamCategory) => {
    await runAction(async () => {
      await api.delete(`/admin/categories/${cat.id}`)
      notifyCategoriesChanged()
    }, `Category "${cat.name}" removed.`)
  }

  /* ---- Handlers: Curriculum ---- */
  const createSubject = async () => {
    if (!subjectName.trim()) return
    await runAction(async () => {
      await api.post("/admin/curriculum", {
        entity: "SUBJECT",
        name: subjectName.trim(),
      })
      setSubjectName("")
      setSubjectDialogOpen(false)
    }, "Subject created.")
  }

  const createTopic = async () => {
    if (!topicSubjectId || !topicName.trim()) return
    await runAction(async () => {
      await api.post("/admin/curriculum", {
        entity: "TOPIC",
        subjectId: topicSubjectId,
        name: topicName.trim(),
        description: topicDesc.trim(),
      })
      setTopicName("")
      setTopicDesc("")
      setTopicDialogOpen(false)
    }, "Topic / chapter created.")
  }

  /* ---- Handlers: Questions ---- */
  const createQuestion = async () => {
    if (!qTopicId || !qStatement.trim() || !qOptA.trim() || !qOptB.trim()) return
    const opts: Array<{
      optionKey: OptionKey
      label: string
      isCorrect: boolean
    }> = [
      { optionKey: "A", label: qOptA.trim(), isCorrect: qCorrect === "A" },
      { optionKey: "B", label: qOptB.trim(), isCorrect: qCorrect === "B" },
      ...(qOptC.trim()
        ? [{ optionKey: "C" as const, label: qOptC.trim(), isCorrect: qCorrect === "C" }]
        : []),
      ...(qOptD.trim()
        ? [{ optionKey: "D" as const, label: qOptD.trim(), isCorrect: qCorrect === "D" }]
        : []),
    ]
    await runAction(async () => {
      await api.post("/admin/questions", {
        topicId: qTopicId,
        statement: qStatement.trim(),
        explanation: qExplanation.trim() || "Verified explanation.",
        difficulty: Number(qDifficulty) || 2,
        examSourceNames: qSources
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        options: opts,
        publishImmediately: qPublishNow,
      })
      setQStatement("")
      setQExplanation("")
      setQOptA("")
      setQOptB("")
      setQOptC("")
      setQOptD("")
      setQSources("")
      setQuestionDialogOpen(false)
    }, qPublishNow ? "Question created and published." : "Question draft submitted for review.")
  }

  const publishQuestion = async (id: string) => {
    await runAction(async () => {
      await api.post(`/admin/questions/${id}/publish`)
    }, "Question published.")
  }

  const archiveQuestion = async (id: string) => {
    await runAction(async () => {
      await api.delete(`/admin/questions?id=${encodeURIComponent(id)}`)
    }, "Question archived.")
  }

  /* ---- Handlers: Question Bank Hierarchy ---- */
  const createQbFolder = async () => {
    if (!folderName.trim() || !folderShortCode.trim() || !folderCategoryId) return
    await runAction(async () => {
      await api.post("/admin/question-bank", {
        entity: "FOLDER",
        name: folderName.trim(),
        shortCode: folderShortCode.trim(),
        subtitle: folderSubtitle.trim() || `${folderName.trim()} archive`,
        categoryId: folderCategoryId,
        parentId: folderParentId === "ROOT" ? null : folderParentId,
      })
      setFolderName("")
      setFolderShortCode("")
      setFolderSubtitle("")
      setFolderParentId("ROOT")
      setFolderDialogOpen(false)
    }, "Question bank folder created.")
  }

  const createQbPaper = async () => {
    if (!paperFolderId || !paperTitle.trim()) return
    await runAction(async () => {
      await api.post("/admin/question-bank", {
        entity: "PAPER",
        folderId: paperFolderId,
        title: paperTitle.trim(),
        subtitle: paperSubtitle.trim(),
        unitCode: paperUnit.trim() || "Set",
        year: paperYear.trim() || "2025",
        durationMin: Number(paperDuration) || 60,
        negativeMarkCenti: Number(paperNegCenti) || 25,
        questionIds: paperSelectedQIds,
      })
      setPaperTitle("")
      setPaperSubtitle("")
      setPaperSelectedQIds([])
      setPaperDialogOpen(false)
    }, "Reusable test set created and linked to a canonical exam.")
  }

  /* ---- Handlers: Live Exams ---- */
  const createLiveExam = async () => {
    if (!examTitle.trim() || !examCategoryId) return
    await runAction(async () => {
      await api.post("/admin/exams", {
        title: examTitle.trim(),
        type: examType,
        categoryId: examCategoryId,
        durationMin: Number(examDuration) || 30,
        marksPerCorrectCenti: 100,
        negativeMarkCenti: Number(examNegCenti) || 25,
        startsAtIso: examStartsAt ? new Date(examStartsAt).toISOString() : null,
        questionIds: examSelectedQIds,
      })
      setExamTitle("")
      setExamStartsAt("")
      setExamSelectedQIds([])
      setExamDialogOpen(false)
    }, "Exam created and published.")
  }

  const toggleExamStatus = async (exam: AdminExamRow) => {
    const nextStatus = exam.status === "PUBLISHED" ? "ARCHIVED" : "PUBLISHED"
    await runAction(async () => {
      await api.patch("/admin/exams", { id: exam.id, status: nextStatus })
    }, `Exam marked as ${nextStatus}.`)
  }

  /* ---- Handlers: Users & Reports ---- */
  const updateUserRole = async (userId: string, role: string) => {
    await runAction(async () => {
      await api.patch("/admin/users", { id: userId, role })
    }, `User role updated to ${role}.`)
  }

  const toggleUserActive = async (u: AdminUserItem) => {
    await runAction(async () => {
      await api.patch("/admin/users", { id: u.id, isActive: !u.isActive })
    }, `User ${u.isActive ? "suspended" : "reactivated"}.`)
  }

  const resolveReport = async (id: string, status: "RESOLVED" | "REJECTED") => {
    await runAction(async () => {
      await api.patch(`/reports/${id}`, {
        status,
        resolutionNote: `Marked ${status} by Admin`,
      })
    }, `Report ${status.toLowerCase()}.`)
  }

  /* ---- Derived / Filtered Collections ---- */
  const publishedQuestions = useMemo(
    () => questions.filter((q) => q.status === "PUBLISHED"),
    [questions]
  )

  const filteredQuestions = useMemo(() => {
    const q = questionSearch.trim().toLowerCase()
    return questions.filter((item) => {
      if (
        questionStatusFilter !== "ALL" &&
        item.status !== questionStatusFilter
      ) {
        return false
      }
      if (!q) return true
      return (
        item.statement.toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q)
      )
    })
  }, [questions, questionSearch, questionStatusFilter])

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase()
    if (!q) return users
    return users.filter(
      (u) =>
        (u.name ?? "").toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.phone ?? "").toLowerCase().includes(q) ||
        u.role.toLowerCase().includes(q)
    )
  }, [users, userSearch])

  const filteredExams = useMemo(
    () =>
      showArchiveExams ? exams : exams.filter((e) => !e.isArchivePaper),
    [exams, showArchiveExams]
  )

  const filteredAuditLogs = useMemo(() => {
    if (severityFilter === "ALL") return auditLogs
    return auditLogs.filter((l) => l.severity === severityFilter)
  }, [auditLogs, severityFilter])

  const toggleMultiId = (
    list: string[],
    setter: (next: string[]) => void,
    id: string
  ) => {
    setter(list.includes(id) ? list.filter((x) => x !== id) : [...list, id])
  }

  if (loading) {
    return (
      <div className="space-y-6" aria-label="Loading Admin">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-28 rounded-2xl" />
          ))}
        </div>
        <Skeleton className="h-12 w-full rounded-2xl" />
        <Skeleton className="h-80 w-full rounded-2xl" />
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
        <Alert className="border-border bg-secondary text-foreground">
          <AlertDescription className="font-medium">{info}</AlertDescription>
        </Alert>
      )}

      {/* Real-Time Overview KPI Strip */}
      {overview && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            label="Users & Categories"
            value={`${overview.totalUsers} Users`}
            hint={`${overview.activeCategories} active dynamic categories`}
          />
          <StatCard
            label="Reusable Question Pool"
            value={`${overview.publishedQuestions} Published`}
            hint={`${overview.draftQuestions} drafts · ${overview.totalSubjects} subjects / ${overview.totalTopics} topics`}
          />
          <StatCard
            label="Question Bank Vault"
            value={`${overview.totalTestSets} Test Sets`}
            hint={`Across ${overview.totalFolders} hierarchical folders`}
          />
          <StatCard
            label="Exams & Moderation"
            value={`${overview.liveExams} Active Exams`}
            hint={`${overview.totalAttempts} attempts · ${overview.pendingReports} pending reports`}
          />
        </div>
      )}

      {/* Official shadcn Tabs Command Center */}
      <Tabs
        value={activeTab}
        onValueChange={(v) => setActiveTab(v as StudioTab)}
        className="space-y-6"
      >
        <div className="overflow-x-auto pb-1">
          <TabsList
            aria-label="Admin sections"
            className="inline-flex h-auto flex-wrap gap-1 rounded-2xl border border-border bg-secondary/70 p-1.5"
          >
            <TabsTrigger value="QUESTIONS" className="gap-1.5 rounded-xl px-3.5 py-2 text-xs sm:text-sm">
              <Layers className="size-3.5" />
              Questions
              {draftQuestions > 0 && (
                <Badge variant="secondary" className="rounded-full px-1.5 py-0 text-[10px]">
                  {draftQuestions}
                </Badge>
              )}
            </TabsTrigger>
            <TabsTrigger value="CATEGORIES" className="gap-1.5 rounded-xl px-3.5 py-2 text-xs sm:text-sm">
              <Tags className="size-3.5" />
              Categories
              <Badge variant="secondary" className="rounded-full px-1.5 py-0 text-[10px]">
                {categories.length}
              </Badge>
            </TabsTrigger>
            <TabsTrigger value="CURRICULUM" className="gap-1.5 rounded-xl px-3.5 py-2 text-xs sm:text-sm">
              <BookOpen className="size-3.5" />
              Curriculum
            </TabsTrigger>
            <TabsTrigger value="QUESTION_BANK" className="gap-1.5 rounded-xl px-3.5 py-2 text-xs sm:text-sm">
              <Database className="size-3.5" />
              Question Bank
            </TabsTrigger>
            <TabsTrigger value="EXAMS" className="gap-1.5 rounded-xl px-3.5 py-2 text-xs sm:text-sm">
              <Timer className="size-3.5" />
              Exams
            </TabsTrigger>
            <TabsTrigger value="USERS" className="gap-1.5 rounded-xl px-3.5 py-2 text-xs sm:text-sm">
              <Users className="size-3.5" />
              Users
            </TabsTrigger>
            <TabsTrigger value="REPORTS" className="gap-1.5 rounded-xl px-3.5 py-2 text-xs sm:text-sm">
              Reports
              {pendingReports > 0 && (
                <Badge variant="destructive" className="rounded-full px-1.5 py-0 text-[10px]">
                  {pendingReports}
                </Badge>
              )}
            </TabsTrigger>
            <TabsTrigger value="AUDIT" className="gap-1.5 rounded-xl px-3.5 py-2 text-xs sm:text-sm">
              <Shield className="size-3.5" />
              Security Audit Trail
            </TabsTrigger>
          </TabsList>
        </div>

        {/* =================================================================== */}
        {/* TAB 1: QUESTIONS POOL & AUTHORING                                   */}
        {/* =================================================================== */}
        <TabsContent value="QUESTIONS">
          <Card className="rounded-2xl">
            <CardHeader className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div>
                <CardTitle>Question Bank Authoring &amp; Review</CardTitle>
                <CardDescription>
                  Create reusable Bangla &amp; English MCQs, review drafts, and
                  mint immutable published revisions.
                </CardDescription>
              </div>
              <Button
                type="button"
                className="rounded-full"
                onClick={() => {
                  if (!qTopicId && topics[0]) setQTopicId(topics[0].id)
                  setQuestionDialogOpen(true)
                }}
              >
                <Plus className="size-4" />
                New Question
              </Button>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div className="relative w-full sm:w-80">
                  <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={questionSearch}
                    onChange={(e) => setQuestionSearch(e.target.value)}
                    placeholder="Search questions..."
                    className="h-9 rounded-full pl-9 text-sm"
                  />
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {["ALL", "PUBLISHED", "IN_REVIEW", "DRAFT"].map((st) => (
                    <Button
                      key={st}
                      type="button"
                      size="sm"
                      variant={
                        questionStatusFilter === st ? "default" : "outline"
                      }
                      className="h-8 rounded-full px-3 text-xs"
                      onClick={() => setQuestionStatusFilter(st)}
                    >
                      {st}
                    </Button>
                  ))}
                </div>
              </div>

              <div className="space-y-3">
                {filteredQuestions.map((q) => (
                  <div
                    key={q.id}
                    className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-border bg-secondary/20 p-4"
                  >
                    <div className="max-w-3xl space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge
                          variant={
                            q.status === "PUBLISHED" ? "secondary" : "default"
                          }
                          className="rounded-full text-[11px]"
                        >
                          {q.status}
                        </Badge>
                        <Badge
                          variant="outline"
                          className="rounded-full text-[11px]"
                        >
                          Diff {q.difficulty}/5
                        </Badge>
                        <span className="font-mono text-xs text-muted-foreground">
                          v{q.latestVersion} · {q.id}
                        </span>
                      </div>
                      <p className="text-sm font-medium leading-relaxed text-foreground sm:text-base">
                        {q.statement}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {q.status !== "PUBLISHED" && (
                        <Button
                          size="sm"
                          className="rounded-full"
                          disabled={busy}
                          onClick={() => void publishQuestion(q.id)}
                        >
                          Publish Revision
                        </Button>
                      )}
                      <Button
                        size="icon"
                        variant="ghost"
                        className="size-8 rounded-full text-muted-foreground hover:text-destructive"
                        aria-label={`Archive ${q.id}`}
                        disabled={busy}
                        onClick={() => void archiveQuestion(q.id)}
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* =================================================================== */}
        {/* TAB 2: 100% DYNAMIC EXAM CATEGORIES                                 */}
        {/* =================================================================== */}
        <TabsContent value="CATEGORIES">
          <Card className="rounded-2xl">
            <CardHeader className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div>
                <CardTitle>Dynamic Exam Categories &amp; Tracks</CardTitle>
                <CardDescription>
                  Zero hardcoded categories. Add, edit, reorder, or pause
                  categories here — changes apply live across the Track Picker,
                  Question Bank, and Live Exams.
                </CardDescription>
              </div>
              <Button
                type="button"
                className="rounded-full"
                onClick={openCreateCategory}
              >
                <Plus className="size-4" />
                Add Category
              </Button>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto rounded-xl border border-border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-16">Order</TableHead>
                      <TableHead>Category Name</TableHead>
                      <TableHead>Code</TableHead>
                      <TableHead>Folders / Exams</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {categories.map((cat) => (
                      <TableRow key={cat.id}>
                        <TableCell className="font-mono text-xs text-muted-foreground">
                          #{cat.order}
                        </TableCell>
                        <TableCell>
                          <p className="font-medium text-foreground">
                            {cat.name}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {cat.description || cat.slug}
                          </p>
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant="outline"
                            className="rounded-full font-mono text-[11px]"
                          >
                            {cat.code}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {cat.folderCount ?? 0} folders · {cat.examCount ?? 0}{" "}
                          exams
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={cat.isActive ? "default" : "secondary"}
                            className="rounded-full text-[11px]"
                          >
                            {cat.isActive ? "Active" : "Paused"}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-8 rounded-full px-3 text-xs"
                              onClick={() => openEditCategory(cat)}
                            >
                              Edit
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-8 rounded-full px-3 text-xs"
                              disabled={busy}
                              onClick={() => void toggleCategoryActive(cat)}
                            >
                              {cat.isActive ? "Pause" : "Activate"}
                            </Button>
                            <Button
                              size="icon"
                              variant="ghost"
                              className="size-8 rounded-full text-muted-foreground hover:text-destructive"
                              aria-label={`Delete ${cat.name}`}
                              disabled={busy}
                              onClick={() => void deleteCategory(cat)}
                            >
                              <Trash2 className="size-4" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* =================================================================== */}
        {/* TAB 3: CURRICULUM (SUBJECTS & TOPICS)                               */}
        {/* =================================================================== */}
        <TabsContent value="CURRICULUM">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card className="rounded-2xl">
              <CardHeader className="flex flex-row items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-lg">
                    Subjects ({subjects.length})
                  </CardTitle>
                  <CardDescription>
                    Core study subjects shared across Study Materials &amp; Quick
                    Practice.
                  </CardDescription>
                </div>
                <Button
                  size="sm"
                  className="rounded-full"
                  onClick={() => setSubjectDialogOpen(true)}
                >
                  <Plus className="size-4" />
                  Add Subject
                </Button>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {subjects.map((sub) => (
                  <div
                    key={sub.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-border bg-secondary/20 px-4 py-3"
                  >
                    <div>
                      <p className="text-sm font-semibold text-foreground">
                        {sub.name}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {sub.topicCount ?? 0} chapters · {sub.slug}
                      </p>
                    </div>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="size-8 rounded-full text-muted-foreground hover:text-destructive"
                      disabled={busy}
                      onClick={() =>
                        void runAction(async () => {
                          await api.delete(
                            `/admin/curriculum?entity=SUBJECT&id=${encodeURIComponent(sub.id)}`
                          )
                        }, "Subject removed.")
                      }
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                ))}
              </CardContent>
            </Card>

            <Card className="rounded-2xl">
              <CardHeader className="flex flex-row items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-lg">
                    Topics / Chapters ({topics.length})
                  </CardTitle>
                  <CardDescription>
                    Granular topics used for FSRS mastery tracking &amp; question
                    tagging.
                  </CardDescription>
                </div>
                <Button
                  size="sm"
                  className="rounded-full"
                  onClick={() => {
                    if (!topicSubjectId && subjects[0]) {
                      setTopicSubjectId(subjects[0].id)
                    }
                    setTopicDialogOpen(true)
                  }}
                >
                  <Plus className="size-4" />
                  Add Topic
                </Button>
              </CardHeader>
              <CardContent>
                <ScrollArea className="h-[420px] pr-3">
                  <div className="space-y-2.5">
                    {topics.map((top) => (
                      <div
                        key={top.id}
                        className="flex items-center justify-between gap-3 rounded-xl border border-border bg-secondary/20 px-4 py-3"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-sm font-semibold text-foreground">
                              {top.name}
                            </p>
                            <Badge
                              variant="outline"
                              className="rounded-full text-[10px]"
                            >
                              {top.subjectName}
                            </Badge>
                          </div>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            {top.questionCount ?? 0} questions ·{" "}
                            {top.description || top.slug}
                          </p>
                        </div>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="size-8 shrink-0 rounded-full text-muted-foreground hover:text-destructive"
                          disabled={busy}
                          onClick={() =>
                            void runAction(async () => {
                              await api.delete(
                                `/admin/curriculum?entity=TOPIC&id=${encodeURIComponent(top.id)}`
                              )
                            }, "Topic removed.")
                          }
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      </div>
                    ))}
                  </div>
                </ScrollArea>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* =================================================================== */}
        {/* TAB 4: HIERARCHICAL QUESTION BANK & REUSABLE TEST SETS              */}
        {/* =================================================================== */}
        <TabsContent value="QUESTION_BANK">
          <Card className="rounded-2xl">
            <CardHeader className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div>
                <CardTitle>
                  Hierarchical Question Bank &amp; Reusable Test Sets
                </CardTitle>
                <CardDescription>
                  Build infinite-depth nested folders under any dynamic category
                  and attach reusable canonical practice exams.
                </CardDescription>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  className="rounded-full"
                  onClick={() => {
                    if (!folderCategoryId && categories[0]) {
                      setFolderCategoryId(categories[0].id)
                    }
                    setFolderDialogOpen(true)
                  }}
                >
                  <FolderPlus className="size-4" />
                  New Folder
                </Button>
                <Button
                  type="button"
                  className="rounded-full"
                  onClick={() => {
                    if (!paperFolderId && qbFolders[0]) {
                      setPaperFolderId(qbFolders[0].id)
                    }
                    setPaperDialogOpen(true)
                  }}
                >
                  <FilePlus2 className="size-4" />
                  New Test Set
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto rounded-xl border border-border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Folder Hierarchy</TableHead>
                      <TableHead>Category</TableHead>
                      <TableHead>Code</TableHead>
                      <TableHead>Subfolders / Sets</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {qbFolders.map((folder) => (
                      <TableRow key={folder.id}>
                        <TableCell>
                          <div
                            style={{
                              paddingLeft: `${(folder.depth ?? 0) * 18}px`,
                            }}
                          >
                            <p className="font-medium text-foreground">
                              {(folder.depth ?? 0) > 0 ? "↳ " : ""}
                              {folder.name}
                            </p>
                            <p className="font-mono text-[11px] text-muted-foreground">
                              {folder.path}
                            </p>
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant="secondary"
                            className="rounded-full text-[11px]"
                          >
                            {folder.categoryName ?? folder.category}
                          </Badge>
                        </TableCell>
                        <TableCell className="font-mono text-xs">
                          {folder.shortCode}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {folder.childFolderCount ?? 0} folders ·{" "}
                          {folder.paperCount} sets
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <Button
                              asChild
                              size="sm"
                              variant="outline"
                              className="h-8 rounded-full px-3 text-xs"
                            >
                              <Link href={`/question-bank/${folder.id}`}>
                                Open
                                <ExternalLink className="size-3" />
                              </Link>
                            </Button>
                            <Button
                              size="icon"
                              variant="ghost"
                              className="size-8 rounded-full text-muted-foreground hover:text-destructive"
                              disabled={busy}
                              onClick={() =>
                                void runAction(async () => {
                                  await api.delete(
                                    `/admin/question-bank?entity=FOLDER&id=${encodeURIComponent(folder.id)}`
                                  )
                                }, "Folder archived.")
                              }
                            >
                              <Trash2 className="size-4" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* =================================================================== */}
        {/* TAB 5: LIVE & SCHEDULED EXAMS BUILDER                               */}
        {/* =================================================================== */}
        <TabsContent value="EXAMS">
          <Card className="rounded-2xl">
            <CardHeader className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div>
                <CardTitle>Live Model Tests &amp; Scheduled Exams</CardTitle>
                <CardDescription>
                  Publish immediate Live Model Tests or set a future start time
                  to schedule Upcoming Exams dynamically.
                </CardDescription>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant={showArchiveExams ? "secondary" : "outline"}
                  className="rounded-full text-xs"
                  onClick={() => setShowArchiveExams((v) => !v)}
                >
                  {showArchiveExams
                    ? "Hiding Archive Papers: OFF"
                    : "Show Question Bank Exams"}
                </Button>
                <Button
                  type="button"
                  className="rounded-full"
                  onClick={() => {
                    if (!examCategoryId && categories[0]) {
                      setExamCategoryId(categories[0].id)
                    }
                    setExamDialogOpen(true)
                  }}
                >
                  <Plus className="size-4" />
                  Create Live Exam
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto rounded-xl border border-border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Exam Title</TableHead>
                      <TableHead>Category</TableHead>
                      <TableHead>Questions / Duration</TableHead>
                      <TableHead>Attempts</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredExams.map((ex) => (
                      <TableRow key={ex.id}>
                        <TableCell>
                          <p className="font-medium text-foreground">
                            {ex.title}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {ex.type}
                            {ex.startsAtMs
                              ? ` · Starts ${new Date(ex.startsAtMs).toLocaleString()}`
                              : ""}
                          </p>
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant="outline"
                            className="rounded-full text-[11px]"
                          >
                            {ex.categoryName ?? ex.targetTrack}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {ex.questionIds.length} Qs · {ex.durationMin} min
                        </TableCell>
                        <TableCell className="font-mono text-xs">
                          {ex.attemptCount}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={
                              ex.status === "PUBLISHED" ? "default" : "secondary"
                            }
                            className="rounded-full text-[11px]"
                          >
                            {ex.status}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <Button
                              asChild
                              size="sm"
                              variant="outline"
                              className="h-8 rounded-full px-3 text-xs"
                            >
                              <Link href={`/exams/${ex.id}`}>Open</Link>
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-8 rounded-full px-3 text-xs"
                              disabled={busy}
                              onClick={() => void toggleExamStatus(ex)}
                            >
                              {ex.status === "PUBLISHED"
                                ? "Archive"
                                : "Publish"}
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* =================================================================== */}
        {/* TAB 6: USERS & ROLE MANAGEMENT                                      */}
        {/* =================================================================== */}
        <TabsContent value="USERS">
          <Card className="rounded-2xl">
            <CardHeader className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div>
                <CardTitle>User Directory &amp; Role Management</CardTitle>
                <CardDescription>
                  Manage student, teacher, moderator, and admin permissions
                  directly in MySQL.
                </CardDescription>
              </div>
              <div className="relative w-full sm:w-72">
                <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Search users..."
                  className="h-9 rounded-full pl-9 text-sm"
                />
              </div>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto rounded-xl border border-border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>User</TableHead>
                      <TableHead>Role</TableHead>
                      <TableHead>Activity</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Action</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredUsers.map((u) => (
                      <TableRow key={u.id}>
                        <TableCell>
                          <p className="font-medium text-foreground">
                            {u.name || "Unnamed"}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {u.email}
                            {u.phone ? ` · ${u.phone}` : ""}
                          </p>
                        </TableCell>
                        <TableCell>
                          <Select
                            value={u.role}
                            onValueChange={(val) =>
                              void updateUserRole(u.id, val)
                            }
                          >
                            <SelectTrigger className="h-8 w-36 rounded-full text-xs">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {[
                                "STUDENT",
                                "TEACHER",
                                "INSTRUCTOR",
                                "MODERATOR",
                                "ADMIN",
                              ].map((role) => (
                                <SelectItem key={role} value={role}>
                                  {role}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {u.contributorPoints} XP · {u.attemptCount} exams ·{" "}
                          {u.streakDays}d streak
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={u.isActive ? "default" : "destructive"}
                            className="rounded-full text-[11px]"
                          >
                            {u.isActive ? "Active" : "Suspended"}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-8 rounded-full px-3 text-xs"
                            disabled={busy}
                            onClick={() => void toggleUserActive(u)}
                          >
                            {u.isActive ? "Suspend" : "Activate"}
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* =================================================================== */}
        {/* TAB 7: STUDENT QUESTION REPORTS                                     */}
        {/* =================================================================== */}
        <TabsContent value="REPORTS">
          <Card className="rounded-2xl">
            <CardHeader>
              <CardTitle>Student Reports</CardTitle>
              <CardDescription>
                Review flagged questions and persist resolutions in MySQL.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {reports.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">
                  No student reports filed yet.
                </p>
              ) : (
                reports.map((r) => (
                  <div
                    key={r.id}
                    className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-border bg-secondary/20 p-5"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-2">
                        <Badge
                          variant={
                            r.status === "PENDING" ? "destructive" : "secondary"
                          }
                          className="rounded-full text-[11px]"
                        >
                          {r.status}
                        </Badge>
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
                        <Button
                          size="sm"
                          className="rounded-full"
                          disabled={busy}
                          onClick={() => void resolveReport(r.id, "RESOLVED")}
                        >
                          <CheckCircle2 className="size-3.5" />
                          Resolve
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="rounded-full"
                          disabled={busy}
                          onClick={() => void resolveReport(r.id, "REJECTED")}
                        >
                          Reject
                        </Button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* =================================================================== */}
        {/* TAB 8: SECURITY AUDIT TRAIL                                         */}
        {/* =================================================================== */}
        <TabsContent value="AUDIT">
          <Card className="rounded-2xl">
            <CardHeader className="gap-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <CardTitle>Security Audit Trail</CardTitle>
                  <CardDescription>
                    Real-time log of auth, RBAC, and administrative mutations.
                  </CardDescription>
                </div>
                <div
                  className="flex gap-2"
                  role="group"
                  aria-label="Filter audit severity"
                >
                  {(["ALL", "INFO", "WARN", "CRITICAL"] as const).map((sev) => (
                    <Button
                      key={sev}
                      type="button"
                      size="sm"
                      variant={severityFilter === sev ? "default" : "secondary"}
                      className="h-8 rounded-full px-3.5 text-xs"
                      onClick={() => setSeverityFilter(sev)}
                    >
                      {sev}
                    </Button>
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
                        log.severity === "CRITICAL"
                          ? "destructive"
                          : "secondary"
                      }
                      className="rounded-full text-[11px]"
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
        </TabsContent>
      </Tabs>

      {/* ==================== DIALOGS (Official shadcn Dialog) ==================== */}

      {/* 1. Dynamic Category Create / Edit Dialog */}
      <Dialog open={catDialogOpen} onOpenChange={setCatDialogOpen}>
        <DialogContent className="rounded-2xl sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {editingCat ? "Edit Category" : "Create Dynamic Category"}
            </DialogTitle>
            <DialogDescription>
              Categories power the top-bar track picker, Question Bank filters,
              and Live Exams automatically.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label htmlFor="cat-name">Category Name</Label>
              <Input
                id="cat-name"
                value={catName}
                onChange={(e) => setCatName(e.target.value)}
                placeholder="e.g. HSC Science, Medical & Dental, IELTS"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="cat-code">Short Code</Label>
                <Input
                  id="cat-code"
                  value={catCode}
                  onChange={(e) => setCatCode(e.target.value)}
                  placeholder="e.g. HSC_SCI"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cat-order">Display Order</Label>
                <Input
                  id="cat-order"
                  type="number"
                  value={catOrder}
                  onChange={(e) => setCatOrder(e.target.value)}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cat-desc">Description</Label>
              <Textarea
                id="cat-desc"
                value={catDesc}
                onChange={(e) => setCatDesc(e.target.value)}
                placeholder="Short description shown to students"
                rows={2}
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              className="rounded-full"
              onClick={() => setCatDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button
              className="rounded-full"
              disabled={busy || !catName.trim()}
              onClick={() => void saveCategory()}
            >
              {editingCat ? "Save Changes" : "Create Category"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 2. Create Subject Dialog */}
      <Dialog open={subjectDialogOpen} onOpenChange={setSubjectDialogOpen}>
        <DialogContent className="rounded-2xl sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Add New Subject</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <Label htmlFor="sub-name">Subject Name</Label>
            <Input
              id="sub-name"
              value={subjectName}
              onChange={(e) => setSubjectName(e.target.value)}
              placeholder="e.g. উচ্চতর গণিত (Higher Math)"
            />
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              className="rounded-full"
              onClick={() => setSubjectDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button
              className="rounded-full"
              disabled={busy || !subjectName.trim()}
              onClick={() => void createSubject()}
            >
              Create Subject
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 3. Create Topic Dialog */}
      <Dialog open={topicDialogOpen} onOpenChange={setTopicDialogOpen}>
        <DialogContent className="rounded-2xl sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Add Topic / Chapter</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="space-y-1.5">
              <Label>Parent Subject</Label>
              <Select value={topicSubjectId} onValueChange={setTopicSubjectId}>
                <SelectTrigger>
                  <SelectValue placeholder="Choose subject" />
                </SelectTrigger>
                <SelectContent>
                  {subjects.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="top-name">Chapter Name</Label>
              <Input
                id="top-name"
                value={topicName}
                onChange={(e) => setTopicName(e.target.value)}
                placeholder="e.g. জৈব রসায়ন (Organic Chemistry)"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="top-desc">Description</Label>
              <Textarea
                id="top-desc"
                value={topicDesc}
                onChange={(e) => setTopicDesc(e.target.value)}
                rows={2}
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              className="rounded-full"
              onClick={() => setTopicDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button
              className="rounded-full"
              disabled={busy || !topicSubjectId || !topicName.trim()}
              onClick={() => void createTopic()}
            >
              Create Topic
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 4. Create Question Dialog */}
      <Dialog open={questionDialogOpen} onOpenChange={setQuestionDialogOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto rounded-2xl sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Author Reusable MCQ Question</DialogTitle>
            <DialogDescription>
              Published questions are immediately reusable across Quick
              Practice, Question Bank sets, Live Exams, and Spaced Review.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Topic / Chapter</Label>
                <Select value={qTopicId} onValueChange={setQTopicId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select topic" />
                  </SelectTrigger>
                  <SelectContent>
                    {topics.map((t) => (
                      <SelectItem key={t.id} value={t.id}>
                        {t.subjectName} — {t.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Difficulty (1–5)</Label>
                <Select value={qDifficulty} onValueChange={setQDifficulty}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {["1", "2", "3", "4", "5"].map((d) => (
                      <SelectItem key={d} value={d}>
                        Level {d}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="q-stmt">Question Statement</Label>
              <Textarea
                id="q-stmt"
                value={qStatement}
                onChange={(e) => setQStatement(e.target.value)}
                placeholder="Write the MCQ statement in Bangla or English..."
                rows={3}
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="q-a">Option A</Label>
                <Input
                  id="q-a"
                  value={qOptA}
                  onChange={(e) => setQOptA(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="q-b">Option B</Label>
                <Input
                  id="q-b"
                  value={qOptB}
                  onChange={(e) => setQOptB(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="q-c">Option C</Label>
                <Input
                  id="q-c"
                  value={qOptC}
                  onChange={(e) => setQOptC(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="q-d">Option D</Label>
                <Input
                  id="q-d"
                  value={qOptD}
                  onChange={(e) => setQOptD(e.target.value)}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Correct Option</Label>
                <Select
                  value={qCorrect}
                  onValueChange={(v) => setQCorrect(v as OptionKey)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(["A", "B", "C", "D"] as const).map((k) => (
                      <SelectItem key={k} value={k}>
                        Option {k}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="q-src">Exam Source Tags (comma-separated)</Label>
                <Input
                  id="q-src"
                  value={qSources}
                  onChange={(e) => setQSources(e.target.value)}
                  placeholder="46th BCS, Dental 2024-25"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="q-exp">Detailed Explanation</Label>
              <Textarea
                id="q-exp"
                value={qExplanation}
                onChange={(e) => setQExplanation(e.target.value)}
                rows={2}
              />
            </div>

            <label className="flex items-center gap-2 text-sm text-foreground">
              <input
                type="checkbox"
                checked={qPublishNow}
                onChange={(e) => setQPublishNow(e.target.checked)}
                className="size-4 rounded border-border"
              />
              Publish immediately (mint v1 immutable revision now)
            </label>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              className="rounded-full"
              onClick={() => setQuestionDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button
              className="rounded-full"
              disabled={busy || !qTopicId || !qStatement.trim() || !qOptA.trim() || !qOptB.trim()}
              onClick={() => void createQuestion()}
            >
              Save Question
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 5. Create Nested Question Bank Folder Dialog */}
      <Dialog open={folderDialogOpen} onOpenChange={setFolderDialogOpen}>
        <DialogContent className="rounded-2xl sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Create Question Bank Folder</DialogTitle>
            <DialogDescription>
              Create a root vault or nest inside any existing folder at
              unlimited depth.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="space-y-1.5">
              <Label>Dynamic Category</Label>
              <Select
                value={folderCategoryId}
                onValueChange={setFolderCategoryId}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Choose dynamic category" />
                </SelectTrigger>
                <SelectContent>
                  {categories.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name} ({c.code})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Parent Folder (Optional Nesting)</Label>
              <Select value={folderParentId} onValueChange={setFolderParentId}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ROOT">Root (Top Level Vault)</SelectItem>
                  {qbFolders.map((f) => (
                    <SelectItem key={f.id} value={f.id}>
                      {"— ".repeat(f.depth ?? 0)}
                      {f.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-2 space-y-1.5">
                <Label htmlFor="f-name">Folder Name</Label>
                <Input
                  id="f-name"
                  value={folderName}
                  onChange={(e) => setFolderName(e.target.value)}
                  placeholder="e.g. AFMC Question Bank"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="f-code">Short Code</Label>
                <Input
                  id="f-code"
                  value={folderShortCode}
                  onChange={(e) => setFolderShortCode(e.target.value)}
                  placeholder="AFMC"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="f-sub">Subtitle</Label>
              <Input
                id="f-sub"
                value={folderSubtitle}
                onChange={(e) => setFolderSubtitle(e.target.value)}
                placeholder="Armed Forces Medical College past papers"
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              className="rounded-full"
              onClick={() => setFolderDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button
              className="rounded-full"
              disabled={
                busy ||
                !folderName.trim() ||
                !folderShortCode.trim() ||
                !folderCategoryId
              }
              onClick={() => void createQbFolder()}
            >
              Create Folder
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 6. Create Reusable Question Bank Test Set Dialog */}
      <Dialog open={paperDialogOpen} onOpenChange={setPaperDialogOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto rounded-2xl sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Create Reusable Practice Test Set</DialogTitle>
            <DialogDescription>
              Automatically mints ONE canonical reusable Exam shared across all
              students — zero duplicate exam records.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="space-y-1.5">
              <Label>Target Folder</Label>
              <Select value={paperFolderId} onValueChange={setPaperFolderId}>
                <SelectTrigger>
                  <SelectValue placeholder="Choose folder" />
                </SelectTrigger>
                <SelectContent>
                  {qbFolders.map((f) => (
                    <SelectItem key={f.id} value={f.id}>
                      {"— ".repeat(f.depth ?? 0)}
                      {f.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="p-title">Test Set Title</Label>
              <Input
                id="p-title"
                value={paperTitle}
                onChange={(e) => setPaperTitle(e.target.value)}
                placeholder="e.g. Dental 2025-26"
              />
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="space-y-1">
                <Label htmlFor="p-unit">Unit</Label>
                <Input
                  id="p-unit"
                  value={paperUnit}
                  onChange={(e) => setPaperUnit(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="p-year">Year</Label>
                <Input
                  id="p-year"
                  value={paperYear}
                  onChange={(e) => setPaperYear(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="p-dur">Minutes</Label>
                <Input
                  id="p-dur"
                  type="number"
                  value={paperDuration}
                  onChange={(e) => setPaperDuration(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="p-neg">Neg (Centi)</Label>
                <Input
                  id="p-neg"
                  type="number"
                  value={paperNegCenti}
                  onChange={(e) => setPaperNegCenti(e.target.value)}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>
                Select Reusable Questions ({paperSelectedQIds.length} picked —
                leave empty to auto-attach 10 latest published)
              </Label>
              <ScrollArea className="h-44 rounded-xl border border-border p-2.5">
                <div className="space-y-1.5">
                  {publishedQuestions.map((q) => {
                    const checked = paperSelectedQIds.includes(q.id)
                    return (
                      <label
                        key={q.id}
                        className="flex cursor-pointer items-start gap-2 rounded-lg p-1.5 text-xs hover:bg-secondary/50"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            toggleMultiId(
                              paperSelectedQIds,
                              setPaperSelectedQIds,
                              q.id
                            )
                          }
                          className="mt-0.5 size-3.5"
                        />
                        <span className="line-clamp-2">{q.statement}</span>
                      </label>
                    )
                  })}
                </div>
              </ScrollArea>
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              className="rounded-full"
              onClick={() => setPaperDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button
              className="rounded-full"
              disabled={busy || !paperFolderId || !paperTitle.trim()}
              onClick={() => void createQbPaper()}
            >
              Create Test Set
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 7. Create Live / Upcoming Exam Dialog */}
      <Dialog open={examDialogOpen} onOpenChange={setExamDialogOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto rounded-2xl sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Create Live or Scheduled Exam</DialogTitle>
            <DialogDescription>
              Leave Start Time empty to go live immediately, or pick a future
              time to publish under Upcoming Exams.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="space-y-1.5">
              <Label htmlFor="ex-title">Exam Title</Label>
              <Input
                id="ex-title"
                value={examTitle}
                onChange={(e) => setExamTitle(e.target.value)}
                placeholder="e.g. ৪৮তম বিসিএস গ্র্যান্ড লাইভ টেস্ট #০৩"
              />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Dynamic Category</Label>
                <Select
                  value={examCategoryId}
                  onValueChange={setExamCategoryId}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Choose category" />
                  </SelectTrigger>
                  <SelectContent>
                    {categories.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Exam Type</Label>
                <Select
                  value={examType}
                  onValueChange={(v) =>
                    setExamType(v as "LIVE_MODEL_TEST" | "PRACTICE")
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="LIVE_MODEL_TEST">
                      Live Model Test
                    </SelectItem>
                    <SelectItem value="PRACTICE">Practice Exam</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <Label htmlFor="ex-dur">Duration (min)</Label>
                <Input
                  id="ex-dur"
                  type="number"
                  value={examDuration}
                  onChange={(e) => setExamDuration(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="ex-neg">Neg (Centi)</Label>
                <Input
                  id="ex-neg"
                  type="number"
                  value={examNegCenti}
                  onChange={(e) => setExamNegCenti(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="ex-start">Schedule Start (Optional)</Label>
                <Input
                  id="ex-start"
                  type="datetime-local"
                  value={examStartsAt}
                  onChange={(e) => setExamStartsAt(e.target.value)}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>
                Reusable Questions ({examSelectedQIds.length} selected — leave
                empty to auto-attach 10 published)
              </Label>
              <ScrollArea className="h-44 rounded-xl border border-border p-2.5">
                <div className="space-y-1.5">
                  {publishedQuestions.map((q) => {
                    const checked = examSelectedQIds.includes(q.id)
                    return (
                      <label
                        key={q.id}
                        className="flex cursor-pointer items-start gap-2 rounded-lg p-1.5 text-xs hover:bg-secondary/50"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            toggleMultiId(
                              examSelectedQIds,
                              setExamSelectedQIds,
                              q.id
                            )
                          }
                          className="mt-0.5 size-3.5"
                        />
                        <span className="line-clamp-2">{q.statement}</span>
                      </label>
                    )
                  })}
                </div>
              </ScrollArea>
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              className="rounded-full"
              onClick={() => setExamDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button
              className="rounded-full"
              disabled={busy || !examTitle.trim() || !examCategoryId}
              onClick={() => void createLiveExam()}
            >
              Publish Exam
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
