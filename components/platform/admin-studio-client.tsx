"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import {
  keepPreviousData,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query"
import { cn } from "@/lib/utils"
import Link from "next/link"
import { useRouter } from "next/navigation"
import api, { ApiError } from "@/lib/api"
import { queryKeys } from "@/lib/query-client"
import { useDebouncedValue } from "@/hooks/use-debounced-value"
import { useResettablePage } from "@/hooks/use-resettable-page"
import type { PaginationMeta } from "@/lib/pagination"
import { PaginationBar } from "@/components/ui/pagination-bar"
import {
  BRAND_COLOR_PRESETS,
  DEFAULT_BRAND_COLOR,
  buildBrandColorTokens,
  normalizeHexColor,
} from "@/lib/brand-colors"
import {
  CATEGORY_ICON_OPTIONS,
  CategoryBrandIcon,
  DEFAULT_BRAND_ICON,
  normalizeBrandIcon,
} from "@/lib/category-icons"
import {
  extractYouTubeVideoId,
  formatVideoDuration,
  getYouTubeThumbnailUrl,
  getYouTubeWatchUrl,
} from "@/lib/youtube"
import type {
  Exam,
  ExamCategory,
  OptionKey,
  Question,
  QuestionBankFolder,
  QuestionReport,
  Subject,
  Topic,
  VideoLesson,
} from "@/types/domain"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { SearchInput } from "@/components/ui/search-input"
import { Label } from "@/components/ui/label"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Textarea } from "@/components/ui/textarea"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { EmptyState } from "@/components/ui/empty-state"
import { PageHeader } from "@/components/ui/page-header"
import { Separator } from "@/components/ui/separator"
import { StatCard } from "@/components/ui/stat-card"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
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
  SelectGroup,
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
import { AdminBillingPanel } from "@/components/platform/admin-billing-panel"
import { AdminArchivePanel } from "@/components/platform/admin-archive-panel"
import {
  Archive,
  ArrowRight,
  BookOpen,
  ClipboardCheck,
  CreditCard,
  LayoutDashboard,
  RefreshCw,
  Check,
  CheckCircle2,
  Database,
  ExternalLink,
  FilePlus2,
  FolderPlus,
  Layers,
  Lock,
  PlayCircle,
  Plus,
  Shield,
  Tags,
  Timer,
  Trash2,
  Users,
  Video,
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
  | "OVERVIEW"
  | "QUESTIONS"
  | "CATEGORIES"
  | "CURRICULUM"
  | "QUESTION_BANK"
  | "EXAMS"
  | "ARCHIVE"
  | "USERS"
  | "BILLING"
  | "REPORTS"
  | "AUDIT"

const STUDIO_SECTIONS = [
  {
    value: "OVERVIEW",
    slug: "overview",
    href: "/admin",
    label: "Overview",
    subtitle: "Live platform telemetry, pending reviews, and operational alerts",
    icon: LayoutDashboard,
  },
  {
    value: "QUESTIONS",
    slug: "questions",
    href: "/admin/questions",
    label: "Questions",
    subtitle: "Author, review, and publish reusable MCQ items across all tracks",
    icon: Layers,
  },
  {
    value: "CATEGORIES",
    slug: "categories",
    href: "/admin/categories",
    label: "Categories",
    subtitle: "Configure exam tracks, brand colors, icons, and display order",
    icon: Tags,
  },
  {
    value: "CURRICULUM",
    slug: "curriculum",
    href: "/admin/curriculum",
    label: "Curriculum",
    subtitle: "Organize academic subjects, topics, and chapter taxonomies",
    icon: BookOpen,
  },
  {
    value: "QUESTION_BANK",
    slug: "question-bank",
    href: "/admin/question-bank",
    label: "Question bank",
    subtitle: "Manage nested past-paper folders and reusable practice test sets",
    icon: Database,
  },
  {
    value: "EXAMS",
    slug: "exams",
    href: "/admin/exams",
    label: "Exams",
    subtitle: "Launch live model tests, scheduled assessments, and practice exams",
    icon: Timer,
  },
  {
    value: "ARCHIVE",
    slug: "archive",
    href: "/admin/archive",
    label: "Archive",
    subtitle: "Archive concluded exams, restore with slug safety, and audit events",
    icon: Archive,
  },
  {
    value: "USERS",
    slug: "users",
    href: "/admin/users",
    label: "Users",
    subtitle: "Directory search, RBAC role assignments, and account status controls",
    icon: Users,
  },
  {
    value: "BILLING",
    slug: "billing",
    href: "/admin/billing",
    label: "Plans & Billing",
    subtitle: "Subscription tiers, MFS payment verification, promo codes, and grants",
    icon: CreditCard,
  },
  {
    value: "REPORTS",
    slug: "reports",
    href: "/admin/reports",
    label: "Reports",
    subtitle: "Triage and resolve student-flagged question issues",
    icon: ClipboardCheck,
  },
  {
    value: "AUDIT",
    slug: "audit",
    href: "/admin/audit",
    label: "Security Audit Trail",
    subtitle: "Inspect authentication, access control, and administrative audit logs",
    icon: Shield,
  },
] as const

function getStudioTab(value: string | null | undefined): StudioTab {
  return (
    STUDIO_SECTIONS.find(
      (section) =>
        section.slug === value?.toLowerCase() || section.value === value
    )?.value ?? "OVERVIEW"
  )
}

const MODAL_INPUT_CLASS =
  "h-10 rounded-md border-border bg-surface-elevated px-3 text-sm font-semibold"
const MODAL_SELECT_CLASS =
  "w-full rounded-md border-border bg-surface-elevated text-sm font-semibold"
const MODAL_TEXTAREA_CLASS =
  "rounded-md border-border bg-surface-elevated px-3 py-2 text-sm font-semibold"
const MODAL_BTN_CLASS = "h-9 rounded-md px-4 text-sm font-bold"

function QuestionPickerField({
  label,
  questions,
  selectedIds,
  onChange,
}: {
  label: string
  questions: Question[]
  selectedIds: string[]
  onChange: (nextIds: string[]) => void
}) {
  const [query, setQuery] = useState("")
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return questions
    return questions.filter(
      (item) =>
        item.statement.toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q)
    )
  }, [questions, query])

  const toggleId = (id: string) => {
    onChange(
      selectedIds.includes(id)
        ? selectedIds.filter((item) => item !== id)
        : [...selectedIds, id]
    )
  }

  return (
    <Field className="gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <FieldLabel className="text-sm font-bold">{label}</FieldLabel>
        <div className="flex items-center gap-2">
          <Badge
            variant="outline"
            className="rounded-sm border-border bg-muted/50 px-2 py-0.5 text-xs font-extrabold text-foreground tabular-nums"
          >
            {selectedIds.length > 0
              ? `${selectedIds.length} selected`
              : "Auto: 10 latest"}
          </Badge>
          {selectedIds.length > 0 && (
            <Button
              type="button"
              variant="link"
              size="xs"
              onClick={() => onChange([])}
              className="h-auto p-0 text-xs font-bold text-muted-foreground hover:text-foreground"
            >
              Clear
            </Button>
          )}
        </div>
      </div>

      <SearchInput
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search published questions..."
      />

      <ScrollArea className="h-44 rounded-md border border-border bg-muted/30 p-2">
        <div className="flex flex-col gap-1.5 pr-2">
          {filtered.length === 0 ? (
            <p className="py-5 text-center text-xs font-bold text-muted-foreground">
              No matching published questions
            </p>
          ) : (
            filtered.map((q) => {
              const checked = selectedIds.includes(q.id)
              const checkboxId = `q-select-${q.id}`
              return (
                <Label
                  key={q.id}
                  htmlFor={checkboxId}
                  className={cn(
                    "flex cursor-pointer items-start gap-2.5 rounded-md border px-3 py-2 text-sm leading-snug font-semibold transition-[background-color,border-color] duration-150 ease-out",
                    checked
                      ? "border-primary/40 bg-accent/55 text-foreground"
                      : "border-transparent hover:border-border hover:bg-surface-elevated"
                  )}
                >
                  <Checkbox
                    id={checkboxId}
                    checked={checked}
                    onCheckedChange={() => toggleId(q.id)}
                    className="mt-0.5 shrink-0"
                  />
                  <span className="line-clamp-2">{q.statement}</span>
                </Label>
              )
            })
          )}
        </div>
      </ScrollArea>
    </Field>
  )
}

export function AdminStudioClient({
  initialTab = "questions",
  pageMode = false,
  currentUserId,
}: {
  initialTab?: string
  pageMode?: boolean
  currentUserId?: string
}) {
  const router = useRouter()
  const [tabSelection, setTabSelection] = useState({
    source: initialTab,
    value: getStudioTab(initialTab),
  })
  const activeTab = pageMode
    ? getStudioTab(initialTab)
    : tabSelection.source === initialTab
      ? tabSelection.value
      : getStudioTab(initialTab)

  const selectTab = useCallback(
    (value: StudioTab) => {
      if (pageMode) {
        const target = STUDIO_SECTIONS.find((section) => section.value === value)
        router.push(target?.href ?? "/admin")
        return
      }
      setTabSelection({ source: initialTab, value })
    },
    [initialTab, pageMode, router]
  )

  const queryClient = useQueryClient()
  const [severityFilter, setSeverityFilter] = useState<
    "ALL" | "INFO" | "WARN" | "CRITICAL"
  >("ALL")
  const [questionSearch, setQuestionSearch] = useState("")
  const [questionStatusFilter, setQuestionStatusFilter] =
    useState<string>("ALL")
  const [userSearch, setUserSearch] = useState("")
  const debouncedUserSearch = useDebouncedValue(userSearch.trim(), 300)
  const [userPage, setUserPage] = useResettablePage(debouncedUserSearch)
  const [userRoleFilter, setUserRoleFilter] = useState("ALL")
  const [userStatusFilter, setUserStatusFilter] = useState("ALL")
  const [reportStatusFilter, setReportStatusFilter] = useState("ALL")
  const [examSearch, setExamSearch] = useState("")
  const [refreshing, setRefreshing] = useState(false)
  const [loadWarning, setLoadWarning] = useState("")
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
  const [videos, setVideos] = useState<
    Array<VideoLesson & { topicName?: string | null }>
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
  const [catBrandColor, setCatBrandColor] = useState(DEFAULT_BRAND_COLOR)
  const [catBrandIcon, setCatBrandIcon] = useState(DEFAULT_BRAND_ICON)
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
  const [examYoutubeUrl, setExamYoutubeUrl] = useState("")
  const [examVideoLessonId, setExamVideoLessonId] = useState("NONE")
  const [examVideoTitle, setExamVideoTitle] = useState("")
  const [examRequireVideo, setExamRequireVideo] = useState(true)
  const [examMinWatchPct, setExamMinWatchPct] = useState("80")

  // Configure YouTube Video Gate for an existing exam
  const [videoGateExam, setVideoGateExam] = useState<AdminExamRow | null>(null)
  const [gateYoutubeUrl, setGateYoutubeUrl] = useState("")
  const [gateVideoLessonId, setGateVideoLessonId] = useState("NONE")
  const [gateVideoTitle, setGateVideoTitle] = useState("")
  const [gateRequireVideo, setGateRequireVideo] = useState(true)
  const [gateMinWatchPct, setGateMinWatchPct] = useState("80")

  // Add YouTube Video Lesson under Curriculum
  const [videoDialogOpen, setVideoDialogOpen] = useState(false)
  const [videoYoutubeUrl, setVideoYoutubeUrl] = useState("")
  const [videoTitle, setVideoTitle] = useState("")
  const [videoTopicId, setVideoTopicId] = useState("NONE")
  const [videoDurationMin, setVideoDurationMin] = useState("10")

  const reload = useCallback(async () => {
    const scope = pageMode ? activeTab : "ALL"
    const needQuestions =
      scope === "ALL" ||
      scope === "OVERVIEW" ||
      scope === "QUESTIONS" ||
      scope === "QUESTION_BANK" ||
      scope === "EXAMS"
    const needReports =
      scope === "ALL" || scope === "OVERVIEW" || scope === "REPORTS"
    const needAudit =
      scope === "ALL" || scope === "OVERVIEW" || scope === "AUDIT"
    const needOverview = scope === "ALL" || scope === "OVERVIEW"
    const needCategories =
      scope === "ALL" ||
      scope === "OVERVIEW" ||
      scope === "CATEGORIES" ||
      scope === "QUESTION_BANK" ||
      scope === "EXAMS"
    const needCurriculum =
      scope === "ALL" ||
      scope === "OVERVIEW" ||
      scope === "QUESTIONS" ||
      scope === "CURRICULUM" ||
      scope === "EXAMS"
    const needQuestionBank = scope === "ALL" || scope === "QUESTION_BANK"
    const needExams =
      scope === "ALL" || scope === "OVERVIEW" || scope === "EXAMS"
    const needUsers = scope === "ALL" || scope === "OVERVIEW"

    const tasks: Array<Promise<void>> = []
    let hadError = false

    if (needQuestions) {
      tasks.push(
        api
          .get<{ questions: Question[] }>("/admin/questions")
          .then((res) => {
            if (Array.isArray(res.data?.questions)) {
              setQuestions(res.data.questions)
            }
          })
          .catch(() => {
            hadError = true
          })
      )
    }
    if (needReports) {
      tasks.push(
        api
          .get<{ reports: QuestionReport[] }>("/reports")
          .then((res) => {
            if (Array.isArray(res.data?.reports)) {
              setReports(res.data.reports)
            }
          })
          .catch(() => {
            hadError = true
          })
      )
    }
    if (needAudit) {
      tasks.push(
        api
          .get<{ items: AuditItem[] }>("/audit-logs?limit=40")
          .then((res) => {
            if (Array.isArray(res.data?.items)) {
              setAuditLogs(res.data.items)
            }
          })
          .catch(() => {
            hadError = true
          })
      )
    }
    if (needOverview) {
      tasks.push(
        api
          .get<{ stats: AdminOverviewStats }>("/admin/overview")
          .then((res) => {
            if (res.data?.stats) {
              setOverview(res.data.stats)
            }
          })
          .catch(() => {
            hadError = true
          })
      )
    }
    if (needCategories) {
      tasks.push(
        api
          .get<{ categories: ExamCategory[] }>("/admin/categories")
          .then((res) => {
            if (Array.isArray(res.data?.categories)) {
              setCategories(res.data.categories)
            }
          })
          .catch(() => {
            hadError = true
          })
      )
    }
    if (needCurriculum) {
      tasks.push(
        api
          .get<{
            subjects: Array<Subject & { topicCount?: number }>
            topics: Array<Topic & { subjectName?: string; questionCount?: number }>
            videos?: Array<VideoLesson & { topicName?: string | null }>
          }>("/admin/curriculum")
          .then((res) => {
            if (res.data) {
              if (Array.isArray(res.data.subjects)) {
                setSubjects(res.data.subjects)
              }
              if (Array.isArray(res.data.videos)) {
                setVideos(res.data.videos)
              }
              if (Array.isArray(res.data.topics)) {
                setTopics(res.data.topics)
              }
            }
          })
          .catch(() => {
            hadError = true
          })
      )
    }
    if (needQuestionBank) {
      tasks.push(
        api
          .get<{ folders: AdminFolderRow[] }>("/admin/question-bank")
          .then((res) => {
            if (Array.isArray(res.data?.folders)) {
              setQbFolders(res.data.folders)
            }
          })
          .catch(() => {
            hadError = true
          })
      )
    }
    if (needExams) {
      tasks.push(
        api
          .get<{ exams: AdminExamRow[] }>("/admin/exams")
          .then((res) => {
            if (Array.isArray(res.data?.exams)) {
              setExams(res.data.exams)
            }
          })
          .catch(() => {
            hadError = true
          })
      )
    }
    if (needUsers) {
      tasks.push(
        api
          .get<{ users: AdminUserItem[] }>("/admin/users")
          .then((res) => {
            if (Array.isArray(res.data?.users)) {
              setUsers(res.data.users)
            }
          })
          .catch(() => {
            hadError = true
          })
      )
    }

    if (tasks.length > 0) {
      await Promise.all(tasks)
    }
    setLoadWarning(
      hadError
        ? "Some admin sections could not be loaded. Refresh to try again."
        : ""
    )
  }, [activeTab, pageMode])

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

  const refreshData = async () => {
    setRefreshing(true)
    try {
      await Promise.all([
        reload(),
        queryClient.invalidateQueries({ queryKey: queryKeys.admin.all }),
      ])
    } finally {
      setRefreshing(false)
    }
  }

  const notifyCategoriesChanged = () => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.categories })
    try {
      window.dispatchEvent(new CustomEvent("vittimul:categories-updated"))
    } catch {
      // ignore
    }
  }

  const runAction = async (action: () => Promise<void>, successMsg: string) => {
    setBusy(true)
    setError("")
    setInfo("")
    try {
      await action()
      setInfo(successMsg)
      await reload()
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.categories }),
        queryClient.invalidateQueries({ queryKey: queryKeys.exams.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.curriculum.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.questionBank.all }),
        queryClient.invalidateQueries({
          queryKey: queryKeys.workspaceSummary(true),
        }),
        queryClient.invalidateQueries({
          queryKey: queryKeys.workspaceSummary(false),
        }),
        queryClient.invalidateQueries({ queryKey: queryKeys.admin.all }),
      ])
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Operation failed.")
    } finally {
      setBusy(false)
    }
  }

  /* ---- Handlers: Categories ---- */
  const adminUsersQuery = useQuery({
    queryKey: queryKeys.admin.users({
      q: debouncedUserSearch,
      page: userPage,
      pageSize: 20,
    }),
    queryFn: async ({ signal }) => {
      const params = new URLSearchParams({
        page: String(userPage),
        pageSize: "20",
      })
      if (debouncedUserSearch) params.set("q", debouncedUserSearch)
      const res = await api.get<{
        users: AdminUserItem[]
        pagination?: PaginationMeta
      }>(`/admin/users?${params.toString()}`, { signal })
      return res.data
    },
    enabled: activeTab === "USERS",
    placeholderData: keepPreviousData,
  })

  const activeUsers =
    activeTab === "USERS" && Array.isArray(adminUsersQuery.data?.users)
      ? adminUsersQuery.data.users
      : users
  const userPagination = adminUsersQuery.data?.pagination ?? null
  const loadingUsers = adminUsersQuery.isFetching

  const openCreateCategory = () => {
    setEditingCat(null)
    setCatName("")
    setCatCode("")
    const nextPreset =
      BRAND_COLOR_PRESETS[categories.length % BRAND_COLOR_PRESETS.length]
    const nextIcon =
      CATEGORY_ICON_OPTIONS[categories.length % CATEGORY_ICON_OPTIONS.length]
    setCatBrandColor(nextPreset?.hex ?? DEFAULT_BRAND_COLOR)
    setCatBrandIcon(nextIcon?.key ?? DEFAULT_BRAND_ICON)
    setCatDesc("")
    setCatOrder(String(categories.length + 1))
    setCatDialogOpen(true)
  }

  const openEditCategory = (cat: ExamCategory) => {
    setEditingCat(cat)
    setCatName(cat.name)
    setCatCode(cat.code)
    setCatBrandColor(normalizeHexColor(cat.brandColor, DEFAULT_BRAND_COLOR))
    setCatBrandIcon(normalizeBrandIcon(cat.brandIcon))
    setCatDesc(cat.description)
    setCatOrder(String(cat.order))
    setCatDialogOpen(true)
  }

  const saveCategory = async () => {
    if (!catName.trim()) return
    const safeColor = normalizeHexColor(catBrandColor, DEFAULT_BRAND_COLOR)
    const safeIcon = normalizeBrandIcon(catBrandIcon)
    await runAction(
      async () => {
        if (editingCat) {
          await api.patch(`/admin/categories/${editingCat.id}`, {
            name: catName.trim(),
            code: catCode.trim() || undefined,
            brandColor: safeColor,
            brandIcon: safeIcon,
            description: catDesc.trim(),
            order: Number(catOrder) || 0,
          })
        } else {
          await api.post("/admin/categories", {
            name: catName.trim(),
            code: catCode.trim() || undefined,
            brandColor: safeColor,
            brandIcon: safeIcon,
            description: catDesc.trim(),
            order: Number(catOrder) || categories.length + 1,
            isActive: true,
          })
        }
        setCatDialogOpen(false)
        notifyCategoriesChanged()
      },
      editingCat
        ? "Category & brand color updated across the platform."
        : "New dynamic category added with custom brand color."
    )
  }

  const toggleCategoryActive = async (cat: ExamCategory) => {
    await runAction(
      async () => {
        await api.patch(`/admin/categories/${cat.id}`, {
          isActive: !cat.isActive,
        })
        notifyCategoriesChanged()
      },
      `${cat.name} ${cat.isActive ? "paused" : "activated"}.`
    )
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
    if (!qTopicId || !qStatement.trim() || !qOptA.trim() || !qOptB.trim())
      return
    const opts: Array<{
      optionKey: OptionKey
      label: string
      isCorrect: boolean
    }> = [
      { optionKey: "A", label: qOptA.trim(), isCorrect: qCorrect === "A" },
      { optionKey: "B", label: qOptB.trim(), isCorrect: qCorrect === "B" },
      ...(qOptC.trim()
        ? [
            {
              optionKey: "C" as const,
              label: qOptC.trim(),
              isCorrect: qCorrect === "C",
            },
          ]
        : []),
      ...(qOptD.trim()
        ? [
            {
              optionKey: "D" as const,
              label: qOptD.trim(),
              isCorrect: qCorrect === "D",
            },
          ]
        : []),
    ]
    await runAction(
      async () => {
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
      },
      qPublishNow
        ? "Question created and published."
        : "Question draft submitted for review."
    )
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
    if (!folderName.trim() || !folderShortCode.trim() || !folderCategoryId)
      return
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

  /* ---- Handlers: Live Exams & YouTube Video Lessons ---- */
  const createLiveExam = async () => {
    if (!examTitle.trim() || !examCategoryId) return
    const trimmedUrl = examYoutubeUrl.trim()
    if (trimmedUrl && !extractYouTubeVideoId(trimmedUrl)) {
      setError("Please enter a valid YouTube video URL or 11-character video ID.")
      return
    }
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
        ...(trimmedUrl
          ? {
              youtubeUrl: trimmedUrl,
              videoTitle: examVideoTitle.trim() || undefined,
              requireVideoBeforeExam: examRequireVideo,
              minVideoWatchPercent: Number(examMinWatchPct) || 80,
            }
          : examVideoLessonId !== "NONE"
            ? {
                videoLessonId: examVideoLessonId,
                requireVideoBeforeExam: examRequireVideo,
                minVideoWatchPercent: Number(examMinWatchPct) || 80,
              }
            : {}),
      })
      setExamTitle("")
      setExamStartsAt("")
      setExamSelectedQIds([])
      setExamYoutubeUrl("")
      setExamVideoLessonId("NONE")
      setExamVideoTitle("")
      setExamRequireVideo(true)
      setExamMinWatchPct("80")
      setExamDialogOpen(false)
    }, "Exam created and published.")
  }

  const openVideoGateDialog = (exam: AdminExamRow) => {
    setVideoGateExam(exam)
    setGateYoutubeUrl(
      exam.videoLesson
        ? getYouTubeWatchUrl(exam.videoLesson.youtubeVideoId)
        : ""
    )
    setGateVideoLessonId(exam.videoLessonId ?? "NONE")
    setGateVideoTitle(exam.videoLesson?.title ?? "")
    setGateRequireVideo(exam.videoLesson ? Boolean(exam.requireVideoBeforeExam) : true)
    setGateMinWatchPct(String(exam.minVideoWatchPercent ?? 80))
  }

  const saveExamVideoGate = async (removeVideo = false) => {
    if (!videoGateExam) return
    const trimmedUrl = gateYoutubeUrl.trim()
    if (!removeVideo && trimmedUrl && !extractYouTubeVideoId(trimmedUrl)) {
      setError("Please enter a valid YouTube video URL or 11-character video ID.")
      return
    }
    if (!removeVideo && !trimmedUrl && gateVideoLessonId === "NONE") {
      setError("Paste a YouTube video URL or choose a lesson from Curriculum.")
      return
    }
    await runAction(
      async () => {
        await api.patch("/admin/exams", {
          id: videoGateExam.id,
          ...(removeVideo
            ? { removeVideo: true }
            : {
                youtubeUrl: trimmedUrl || undefined,
                videoLessonId:
                  !trimmedUrl && gateVideoLessonId !== "NONE"
                    ? gateVideoLessonId
                    : undefined,
                videoTitle: gateVideoTitle.trim() || undefined,
                requireVideoBeforeExam: gateRequireVideo,
                minVideoWatchPercent: Number(gateMinWatchPct) || 80,
              }),
        })
        setVideoGateExam(null)
      },
      removeVideo
        ? "YouTube lesson removed from exam."
        : "Pre-exam YouTube video gate saved."
    )
  }

  const createCurriculumVideo = async () => {
    const trimmedUrl = videoYoutubeUrl.trim()
    if (!trimmedUrl || !videoTitle.trim()) return
    if (!extractYouTubeVideoId(trimmedUrl)) {
      setError("Please enter a valid YouTube video URL or 11-character video ID.")
      return
    }
    await runAction(async () => {
      await api.post("/admin/curriculum", {
        entity: "VIDEO",
        youtubeUrl: trimmedUrl,
        title: videoTitle.trim(),
        topicId: videoTopicId !== "NONE" ? videoTopicId : null,
        durationSec: Math.max(0, Math.round((Number(videoDurationMin) || 0) * 60)),
      })
      setVideoYoutubeUrl("")
      setVideoTitle("")
      setVideoTopicId("NONE")
      setVideoDurationMin("10")
      setVideoDialogOpen(false)
    }, "YouTube video lesson saved to curriculum.")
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
    await runAction(
      async () => {
        await api.patch("/admin/users", { id: u.id, isActive: !u.isActive })
      },
      `User ${u.isActive ? "suspended" : "reactivated"}.`
    )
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
    return activeUsers.filter((u) => {
      if (userRoleFilter !== "ALL" && u.role !== userRoleFilter) return false
      if (userStatusFilter === "ACTIVE" && !u.isActive) return false
      if (userStatusFilter === "SUSPENDED" && u.isActive) return false
      return (
        !q ||
        [u.name ?? "", u.email, u.phone ?? "", u.role].some((value) =>
          value.toLowerCase().includes(q)
        )
      )
    })
  }, [activeUsers, userSearch, userRoleFilter, userStatusFilter])

  const filteredExams = useMemo(() => {
    const q = examSearch.trim().toLowerCase()
    return exams.filter(
      (exam) =>
        (showArchiveExams || !exam.isArchivePaper) &&
        (!q ||
          `${exam.title} ${exam.categoryName ?? exam.targetTrack}`
            .toLowerCase()
            .includes(q))
    )
  }, [exams, showArchiveExams, examSearch])

  const filteredReports = useMemo(
    () =>
      reports.filter(
        (report) =>
          reportStatusFilter === "ALL" || report.status === reportStatusFilter
      ),
    [reports, reportStatusFilter]
  )

  const filteredAuditLogs = useMemo(() => {
    if (severityFilter === "ALL") return auditLogs
    return auditLogs.filter((l) => l.severity === severityFilter)
  }, [auditLogs, severityFilter])

  if (loading) {
    return (
      <div
        className="flex min-w-0 flex-col gap-3"
        role="status"
        aria-label="Loading Admin"
        aria-busy="true"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Skeleton className="size-10 rounded-lg sm:size-11" />
            <div className="flex flex-col gap-1.5">
              <Skeleton className="h-6 w-44 rounded-sm" />
              <Skeleton className="h-4 w-64 rounded-sm" />
            </div>
          </div>
          <Skeleton className="h-9 w-36 rounded-md" />
        </div>
        <div className="grid grid-cols-2 gap-2.5 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton
              key={i}
              className="h-18 rounded-lg bg-surface-elevated shadow-2xs"
            />
          ))}
        </div>
        <Skeleton className="h-72 w-full rounded-lg bg-surface-elevated shadow-2xs" />
      </div>
    )
  }

  const activeSection =
    STUDIO_SECTIONS.find((section) => section.value === activeTab) ??
    STUDIO_SECTIONS[0]
  const ActiveSectionIcon = activeSection.icon
  const pendingReports = reports.filter((r) => r.status === "PENDING").length
  const inReviewQuestions = questions.filter(
    (q) => q.status === "IN_REVIEW"
  ).length
  const draftQuestions = questions.filter(
    (q) => q.status === "DRAFT" || q.status === "IN_REVIEW"
  ).length
  const criticalEvents = auditLogs.filter(
    (log) => log.severity === "CRITICAL"
  ).length
  const recentUsers = [...users]
    .sort((a, b) => b.createdAtMs - a.createdAtMs)
    .slice(0, 4)

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <PageHeader
        title={
          pageMode
            ? activeTab === "OVERVIEW"
              ? "Admin Overview"
              : activeSection.label
            : "Admin Studio"
        }
        subtitle={activeSection.subtitle}
        icon={<ActiveSectionIcon strokeWidth={2.2} aria-hidden="true" />}
        badge={
          <Badge className="rounded-sm border border-primary/25 bg-accent px-2 py-0.5 text-xs font-extrabold text-accent-text">
            {pageMode ? "Admin" : activeSection.label}
          </Badge>
        }
        actions={
          <>
            {activeTab === "OVERVIEW" && (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-9 rounded-md border-border bg-surface-elevated px-3 text-xs font-extrabold text-foreground hover:border-primary/40 hover:bg-muted/40"
                  onClick={() => {
                    if (!qTopicId && topics[0]) setQTopicId(topics[0].id)
                    setQuestionDialogOpen(true)
                  }}
                >
                  <Plus data-icon="inline-start" aria-hidden="true" />
                  New question
                </Button>
                <Button
                  size="sm"
                  className="h-9 rounded-md px-3 text-xs font-extrabold"
                  onClick={() => {
                    if (!examCategoryId && categories[0])
                      setExamCategoryId(categories[0].id)
                    setExamDialogOpen(true)
                  }}
                >
                  <Timer data-icon="inline-start" aria-hidden="true" />
                  Create exam
                </Button>
              </>
            )}
            <Button
              variant="outline"
              size="sm"
              className="h-9 rounded-md border-border bg-surface-elevated px-3 text-xs font-extrabold text-foreground hover:border-primary/40 hover:bg-muted/40"
              onClick={() => void refreshData()}
              disabled={refreshing || busy}
            >
              <RefreshCw
                data-icon="inline-start"
                aria-hidden="true"
                className={cn(refreshing && "animate-spin")}
              />
              {refreshing ? "Refreshing…" : "Refresh"}
            </Button>
            <Button
              asChild
              variant="outline"
              size="sm"
              className="h-9 rounded-md border-border bg-surface-elevated px-3 text-xs font-extrabold text-foreground hover:border-primary/40 hover:bg-muted/40"
            >
              <Link href="/dashboard">
                Student view
                <ExternalLink data-icon="inline-end" aria-hidden="true" />
              </Link>
            </Button>
          </>
        }
      />

      {loadWarning && (
        <Alert className="rounded-lg border-warning/35 bg-warning-subtle/60">
          <AlertDescription className="font-bold text-foreground">
            {loadWarning}
          </AlertDescription>
        </Alert>
      )}
      {error && (
        <Alert variant="destructive" role="alert" className="rounded-lg">
          <AlertDescription className="font-bold">{error}</AlertDescription>
        </Alert>
      )}
      {info && (
        <Alert
          role="status"
          className="rounded-lg border-success/30 bg-success-subtle"
        >
          <AlertDescription className="font-bold text-success">
            {info}
          </AlertDescription>
        </Alert>
      )}

      {/* Real-Time Overview KPI Strip */}
      {activeTab === "OVERVIEW" && overview && (
        <section
          aria-label="Platform metrics"
          className="grid grid-cols-2 gap-2.5 xl:grid-cols-4"
        >
          <StatCard
            label="Learners"
            icon={<Users strokeWidth={2.2} />}
            tone="primary"
            value={overview.totalUsers.toLocaleString()}
            hint={`${overview.activeCategories} categories`}
          />
          <StatCard
            label="Published questions"
            icon={<Layers strokeWidth={2.2} />}
            tone="success"
            value={overview.publishedQuestions.toLocaleString()}
            hint={`${overview.draftQuestions} drafts · ${overview.totalSubjects} subjects`}
          />
          <StatCard
            label="Practice test sets"
            icon={<Database strokeWidth={2.2} />}
            tone="default"
            value={overview.totalTestSets.toLocaleString()}
            hint={`${overview.totalFolders} folders`}
          />
          <StatCard
            label="Active exams"
            icon={<Timer strokeWidth={2.2} />}
            tone={overview.pendingReports > 0 ? "warning" : "primary"}
            value={overview.liveExams.toLocaleString()}
            hint={`${overview.totalAttempts} attempts · ${overview.pendingReports} reports`}
          />
        </section>
      )}

      {/* Official shadcn Tabs Command Center (Route links on dedicated pages, local Tabs in embedded mode) */}
      <Tabs
        value={activeTab}
        onValueChange={(v) => selectTab(v as StudioTab)}
        className="flex min-w-0 flex-col gap-3"
      >
        <div className="max-w-full overflow-x-auto pb-0.5 lg:hidden">
          {pageMode ? (
            <nav
              aria-label="Admin sections"
              className="flex min-w-max items-center justify-start gap-1 rounded-md border border-border bg-muted/50 p-1"
            >
              {STUDIO_SECTIONS.map(({ value, href, label, icon: Icon }) => {
                const isCurrent = value === activeTab
                return (
                  <Link
                    key={value}
                    href={href}
                    aria-current={isCurrent ? "page" : undefined}
                    className={cn(
                      "inline-flex min-h-8 flex-none items-center gap-1.5 rounded-sm px-2.5 py-1.5 text-xs font-extrabold transition-[background-color,color] duration-150 ease-out",
                      isCurrent
                        ? "bg-surface-elevated text-foreground shadow-2xs"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    <Icon className="size-3.5" aria-hidden="true" />
                    {label}
                  </Link>
                )
              })}
            </nav>
          ) : (
            <TabsList
              aria-label="Admin sections"
              className="h-auto min-w-max justify-start gap-1 rounded-md border border-border bg-muted/50 p-1 group-data-horizontal/tabs:h-auto"
            >
              {STUDIO_SECTIONS.map(({ value, label, icon: Icon }) => (
                <TabsTrigger
                  key={value}
                  value={value}
                  className="min-h-8 flex-none gap-1.5 rounded-sm px-2.5 py-1.5 text-xs font-extrabold"
                >
                  <Icon aria-hidden="true" />
                  {label}
                  {value === "QUESTIONS" && draftQuestions > 0 && (
                    <Badge
                      variant="warning"
                      className="rounded-sm px-1.5 py-0 text-xs font-extrabold tabular-nums"
                    >
                      {draftQuestions}
                    </Badge>
                  )}
                  {value === "REPORTS" && pendingReports > 0 && (
                    <Badge
                      variant="warning"
                      className="rounded-sm px-1.5 py-0 text-xs font-extrabold tabular-nums"
                    >
                      {pendingReports}
                    </Badge>
                  )}
                </TabsTrigger>
              ))}
            </TabsList>
          )}
        </div>

        <TabsContent value="OVERVIEW" className="flex flex-col gap-3">
          <Card className="rounded-lg border border-border bg-surface-elevated py-3 shadow-2xs">
            <CardHeader className="flex flex-row items-center gap-2 px-3.5 sm:px-4">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-warning-subtle text-warning">
                <Shield
                  className="size-4"
                  strokeWidth={2.2}
                  aria-hidden="true"
                />
              </span>
              <CardTitle className="font-display text-base font-extrabold tracking-tight text-foreground sm:text-lg">
                Needs attention
              </CardTitle>
            </CardHeader>
            <CardContent className="grid gap-2.5 px-3.5 sm:px-4 md:grid-cols-3">
              <button
                type="button"
                className="flex min-w-0 items-center justify-between gap-3 rounded-md border border-border bg-muted/25 p-3 text-left transition-[background-color,border-color] duration-150 ease-out hover:border-primary/40 hover:bg-muted/45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                onClick={() => {
                  setQuestionStatusFilter("IN_REVIEW")
                  selectTab("QUESTIONS")
                }}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-warning-subtle text-warning">
                    <Layers
                      className="size-4.5"
                      strokeWidth={2.2}
                      aria-hidden="true"
                    />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xl leading-none font-extrabold text-foreground tabular-nums">
                      {inReviewQuestions}
                    </p>
                    <p className="mt-1 truncate text-xs font-bold text-muted-foreground">
                      awaiting review
                    </p>
                  </div>
                </div>
                <ArrowRight
                  className="size-4 shrink-0 text-muted-foreground"
                  aria-hidden="true"
                />
              </button>

              <button
                type="button"
                className="flex min-w-0 items-center justify-between gap-3 rounded-md border border-border bg-muted/25 p-3 text-left transition-[background-color,border-color] duration-150 ease-out hover:border-primary/40 hover:bg-muted/45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                onClick={() => {
                  setReportStatusFilter("PENDING")
                  selectTab("REPORTS")
                }}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-accent text-accent-text">
                    <ClipboardCheck
                      className="size-4.5"
                      strokeWidth={2.2}
                      aria-hidden="true"
                    />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xl leading-none font-extrabold text-foreground tabular-nums">
                      {pendingReports}
                    </p>
                    <p className="mt-1 truncate text-xs font-bold text-muted-foreground">
                      open reports
                    </p>
                  </div>
                </div>
                <ArrowRight
                  className="size-4 shrink-0 text-muted-foreground"
                  aria-hidden="true"
                />
              </button>

              <button
                type="button"
                className="flex min-w-0 items-center justify-between gap-3 rounded-md border border-border bg-muted/25 p-3 text-left transition-[background-color,border-color] duration-150 ease-out hover:border-primary/40 hover:bg-muted/45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                onClick={() => {
                  setSeverityFilter("CRITICAL")
                  selectTab("AUDIT")
                }}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-destructive-subtle text-destructive-text">
                    <Shield
                      className="size-4.5"
                      strokeWidth={2.2}
                      aria-hidden="true"
                    />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xl leading-none font-extrabold text-foreground tabular-nums">
                      {criticalEvents}
                    </p>
                    <p className="mt-1 truncate text-xs font-bold text-muted-foreground">
                      critical events
                    </p>
                  </div>
                </div>
                <ArrowRight
                  className="size-4 shrink-0 text-muted-foreground"
                  aria-hidden="true"
                />
              </button>
            </CardContent>
          </Card>

          <div className="grid items-start gap-3 xl:grid-cols-2">
            <Card className="rounded-lg border border-border bg-surface-elevated py-3 shadow-2xs">
              <CardHeader className="flex flex-row items-center gap-2 px-3.5 sm:px-4">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-accent text-accent-text">
                  <BookOpen
                    className="size-4"
                    strokeWidth={2.2}
                    aria-hidden="true"
                  />
                </span>
                <CardTitle className="font-display text-base font-extrabold tracking-tight text-foreground sm:text-lg">
                  Content
                </CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col gap-2 px-3.5 sm:px-4">
                {[
                  {
                    title: "Categories",
                    hint: `${categories.filter((c) => c.isActive).length} active categories`,
                    ready: categories.some((c) => c.isActive),
                    tab: "CATEGORIES" as const,
                  },
                  {
                    title: "Curriculum",
                    hint: `${subjects.length} subjects · ${topics.length} chapters`,
                    ready: subjects.length > 0 && topics.length > 0,
                    tab: "CURRICULUM" as const,
                  },
                  {
                    title: "Questions",
                    hint: `${publishedQuestions.length} published questions`,
                    ready: publishedQuestions.length > 0,
                    tab: "QUESTIONS" as const,
                  },
                  {
                    title: "Exams",
                    hint: `${exams.filter((exam) => exam.status === "PUBLISHED").length} published exams`,
                    ready: exams.some((exam) => exam.status === "PUBLISHED"),
                    tab: "EXAMS" as const,
                  },
                ].map((item) => (
                  <button
                    key={item.title}
                    type="button"
                    onClick={() => selectTab(item.tab)}
                    className="flex w-full items-center justify-between gap-3 rounded-md border border-border bg-surface-elevated px-3 py-2.5 text-left transition-[background-color,border-color] duration-150 ease-out hover:border-primary/40 hover:bg-muted/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        className={cn(
                          "flex size-8 shrink-0 items-center justify-center rounded-md",
                          item.ready
                            ? "bg-success-subtle text-success"
                            : "bg-muted text-muted-foreground"
                        )}
                      >
                        <CheckCircle2
                          className="size-4"
                          strokeWidth={2.2}
                          aria-hidden="true"
                        />
                      </span>
                      <span className="flex min-w-0 flex-col">
                        <span className="text-sm font-extrabold text-foreground">
                          {item.title}
                        </span>
                        <span className="text-xs font-bold text-muted-foreground tabular-nums">
                          {item.hint}
                        </span>
                      </span>
                    </div>
                    <ArrowRight
                      className="size-4 shrink-0 text-muted-foreground"
                      aria-hidden="true"
                    />
                  </button>
                ))}
              </CardContent>
            </Card>

            <Card className="rounded-lg border border-border bg-surface-elevated py-3 shadow-2xs">
              <CardHeader className="flex flex-row items-center gap-2 px-3.5 sm:px-4">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-accent text-accent-text">
                  <Users
                    className="size-4"
                    strokeWidth={2.2}
                    aria-hidden="true"
                  />
                </span>
                <CardTitle className="font-display text-base font-extrabold tracking-tight text-foreground sm:text-lg">
                  Recent users
                </CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col gap-2.5 px-3.5 sm:px-4">
                {recentUsers.length === 0 ? (
                  <EmptyState
                    icon={<Users aria-hidden="true" />}
                    title="No learners yet"
                    description="Learners appear after registration."
                  />
                ) : (
                  <div className="flex flex-col gap-2">
                    {recentUsers.map((user) => (
                      <div
                        key={user.id}
                        className="flex items-center gap-2.5 rounded-md border border-border bg-muted/25 px-3 py-2"
                      >
                        <span
                          className="flex size-8 shrink-0 items-center justify-center rounded-md bg-accent text-xs font-extrabold text-accent-text"
                          aria-hidden="true"
                        >
                          {(user.name || user.email).charAt(0).toUpperCase()}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-bold text-foreground">
                            {user.name || "New learner"}
                          </p>
                          <p className="truncate text-xs font-semibold text-muted-foreground">
                            {user.email}
                          </p>
                        </div>
                        <Badge
                          variant="outline"
                          className="rounded-sm border-border bg-surface-elevated px-2 py-0.5 text-xs font-extrabold text-foreground"
                        >
                          {user.role.toLowerCase().replaceAll("_", " ")}
                        </Badge>
                      </div>
                    ))}
                  </div>
                )}
                <Separator />
                <Button
                  variant="outline"
                  size="sm"
                  className="h-9 w-full justify-between rounded-md border-border bg-surface-elevated px-3 text-xs font-extrabold text-foreground hover:border-primary/40 hover:bg-muted/40"
                  onClick={() => selectTab("USERS")}
                >
                  Open user directory
                  <ArrowRight data-icon="inline-end" aria-hidden="true" />
                </Button>
              </CardContent>
            </Card>
          </div>

          {/* YouTube Video Lessons Library under Curriculum */}
          <Card className="mt-3 rounded-lg border border-border bg-surface-elevated py-3 shadow-2xs">
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 px-3.5 sm:px-4">
              <div className="flex items-center gap-2">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-warning-subtle text-warning">
                  <Video
                    className="size-4"
                    strokeWidth={2.2}
                    aria-hidden="true"
                  />
                </span>
                <div>
                  <CardTitle className="font-display text-base font-extrabold tracking-tight text-foreground sm:text-lg">
                    YouTube Video Lessons ({videos.length})
                  </CardTitle>
                  <p className="text-xs font-semibold text-muted-foreground">
                    Attach YouTube lessons to chapters and reuse them as pre-exam watch gates.
                  </p>
                </div>
              </div>
              <Button
                size="xs"
                className="h-8 rounded-md px-3 text-xs font-extrabold"
                onClick={() => setVideoDialogOpen(true)}
              >
                <Plus data-icon="inline-start" aria-hidden="true" />
                Add YouTube Video
              </Button>
            </CardHeader>
            <CardContent className="px-3.5 sm:px-4">
              {videos.length === 0 ? (
                <EmptyState
                  icon={<Video aria-hidden="true" />}
                  title="No YouTube lessons yet"
                  description="Add a YouTube video lesson and map it to any topic or pre-exam gate."
                />
              ) : (
                <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                  {videos.map((vid) => (
                    <div
                      key={vid.id}
                      className="flex items-center justify-between gap-3 rounded-md border border-border bg-surface-elevated p-2.5 transition-[background-color,border-color] duration-150 hover:border-primary/40"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-accent text-accent-text">
                          <PlayCircle className="size-4.5" aria-hidden="true" />
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-extrabold text-foreground">
                            {vid.title}
                          </p>
                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs font-semibold text-muted-foreground tabular-nums">
                            <span>YT: {vid.youtubeVideoId}</span>
                            {vid.durationSec > 0 && (
                              <span>· {formatVideoDuration(vid.durationSec)}</span>
                            )}
                            {vid.topicName && (
                              <Badge
                                variant="outline"
                                className="rounded-sm px-1.5 py-0 text-xs font-bold"
                              >
                                {vid.topicName}
                              </Badge>
                            )}
                          </div>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <Button
                          asChild
                          size="icon-xs"
                          variant="ghost"
                          aria-label={`Open ${vid.title} on YouTube`}
                          className="size-8 rounded-md text-muted-foreground hover:text-foreground"
                        >
                          <a
                            href={getYouTubeWatchUrl(vid.youtubeVideoId)}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            <ExternalLink aria-hidden="true" />
                          </a>
                        </Button>
                        <Button
                          size="icon-xs"
                          variant="ghost"
                          aria-label={`Delete video ${vid.title}`}
                          className="size-8 rounded-md text-muted-foreground hover:bg-destructive-subtle hover:text-destructive-text"
                          disabled={busy}
                          onClick={() =>
                            void runAction(async () => {
                              await api.delete(
                                `/admin/curriculum?entity=VIDEO&id=${encodeURIComponent(vid.id)}`
                              )
                            }, "YouTube video removed.")
                          }
                        >
                          <Trash2 aria-hidden="true" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* =================================================================== */}
        {/* TAB 1: QUESTIONS POOL & AUTHORING                                   */}
        {/* =================================================================== */}
        <TabsContent value="QUESTIONS">
          <Card className="rounded-lg border border-border bg-surface-elevated py-3 shadow-2xs">
            <CardHeader className="flex flex-col justify-between gap-3 px-3.5 sm:px-4 xl:flex-row xl:items-center">
              <div className="flex items-center gap-2">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-accent text-accent-text">
                  <Layers
                    className="size-4"
                    strokeWidth={2.2}
                    aria-hidden="true"
                  />
                </span>
                <CardTitle className="font-display text-base font-extrabold tracking-tight text-foreground sm:text-lg">
                  Questions &amp; review
                </CardTitle>
                <Badge
                  variant="outline"
                  className="rounded-sm px-2 py-0.5 text-xs font-extrabold tabular-nums"
                >
                  {filteredQuestions.length}
                </Badge>
              </div>
              <Button
                type="button"
                size="sm"
                className="h-9 rounded-md px-3 text-xs font-extrabold"
                onClick={() => {
                  if (!qTopicId && topics[0]) setQTopicId(topics[0].id)
                  setQuestionDialogOpen(true)
                }}
              >
                <Plus data-icon="inline-start" aria-hidden="true" />
                New Question
              </Button>
            </CardHeader>
            <CardContent className="flex flex-col gap-3 px-3.5 sm:px-4">
              <div className="flex flex-col justify-between gap-2.5 xl:flex-row xl:items-center">
                <SearchInput
                  value={questionSearch}
                  onChange={(e) => setQuestionSearch(e.target.value)}
                  aria-label="Search questions"
                  placeholder="Search questions..."
                  containerClassName="w-full sm:w-80"
                />
                <div
                  className="flex flex-wrap items-center gap-1 rounded-md border border-border bg-muted/40 p-1"
                  role="group"
                  aria-label="Filter questions by status"
                >
                  {["ALL", "PUBLISHED", "IN_REVIEW", "DRAFT"].map((st) => (
                    <Button
                      key={st}
                      type="button"
                      size="xs"
                      variant={
                        questionStatusFilter === st ? "default" : "ghost"
                      }
                      className={cn(
                        "h-7 rounded-sm px-2.5 text-xs font-extrabold",
                        questionStatusFilter !== st &&
                          "text-muted-foreground hover:bg-surface-elevated hover:text-foreground"
                      )}
                      aria-pressed={questionStatusFilter === st}
                      onClick={() => setQuestionStatusFilter(st)}
                    >
                      {st}
                    </Button>
                  ))}
                </div>
              </div>

              {filteredQuestions.length === 0 && (
                <EmptyState
                  icon={<Layers aria-hidden="true" />}
                  title={
                    questions.length
                      ? "No matching questions"
                      : "No questions yet"
                  }
                  description={
                    questions.length
                      ? "Try a different keyword or status to find what you need."
                      : "Create a question to begin."
                  }
                  action={
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-9 rounded-md px-3.5 text-xs font-extrabold"
                      onClick={() => {
                        if (questions.length) {
                          setQuestionSearch("")
                          setQuestionStatusFilter("ALL")
                        } else {
                          if (!qTopicId && topics[0]) setQTopicId(topics[0].id)
                          setQuestionDialogOpen(true)
                        }
                      }}
                    >
                      {questions.length ? "Reset filters" : "Create a question"}
                    </Button>
                  }
                />
              )}
              <div className="flex flex-col gap-2.5">
                {filteredQuestions.map((q) => (
                  <div
                    key={q.id}
                    className="flex flex-wrap items-start justify-between gap-3 rounded-md border border-border bg-surface-elevated p-3.5 transition-[background-color,border-color] duration-150 ease-out hover:border-primary/40"
                  >
                    <div className="flex min-w-0 max-w-3xl flex-1 flex-col gap-1.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge
                          variant={
                            q.status === "PUBLISHED" ? "success" : "warning"
                          }
                          className="rounded-sm px-2 py-0.5 text-xs font-extrabold"
                        >
                          {q.status}
                        </Badge>
                        <Badge
                          variant="outline"
                          className="rounded-sm px-2 py-0.5 text-xs font-extrabold tabular-nums"
                        >
                          Diff {q.difficulty}/5
                        </Badge>
                        <span
                          className="text-xs font-bold text-muted-foreground tabular-nums"
                          title={q.id}
                        >
                          v{q.latestVersion}
                        </span>
                      </div>
                      <p className="text-sm leading-relaxed font-bold wrap-anywhere text-pretty text-foreground sm:text-base">
                        {q.statement}
                      </p>
                      <details className="mt-1 text-sm">
                        <summary className="w-fit cursor-pointer rounded-sm py-0.5 text-xs font-extrabold text-accent-text hover:underline">
                          Review answer &amp; explanation
                        </summary>
                        <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
                          {q.options.map((option) => (
                            <div
                              key={option.optionKey}
                              className={cn(
                                "flex items-start gap-2 rounded-md border p-2.5 text-xs sm:text-sm",
                                option.isCorrect
                                  ? "border-success/30 bg-success-subtle text-success"
                                  : "border-border bg-muted/35 text-foreground"
                              )}
                            >
                              <span className="font-extrabold">
                                {option.optionKey}.
                              </span>
                              <span className="flex-1 leading-relaxed font-semibold wrap-anywhere text-pretty">
                                {option.label}
                              </span>
                              {option.isCorrect && (
                                <CheckCircle2
                                  className="mt-0.5 size-4 shrink-0"
                                  aria-label="Correct answer"
                                />
                              )}
                            </div>
                          ))}
                        </div>
                        <p className="mt-2.5 text-xs leading-relaxed font-medium wrap-anywhere text-pretty text-muted-foreground sm:text-sm">
                          {q.explanation ||
                            "Add an explanation before publishing this question."}
                        </p>
                      </details>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {q.status !== "PUBLISHED" && (
                        <Button
                          size="xs"
                          className="h-8 rounded-md px-3 text-xs font-extrabold"
                          disabled={busy}
                          onClick={() => void publishQuestion(q.id)}
                        >
                          Publish question
                        </Button>
                      )}
                      <Button
                        size="icon-xs"
                        variant="outline"
                        className="size-8 rounded-md border-border bg-surface-elevated text-muted-foreground hover:border-destructive/40 hover:bg-destructive-subtle hover:text-destructive-text"
                        aria-label={`Archive ${q.id}`}
                        disabled={busy}
                        onClick={() => void archiveQuestion(q.id)}
                      >
                        <Trash2 aria-hidden="true" />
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
          <Card className="rounded-lg border border-border bg-surface-elevated py-3 shadow-2xs">
            <CardHeader className="flex flex-col justify-between gap-3 px-3.5 sm:px-4 xl:flex-row xl:items-center">
              <div className="flex items-center gap-2">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-accent text-accent-text">
                  <Tags
                    className="size-4"
                    strokeWidth={2.2}
                    aria-hidden="true"
                  />
                </span>
                <CardTitle className="font-display text-base font-extrabold tracking-tight text-foreground sm:text-lg">
                  Exam categories
                </CardTitle>
                <Badge
                  variant="outline"
                  className="rounded-sm px-2 py-0.5 text-xs font-extrabold tabular-nums"
                >
                  {categories.length}
                </Badge>
              </div>
              <Button
                type="button"
                size="sm"
                className="h-9 rounded-md px-3 text-xs font-extrabold"
                onClick={openCreateCategory}
              >
                <Plus data-icon="inline-start" aria-hidden="true" />
                Add Category
              </Button>
            </CardHeader>
            <CardContent className="px-3.5 sm:px-4">
              <div className="overflow-x-auto rounded-md border border-border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-16">Order</TableHead>
                      <TableHead>Category Name</TableHead>
                      <TableHead>Brand Color</TableHead>
                      <TableHead>Code</TableHead>
                      <TableHead>Folders / Exams</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {categories.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={7}>
                          <EmptyState
                            icon={<Tags aria-hidden="true" />}
                            title="No categories yet"
                            description="Create an exam category to organize student tracks."
                          />
                        </TableCell>
                      </TableRow>
                    )}
                    {categories.map((cat) => {
                      const catColor = normalizeHexColor(
                        cat.brandColor,
                        DEFAULT_BRAND_COLOR
                      )
                      const catTokens = buildBrandColorTokens(catColor, "light")
                      return (
                        <TableRow key={cat.id}>
                          <TableCell className="text-xs font-extrabold text-muted-foreground tabular-nums">
                            #{cat.order}
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center gap-2.5">
                              <span
                                aria-hidden="true"
                                className="flex size-9 shrink-0 items-center justify-center rounded-md shadow-2xs"
                                style={{
                                  backgroundColor: catColor,
                                  color: catTokens.primaryForeground,
                                }}
                              >
                                <CategoryBrandIcon
                                  iconKey={cat.brandIcon}
                                  className="size-4"
                                />
                              </span>
                              <div>
                                <p className="text-sm font-extrabold text-foreground">
                                  {cat.name}
                                </p>
                                <p className="text-xs font-semibold text-muted-foreground">
                                  {cat.description || cat.slug}
                                </p>
                              </div>
                            </div>
                          </TableCell>
                          <TableCell>
                            <span className="inline-flex items-center gap-1.5 rounded-sm border border-border bg-muted/40 px-2 py-0.5 font-mono text-xs font-bold text-foreground">
                              <span
                                aria-hidden="true"
                                className="size-3.5 rounded-sm border border-border/50"
                                style={{ backgroundColor: catColor }}
                              />
                              {catColor.toUpperCase()}
                            </span>
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant="outline"
                              className="rounded-sm font-mono text-xs font-extrabold"
                            >
                              {cat.code}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-xs font-bold text-muted-foreground tabular-nums">
                            {cat.folderCount ?? 0} folders ·{" "}
                            {cat.examCount ?? 0} exams
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant={cat.isActive ? "success" : "outline"}
                              className={cn(
                                "rounded-sm text-xs font-extrabold",
                                !cat.isActive &&
                                  "border-border bg-muted/50 text-muted-foreground"
                              )}
                            >
                              {cat.isActive ? "Active" : "Paused"}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <Button
                                size="xs"
                                variant="outline"
                                className="h-8 rounded-md border-border bg-surface-elevated px-2.5 text-xs font-extrabold text-foreground hover:border-primary/40 hover:bg-muted/40"
                                onClick={() => openEditCategory(cat)}
                              >
                                Edit
                              </Button>
                              <Button
                                size="xs"
                                variant="ghost"
                                className="h-8 rounded-md px-2.5 text-xs font-extrabold"
                                disabled={busy}
                                onClick={() => void toggleCategoryActive(cat)}
                              >
                                {cat.isActive ? "Pause" : "Activate"}
                              </Button>
                              <Button
                                size="icon-xs"
                                variant="ghost"
                                className="size-8 rounded-md text-muted-foreground hover:bg-destructive-subtle hover:text-destructive-text"
                                aria-label={`Delete ${cat.name}`}
                                disabled={busy}
                                onClick={() => void deleteCategory(cat)}
                              >
                                <Trash2 aria-hidden="true" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      )
                    })}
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
          <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
            <Card className="rounded-lg border border-border bg-surface-elevated py-3 shadow-2xs">
              <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 px-3.5 sm:px-4">
                <div className="flex items-center gap-2">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-accent text-accent-text">
                    <BookOpen
                      className="size-4"
                      strokeWidth={2.2}
                      aria-hidden="true"
                    />
                  </span>
                  <CardTitle className="font-display text-base font-extrabold tracking-tight text-foreground sm:text-lg">
                    Subjects ({subjects.length})
                  </CardTitle>
                </div>
                <Button
                  size="xs"
                  className="h-8 rounded-md px-3 text-xs font-extrabold"
                  onClick={() => setSubjectDialogOpen(true)}
                >
                  <Plus data-icon="inline-start" aria-hidden="true" />
                  Add Subject
                </Button>
              </CardHeader>
              <CardContent className="flex flex-col gap-2 px-3.5 sm:px-4">
                {subjects.length === 0 ? (
                  <EmptyState
                    icon={<BookOpen aria-hidden="true" />}
                    title="No subjects yet"
                    description="Create a subject before adding chapters and MCQs."
                  />
                ) : (
                  subjects.map((sub) => (
                    <div
                      key={sub.id}
                      className="flex items-center justify-between gap-3 rounded-md border border-border bg-surface-elevated px-3 py-2.5 transition-[background-color,border-color] duration-150 ease-out hover:border-primary/40"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-extrabold text-foreground">
                          {sub.name}
                        </p>
                        <p className="text-xs font-semibold text-muted-foreground tabular-nums">
                          {sub.topicCount ?? 0} chapters · {sub.slug}
                        </p>
                      </div>
                      <Button
                        size="icon-xs"
                        variant="ghost"
                        aria-label={`Delete subject ${sub.name}`}
                        className="size-8 shrink-0 rounded-md text-muted-foreground hover:bg-destructive-subtle hover:text-destructive-text"
                        disabled={busy}
                        onClick={() =>
                          void runAction(async () => {
                            await api.delete(
                              `/admin/curriculum?entity=SUBJECT&id=${encodeURIComponent(sub.id)}`
                            )
                          }, "Subject removed.")
                        }
                      >
                        <Trash2 aria-hidden="true" />
                      </Button>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            <Card className="rounded-lg border border-border bg-surface-elevated py-3 shadow-2xs">
              <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 px-3.5 sm:px-4">
                <div className="flex items-center gap-2">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-accent text-accent-text">
                    <Layers
                      className="size-4"
                      strokeWidth={2.2}
                      aria-hidden="true"
                    />
                  </span>
                  <CardTitle className="font-display text-base font-extrabold tracking-tight text-foreground sm:text-lg">
                    Topics / Chapters ({topics.length})
                  </CardTitle>
                </div>
                <Button
                  size="xs"
                  className="h-8 rounded-md px-3 text-xs font-extrabold"
                  onClick={() => {
                    if (!topicSubjectId && subjects[0]) {
                      setTopicSubjectId(subjects[0].id)
                    }
                    setTopicDialogOpen(true)
                  }}
                >
                  <Plus data-icon="inline-start" aria-hidden="true" />
                  Add Topic
                </Button>
              </CardHeader>
              <CardContent className="px-3.5 sm:px-4">
                {topics.length === 0 ? (
                  <EmptyState
                    icon={<Layers aria-hidden="true" />}
                    title="No topics yet"
                    description="Add chapters under your subjects to map questions."
                  />
                ) : (
                  <ScrollArea className="h-96 pr-3">
                    <div className="flex flex-col gap-2">
                      {topics.map((top) => (
                        <div
                          key={top.id}
                          className="flex items-center justify-between gap-3 rounded-md border border-border bg-surface-elevated px-3 py-2.5 transition-[background-color,border-color] duration-150 ease-out hover:border-primary/40"
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p className="text-sm font-extrabold text-foreground">
                                {top.name}
                              </p>
                              <Badge
                                variant="outline"
                                className="rounded-sm px-2 py-0.5 text-xs font-extrabold"
                              >
                                {top.subjectName}
                              </Badge>
                            </div>
                            <p className="mt-0.5 text-xs font-semibold text-muted-foreground tabular-nums">
                              {top.questionCount ?? 0} questions ·{" "}
                              {top.description || top.slug}
                            </p>
                          </div>
                          <Button
                            size="icon-xs"
                            variant="ghost"
                            aria-label={`Delete topic ${top.name}`}
                            className="size-8 shrink-0 rounded-md text-muted-foreground hover:bg-destructive-subtle hover:text-destructive-text"
                            disabled={busy}
                            onClick={() =>
                              void runAction(async () => {
                                await api.delete(
                                  `/admin/curriculum?entity=TOPIC&id=${encodeURIComponent(top.id)}`
                                )
                              }, "Topic removed.")
                            }
                          >
                            <Trash2 aria-hidden="true" />
                          </Button>
                        </div>
                      ))}
                    </div>
                  </ScrollArea>
                )}
              </CardContent>
            </Card>
          </div>

          {/* YouTube Video Lessons Library under Curriculum */}
          <Card className="mt-3 rounded-lg border border-border bg-surface-elevated py-3 shadow-2xs">
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 px-3.5 sm:px-4">
              <div className="flex items-center gap-2">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-warning-subtle text-warning">
                  <Video
                    className="size-4"
                    strokeWidth={2.2}
                    aria-hidden="true"
                  />
                </span>
                <div>
                  <CardTitle className="font-display text-base font-extrabold tracking-tight text-foreground sm:text-lg">
                    YouTube Video Lessons ({videos.length})
                  </CardTitle>
                  <p className="text-xs font-semibold text-muted-foreground">
                    Attach YouTube lessons to chapters and reuse them as pre-exam watch gates.
                  </p>
                </div>
              </div>
              <Button
                size="xs"
                className="h-8 rounded-md px-3 text-xs font-extrabold"
                onClick={() => setVideoDialogOpen(true)}
              >
                <Plus data-icon="inline-start" aria-hidden="true" />
                Add YouTube Video
              </Button>
            </CardHeader>
            <CardContent className="px-3.5 sm:px-4">
              {videos.length === 0 ? (
                <EmptyState
                  icon={<Video aria-hidden="true" />}
                  title="No YouTube lessons yet"
                  description="Add a YouTube video lesson and map it to any topic or pre-exam gate."
                />
              ) : (
                <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                  {videos.map((vid) => (
                    <div
                      key={vid.id}
                      className="flex items-center justify-between gap-3 rounded-md border border-border bg-surface-elevated p-2.5 transition-[background-color,border-color] duration-150 hover:border-primary/40"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-accent text-accent-text">
                          <PlayCircle className="size-4.5" aria-hidden="true" />
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-extrabold text-foreground">
                            {vid.title}
                          </p>
                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs font-semibold text-muted-foreground tabular-nums">
                            <span>YT: {vid.youtubeVideoId}</span>
                            {vid.durationSec > 0 && (
                              <span>· {formatVideoDuration(vid.durationSec)}</span>
                            )}
                            {vid.topicName && (
                              <Badge
                                variant="outline"
                                className="rounded-sm px-1.5 py-0 text-xs font-bold"
                              >
                                {vid.topicName}
                              </Badge>
                            )}
                          </div>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <Button
                          asChild
                          size="icon-xs"
                          variant="ghost"
                          aria-label={`Open ${vid.title} on YouTube`}
                          className="size-8 rounded-md text-muted-foreground hover:text-foreground"
                        >
                          <a
                            href={getYouTubeWatchUrl(vid.youtubeVideoId)}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            <ExternalLink aria-hidden="true" />
                          </a>
                        </Button>
                        <Button
                          size="icon-xs"
                          variant="ghost"
                          aria-label={`Delete video ${vid.title}`}
                          className="size-8 rounded-md text-muted-foreground hover:bg-destructive-subtle hover:text-destructive-text"
                          disabled={busy}
                          onClick={() =>
                            void runAction(async () => {
                              await api.delete(
                                `/admin/curriculum?entity=VIDEO&id=${encodeURIComponent(vid.id)}`
                              )
                            }, "YouTube video removed.")
                          }
                        >
                          <Trash2 aria-hidden="true" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* =================================================================== */}
        {/* TAB 4: HIERARCHICAL QUESTION BANK & REUSABLE TEST SETS              */}
        {/* =================================================================== */}
        <TabsContent value="QUESTION_BANK">
          <Card className="rounded-lg border border-border bg-surface-elevated py-3 shadow-2xs">
            <CardHeader className="flex flex-col justify-between gap-3 px-3.5 sm:px-4 xl:flex-row xl:items-center">
              <div className="flex items-center gap-2">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-accent text-accent-text">
                  <Database
                    className="size-4"
                    strokeWidth={2.2}
                    aria-hidden="true"
                  />
                </span>
                <CardTitle className="font-display text-base font-extrabold tracking-tight text-foreground sm:text-lg">
                  Question bank &amp; test sets
                </CardTitle>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-9 rounded-md border-border bg-surface-elevated px-3 text-xs font-extrabold text-foreground hover:border-primary/40 hover:bg-muted/40"
                  onClick={() => {
                    if (!folderCategoryId && categories[0]) {
                      setFolderCategoryId(categories[0].id)
                    }
                    setFolderDialogOpen(true)
                  }}
                >
                  <FolderPlus data-icon="inline-start" aria-hidden="true" />
                  New Folder
                </Button>
                <Button
                  type="button"
                  size="sm"
                  className="h-9 rounded-md px-3 text-xs font-extrabold"
                  onClick={() => {
                    if (!paperFolderId && qbFolders[0]) {
                      setPaperFolderId(qbFolders[0].id)
                    }
                    setPaperDialogOpen(true)
                  }}
                >
                  <FilePlus2 data-icon="inline-start" aria-hidden="true" />
                  New Test Set
                </Button>
              </div>
            </CardHeader>
            <CardContent className="px-3.5 sm:px-4">
              <div className="overflow-x-auto rounded-md border border-border">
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
                    {qbFolders.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={5}>
                          <EmptyState
                            icon={<Database aria-hidden="true" />}
                            title="No folders yet"
                            description="Create a folder, then add past papers or reusable test sets."
                          />
                        </TableCell>
                      </TableRow>
                    )}
                    {qbFolders.map((folder) => (
                      <TableRow key={folder.id}>
                        <TableCell>
                          <div
                            style={{
                              paddingLeft: `${(folder.depth ?? 0) * 18}px`,
                            }}
                          >
                            <p className="text-sm font-extrabold text-foreground">
                              {(folder.depth ?? 0) > 0 ? "↳ " : ""}
                              {folder.name}
                            </p>
                            <p className="text-xs font-semibold text-muted-foreground tabular-nums">
                              {folder.path}
                            </p>
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant="outline"
                            className="rounded-sm border-border bg-muted/40 text-xs font-extrabold text-foreground"
                          >
                            {folder.categoryName ?? folder.category}
                          </Badge>
                        </TableCell>
                        <TableCell className="font-mono text-xs font-extrabold text-foreground tabular-nums">
                          {folder.shortCode}
                        </TableCell>
                        <TableCell className="text-xs font-bold text-muted-foreground tabular-nums">
                          {folder.childFolderCount ?? 0} folders ·{" "}
                          {folder.paperCount} sets
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <Button
                              asChild
                              size="xs"
                              variant="outline"
                              className="h-8 rounded-md border-border bg-surface-elevated px-2.5 text-xs font-extrabold text-foreground hover:border-primary/40 hover:bg-muted/40"
                            >
                              <Link href={`/question-bank/${folder.id}`}>
                                Open
                                <ExternalLink
                                  data-icon="inline-end"
                                  aria-hidden="true"
                                />
                              </Link>
                            </Button>
                            <Button
                              size="icon-xs"
                              variant="ghost"
                              aria-label={`Archive folder ${folder.name}`}
                              className="size-8 rounded-md text-muted-foreground hover:bg-destructive-subtle hover:text-destructive-text"
                              disabled={busy}
                              onClick={() =>
                                void runAction(async () => {
                                  await api.delete(
                                    `/admin/question-bank?entity=FOLDER&id=${encodeURIComponent(folder.id)}`
                                  )
                                }, "Folder archived.")
                              }
                            >
                              <Trash2 aria-hidden="true" />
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
          <Card className="rounded-lg border border-border bg-surface-elevated py-3 shadow-2xs">
            <CardHeader className="flex flex-col justify-between gap-3 px-3.5 sm:px-4 xl:flex-row xl:items-center">
              <div className="flex items-center gap-2">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-accent text-accent-text">
                  <Timer
                    className="size-4"
                    strokeWidth={2.2}
                    aria-hidden="true"
                  />
                </span>
                <CardTitle className="font-display text-base font-extrabold tracking-tight text-foreground sm:text-lg">
                  Live &amp; scheduled exams
                </CardTitle>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant={showArchiveExams ? "outline-primary" : "outline"}
                  className={cn(
                    "h-9 rounded-md px-3 text-xs font-extrabold",
                    showArchiveExams
                      ? "bg-accent text-accent-text hover:text-accent-text"
                      : "border-border bg-surface-elevated text-foreground hover:border-primary/40 hover:bg-muted/40"
                  )}
                  aria-pressed={showArchiveExams}
                  onClick={() => setShowArchiveExams((v) => !v)}
                >
                  {showArchiveExams
                    ? "Archive papers included"
                    : "Include archive papers"}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  className="h-9 rounded-md px-3 text-xs font-extrabold"
                  onClick={() => {
                    if (!examCategoryId && categories[0]) {
                      setExamCategoryId(categories[0].id)
                    }
                    setExamDialogOpen(true)
                  }}
                >
                  <Plus data-icon="inline-start" aria-hidden="true" />
                  Create Live Exam
                </Button>
              </div>
            </CardHeader>
            <CardContent className="flex flex-col gap-3 px-3.5 sm:px-4">
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <SearchInput
                  aria-label="Search exams"
                  value={examSearch}
                  onChange={(event) => setExamSearch(event.target.value)}
                  placeholder="Search exams or categories..."
                  containerClassName="w-full sm:max-w-md"
                />
                <Badge
                  variant="outline"
                  className="rounded-sm px-2.5 py-1 text-xs font-extrabold tabular-nums"
                >
                  {filteredExams.length}{" "}
                  {filteredExams.length === 1 ? "exam" : "exams"}
                </Badge>
              </div>
              <div className="overflow-x-auto rounded-md border border-border">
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
                    {filteredExams.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={6}>
                          <EmptyState
                            icon={<Timer aria-hidden="true" />}
                            title="No matching exams"
                            description="Create an exam or adjust your search and archive filter."
                          />
                        </TableCell>
                      </TableRow>
                    )}
                    {filteredExams.map((ex) => (
                      <TableRow key={ex.id}>
                        <TableCell>
                          <p className="text-sm font-extrabold text-foreground">
                            {ex.title}
                          </p>
                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs font-semibold text-muted-foreground tabular-nums">
                            <span>
                              {ex.type}
                              {ex.startsAtMs
                                ? ` · Starts ${new Date(ex.startsAtMs).toLocaleString()}`
                                : ""}
                            </span>
                            {ex.videoLesson && (
                              <Badge
                                variant={
                                  ex.requireVideoBeforeExam
                                    ? "warning"
                                    : "accent"
                                }
                                className="gap-1 rounded-sm px-1.5 py-0 text-xs font-extrabold"
                              >
                                <PlayCircle
                                  className="size-3"
                                  aria-hidden="true"
                                />
                                {ex.requireVideoBeforeExam
                                  ? `Watch ${ex.minVideoWatchPercent ?? 80}% Gate`
                                  : "YouTube Lesson"}
                              </Badge>
                            )}
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant="outline"
                            className="rounded-sm text-xs font-extrabold"
                          >
                            {ex.categoryName ?? ex.targetTrack}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-xs font-bold text-muted-foreground tabular-nums">
                          {ex.questionIds.length} Qs · {ex.durationMin} min
                        </TableCell>
                        <TableCell className="text-xs font-extrabold text-foreground tabular-nums">
                          {ex.attemptCount.toLocaleString()}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={
                              ex.status === "PUBLISHED" ? "success" : "outline"
                            }
                            className={cn(
                              "rounded-sm text-xs font-extrabold",
                              ex.status !== "PUBLISHED" &&
                                "border-border bg-muted/50 text-foreground"
                            )}
                          >
                            {ex.status}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <Button
                              type="button"
                              size="xs"
                              variant={
                                ex.videoLesson ? "outline-primary" : "outline"
                              }
                              className="h-8 rounded-md px-2.5 text-xs font-extrabold"
                              onClick={() => openVideoGateDialog(ex)}
                            >
                              <Video
                                data-icon="inline-start"
                                aria-hidden="true"
                              />
                              {ex.videoLesson ? "Video Gate" : "Add Video"}
                            </Button>
                            <Button
                              asChild
                              size="xs"
                              variant="outline"
                              className="h-8 rounded-md border-border bg-surface-elevated px-2.5 text-xs font-extrabold text-foreground hover:border-primary/40 hover:bg-muted/40"
                            >
                              <Link href={`/exams/${ex.id}`}>Open</Link>
                            </Button>
                            <Button
                              size="xs"
                              variant="ghost"
                              className="h-8 rounded-md px-2.5 text-xs font-extrabold"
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
        {/* TAB 5B: ARCHIVE LIFECYCLE MANAGEMENT                                */}
        {/* =================================================================== */}
        <TabsContent value="ARCHIVE">
          <AdminArchivePanel />
        </TabsContent>

        {/* =================================================================== */}
        {/* TAB 6: USERS & ROLE MANAGEMENT                                      */}
        {/* =================================================================== */}
        <TabsContent value="USERS">
          <Card className="rounded-lg border border-border bg-surface-elevated py-3 shadow-2xs">
            <CardHeader className="flex flex-col justify-between gap-3 px-3.5 sm:px-4 xl:flex-row xl:items-center">
              <div className="flex items-center gap-2">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-accent text-accent-text">
                  <Users
                    className="size-4"
                    strokeWidth={2.2}
                    aria-hidden="true"
                  />
                </span>
                <CardTitle className="font-display text-base font-extrabold tracking-tight text-foreground sm:text-lg">
                  People &amp; permissions
                </CardTitle>
              </div>
              <SearchInput
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                aria-label="Search users"
                placeholder="Search users..."
                containerClassName="w-full sm:w-72"
              />
            </CardHeader>
            <CardContent className="flex flex-col gap-3 px-3.5 sm:px-4">
              <div className="flex flex-wrap items-end gap-3">
                <Field className="w-full sm:w-48">
                  <FieldLabel htmlFor="admin-user-role-filter">Role</FieldLabel>
                  <Select
                    value={userRoleFilter}
                    onValueChange={setUserRoleFilter}
                  >
                    <SelectTrigger
                      id="admin-user-role-filter"
                      size="sm"
                      className="w-full rounded-md border-border bg-surface-elevated font-semibold"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        {[
                          "ALL",
                          "STUDENT",
                          "TEACHER",
                          "INSTRUCTOR",
                          "MODERATOR",
                          "ADMIN",
                          "SUPER_ADMIN",
                        ].map((role) => (
                          <SelectItem key={role} value={role}>
                            {role === "ALL"
                              ? "All roles"
                              : role.toLowerCase().replaceAll("_", " ")}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </Field>
                <Field className="w-full sm:w-48">
                  <FieldLabel htmlFor="admin-user-status-filter">
                    Account status
                  </FieldLabel>
                  <Select
                    value={userStatusFilter}
                    onValueChange={setUserStatusFilter}
                  >
                    <SelectTrigger
                      id="admin-user-status-filter"
                      size="sm"
                      className="w-full rounded-md border-border bg-surface-elevated font-semibold"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        <SelectItem value="ALL">All accounts</SelectItem>
                        <SelectItem value="ACTIVE">Active</SelectItem>
                        <SelectItem value="SUSPENDED">Suspended</SelectItem>
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </Field>
                <span className="pb-2 text-xs font-extrabold text-muted-foreground tabular-nums">
                  {filteredUsers.length} of {users.length} people
                </span>
              </div>
              <div className="overflow-x-auto rounded-md border border-border">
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
                    {filteredUsers.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={5}>
                          <EmptyState
                            icon={<Users aria-hidden="true" />}
                            title="No matching people"
                            description="Try another name, email, role, or account status."
                          />
                        </TableCell>
                      </TableRow>
                    )}
                    {filteredUsers.map((u) => (
                      <TableRow key={u.id}>
                        <TableCell>
                          <p className="text-sm font-extrabold text-foreground">
                            {u.name || "Unnamed"}
                          </p>
                          <p className="text-xs font-semibold text-muted-foreground">
                            {u.email}
                            {u.phone ? ` · ${u.phone}` : ""}
                          </p>
                        </TableCell>
                        <TableCell>
                          {u.role === "SUPER_ADMIN" ? (
                            <Badge
                              variant="outline"
                              className="rounded-sm border-primary/30 bg-accent text-xs font-extrabold text-accent-text"
                            >
                              Super admin
                            </Badge>
                          ) : (
                            <Select
                              disabled={busy || u.id === currentUserId}
                              value={u.role}
                              onValueChange={(val) =>
                                void updateUserRole(u.id, val)
                              }
                            >
                              <SelectTrigger
                                size="sm"
                                aria-label={`Role for ${u.name || u.email}`}
                                className="w-36 rounded-md border-border bg-surface-elevated text-xs font-bold"
                              >
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectGroup>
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
                                </SelectGroup>
                              </SelectContent>
                            </Select>
                          )}
                        </TableCell>
                        <TableCell className="text-xs font-bold text-muted-foreground tabular-nums">
                          {u.contributorPoints} XP · {u.attemptCount} exams ·{" "}
                          {u.streakDays}d streak
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={u.isActive ? "success" : "warning"}
                            className="rounded-sm text-xs font-extrabold"
                          >
                            {u.isActive ? "Active" : "Suspended"}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          <Button
                            size="xs"
                            variant="outline"
                            className="h-8 rounded-md border-border bg-surface-elevated px-2.5 text-xs font-extrabold text-foreground hover:border-primary/40 hover:bg-muted/40"
                            disabled={
                              busy ||
                              u.id === currentUserId ||
                              u.role === "SUPER_ADMIN"
                            }
                            onClick={() => void toggleUserActive(u)}
                          >
                            {u.id === currentUserId
                              ? "Your account"
                              : u.isActive
                                ? "Suspend"
                                : "Activate"}
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              <PaginationBar
                pagination={userPagination}
                onPageChange={setUserPage}
                loading={loadingUsers}
              />
            </CardContent>
          </Card>
        </TabsContent>

        {/* =================================================================== */}
        {/* TAB 7: STUDENT QUESTION REPORTS                                     */}
        {/* =================================================================== */}
        <TabsContent value="REPORTS">
          <Card className="rounded-lg border border-border bg-surface-elevated py-3 shadow-2xs">
            <CardHeader className="flex flex-col justify-between gap-3 px-3.5 sm:flex-row sm:items-center sm:px-4">
              <div className="flex items-center gap-2">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-accent text-accent-text">
                  <ClipboardCheck
                    className="size-4"
                    strokeWidth={2.2}
                    aria-hidden="true"
                  />
                </span>
                <CardTitle className="font-display text-base font-extrabold tracking-tight text-foreground sm:text-lg">
                  Student Reports
                </CardTitle>
                <Badge
                  variant="outline"
                  className="rounded-sm px-2 py-0.5 text-xs font-extrabold tabular-nums"
                >
                  {filteredReports.length}
                </Badge>
              </div>
              <Field className="w-full sm:w-48">
                <FieldLabel htmlFor="admin-report-status" className="sr-only">
                  Report status
                </FieldLabel>
                <Select
                  value={reportStatusFilter}
                  onValueChange={setReportStatusFilter}
                >
                  <SelectTrigger
                    id="admin-report-status"
                    size="sm"
                    className="w-full rounded-md border-border bg-surface-elevated font-semibold"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      {["ALL", "PENDING", "RESOLVED", "REJECTED"].map(
                        (status) => (
                          <SelectItem key={status} value={status}>
                            {status === "ALL"
                              ? "All reports"
                              : status.toLowerCase()}
                          </SelectItem>
                        )
                      )}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </Field>
            </CardHeader>
            <CardContent className="flex flex-col gap-2.5 px-3.5 sm:px-4">
              {filteredReports.length === 0 ? (
                <EmptyState
                  icon={<ClipboardCheck aria-hidden="true" />}
                  title={
                    reports.length
                      ? "No reports in this view"
                      : "No reports yet"
                  }
                  description="Student feedback will appear here when someone flags a question."
                />
              ) : (
                filteredReports.map((r) => (
                  <div
                    key={r.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border bg-surface-elevated p-3.5 transition-[background-color,border-color] duration-150 ease-out hover:border-primary/40"
                  >
                    <div className="flex flex-col gap-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge
                          variant={
                            r.status === "PENDING"
                              ? "warning"
                              : r.status === "RESOLVED"
                                ? "success"
                                : "outline"
                          }
                          className="rounded-sm px-2 py-0.5 text-xs font-extrabold"
                        >
                          {r.status}
                        </Badge>
                        <span className="text-sm font-extrabold text-foreground">
                          {r.reason}
                        </span>
                      </div>
                      <p className="text-sm font-semibold text-foreground">
                        {r.details}
                      </p>
                      <p className="text-xs font-bold text-muted-foreground">
                        Question: {r.questionId} · By {r.reportedByName}
                      </p>
                    </div>
                    {r.status === "PENDING" && (
                      <div className="flex gap-1.5">
                        <Button
                          size="xs"
                          className="h-8 rounded-md px-3 text-xs font-extrabold"
                          disabled={busy}
                          onClick={() => void resolveReport(r.id, "RESOLVED")}
                        >
                          <CheckCircle2
                            data-icon="inline-start"
                            aria-hidden="true"
                          />
                          Resolve
                        </Button>
                        <Button
                          size="xs"
                          variant="outline"
                          className="h-8 rounded-md border-border bg-surface-elevated px-3 text-xs font-extrabold text-foreground hover:border-primary/40 hover:bg-muted/40"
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
          <Card className="rounded-lg border border-border bg-surface-elevated py-3 shadow-2xs">
            <CardHeader className="flex flex-col justify-between gap-3 px-3.5 sm:flex-row sm:items-center sm:px-4">
              <div className="flex items-center gap-2">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-accent text-accent-text">
                  <Shield
                    className="size-4"
                    strokeWidth={2.2}
                    aria-hidden="true"
                  />
                </span>
                <CardTitle className="font-display text-base font-extrabold tracking-tight text-foreground sm:text-lg">
                  Security Audit Trail
                </CardTitle>
              </div>
              <div
                className="flex flex-wrap items-center gap-1 rounded-md border border-border bg-muted/40 p-1"
                role="group"
                aria-label="Filter audit severity"
              >
                {(["ALL", "INFO", "WARN", "CRITICAL"] as const).map((sev) => (
                  <Button
                    key={sev}
                    type="button"
                    size="xs"
                    variant={severityFilter === sev ? "default" : "ghost"}
                    className={cn(
                      "h-7 rounded-sm px-2.5 text-xs font-extrabold",
                      severityFilter !== sev &&
                        "text-muted-foreground hover:bg-surface-elevated hover:text-foreground"
                    )}
                    aria-pressed={severityFilter === sev}
                    onClick={() => setSeverityFilter(sev)}
                  >
                    {sev}
                  </Button>
                ))}
              </div>
            </CardHeader>
            <CardContent className="flex flex-col gap-2 px-3.5 sm:px-4">
              {filteredAuditLogs.length === 0 && (
                <EmptyState
                  icon={<Shield aria-hidden="true" />}
                  title="No matching security events"
                  description="Choose another severity to review recent platform activity."
                />
              )}
              {filteredAuditLogs.map((log) => (
                <div
                  key={log.id}
                  className="flex flex-col justify-between gap-2 rounded-md border border-border bg-surface-elevated px-3.5 py-2.5 text-xs transition-[background-color,border-color] duration-150 ease-out hover:border-primary/40 sm:flex-row sm:items-center sm:text-sm"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge
                      variant={
                        log.severity === "CRITICAL"
                          ? "destructive"
                          : log.severity === "WARN"
                            ? "warning"
                            : "outline"
                      }
                      className={cn(
                        "rounded-sm px-2 py-0.5 text-xs font-extrabold",
                        log.severity === "INFO" &&
                          "border-border bg-muted/50 text-foreground"
                      )}
                    >
                      {log.severity}
                    </Badge>
                    <span className="font-mono font-bold text-foreground">
                      {log.action}
                    </span>
                    {log.actorEmail && (
                      <span className="font-semibold text-muted-foreground">
                        ({log.actorEmail})
                      </span>
                    )}
                  </div>
                  <span className="text-xs font-bold text-muted-foreground tabular-nums">
                    {log.ip} · {new Date(log.timestamp).toLocaleString()}
                  </span>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="BILLING">
          <AdminBillingPanel />
        </TabsContent>
      </Tabs>

      {/* ==================== DIALOGS (Official shadcn Dialog) ==================== */}

      {/* 1. Category Create / Edit Dialog */}
      <Dialog open={catDialogOpen} onOpenChange={setCatDialogOpen}>
        <DialogContent className="max-h-11/12 overflow-y-auto rounded-lg sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {editingCat ? "Edit Category" : "Create Category"}
            </DialogTitle>
          </DialogHeader>
          <FieldGroup className="gap-3.5">
            <Field>
              <FieldLabel htmlFor="cat-name">Category Name</FieldLabel>
              <Input
                id="cat-name"
                value={catName}
                onChange={(e) => setCatName(e.target.value)}
                placeholder="e.g. HSC Science, Medical & Dental, IELTS"
                className={MODAL_INPUT_CLASS}
              />
            </Field>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field>
                <FieldLabel htmlFor="cat-code">Short Code</FieldLabel>
                <Input
                  id="cat-code"
                  value={catCode}
                  onChange={(e) => setCatCode(e.target.value)}
                  placeholder="e.g. HSC_SCI"
                  className={MODAL_INPUT_CLASS}
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="cat-order">Display Order</FieldLabel>
                <Input
                  id="cat-order"
                  type="number"
                  value={catOrder}
                  onChange={(e) => setCatOrder(e.target.value)}
                  className={MODAL_INPUT_CLASS}
                />
              </Field>
            </div>
            <Field>
              <FieldLabel htmlFor="cat-brand-color">
                Category Brand Color
              </FieldLabel>
              <div className="flex flex-col gap-3 rounded-md border border-border bg-muted/35 p-3">
                <div className="flex flex-wrap items-center gap-2">
                  {BRAND_COLOR_PRESETS.map((preset) => {
                    const selected =
                      normalizeHexColor(catBrandColor) === preset.hex
                    const swatchTokens = buildBrandColorTokens(
                      preset.hex,
                      "light"
                    )
                    return (
                      <button
                        key={preset.hex}
                        type="button"
                        title={`${preset.name} (${preset.hex})`}
                        aria-label={`Select ${preset.name}`}
                        onClick={() => setCatBrandColor(preset.hex)}
                        className={cn(
                          "flex size-7 items-center justify-center rounded-md border transition-[border-color,box-shadow] duration-150 ease-out hover:ring-2 hover:ring-ring/50",
                          selected
                            ? "border-foreground ring-2 ring-foreground ring-offset-2 ring-offset-surface-elevated"
                            : "border-transparent"
                        )}
                        style={{
                          backgroundColor: preset.hex,
                          color: swatchTokens.primaryForeground,
                        }}
                      >
                        {selected && (
                          <Check className="size-3.5" aria-hidden="true" />
                        )}
                      </button>
                    )
                  })}
                </div>
                <div className="flex items-center gap-2.5">
                  <input
                    id="cat-brand-color-picker"
                    type="color"
                    aria-label="Pick custom brand color"
                    value={normalizeHexColor(catBrandColor)}
                    onChange={(e) => setCatBrandColor(e.target.value)}
                    className="h-10 w-12 shrink-0 cursor-pointer rounded-md border border-border bg-surface-elevated p-1"
                  />
                  <Input
                    id="cat-brand-color"
                    value={catBrandColor}
                    onChange={(e) => setCatBrandColor(e.target.value)}
                    placeholder={DEFAULT_BRAND_COLOR}
                    className="h-10 rounded-md font-mono text-sm font-semibold"
                  />
                </div>
                {(() => {
                  const preview = buildBrandColorTokens(catBrandColor, "light")
                  return (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-surface-elevated px-3 py-2">
                      <div className="flex items-center gap-2">
                        <span
                          className="inline-flex items-center gap-1.5 rounded-sm px-2 py-0.5 text-xs font-extrabold"
                          style={{
                            backgroundColor: preview.accent,
                            color: preview.accentForeground,
                          }}
                        >
                          <CategoryBrandIcon
                            iconKey={catBrandIcon}
                            className="size-3.5"
                          />
                          {catName.trim() || "Category Preview"}
                        </span>
                        <span className="text-xs font-semibold text-muted-foreground">
                          Live theme preview
                        </span>
                      </div>
                      <span
                        className="inline-flex items-center rounded-md px-2.5 py-1 text-xs font-extrabold shadow-2xs"
                        style={{
                          backgroundColor: preview.primary,
                          color: preview.primaryForeground,
                        }}
                      >
                        Enter Exam Room
                      </span>
                    </div>
                  )
                })()}
              </div>
            </Field>
            <Field>
              <FieldLabel>Category Brand Icon</FieldLabel>
              <div className="grid grid-cols-5 gap-2 rounded-md border border-border bg-muted/35 p-2.5">
                {CATEGORY_ICON_OPTIONS.map((opt) => {
                  const IconComp = opt.icon
                  const selected = normalizeBrandIcon(catBrandIcon) === opt.key
                  const normalizedColor = normalizeHexColor(
                    catBrandColor,
                    DEFAULT_BRAND_COLOR
                  )
                  const selectedTokens = buildBrandColorTokens(
                    normalizedColor,
                    "light"
                  )
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      title={opt.label}
                      aria-label={opt.label}
                      onClick={() => setCatBrandIcon(opt.key)}
                      className={cn(
                        "flex h-9 items-center justify-center rounded-md border transition-[background-color,border-color,color] duration-150 ease-out",
                        selected
                          ? "border-transparent shadow-2xs"
                          : "border-border bg-surface-elevated text-muted-foreground hover:border-primary/40 hover:bg-muted/40 hover:text-foreground"
                      )}
                      style={
                        selected
                          ? {
                              backgroundColor: normalizedColor,
                              color: selectedTokens.primaryForeground,
                            }
                          : undefined
                      }
                    >
                      <IconComp
                        className="size-4"
                        strokeWidth={2}
                        aria-hidden="true"
                      />
                    </button>
                  )
                })}
              </div>
            </Field>
            <Field>
              <FieldLabel htmlFor="cat-desc">Description</FieldLabel>
              <Textarea
                id="cat-desc"
                value={catDesc}
                onChange={(e) => setCatDesc(e.target.value)}
                placeholder="Short description shown to students"
                rows={2}
                className={MODAL_TEXTAREA_CLASS}
              />
            </Field>
          </FieldGroup>
          <DialogFooter>
            <Button
              variant="outline"
              size="sm"
              className={MODAL_BTN_CLASS}
              onClick={() => setCatDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button
              size="sm"
              className={MODAL_BTN_CLASS}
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
        <DialogContent className="max-h-11/12 overflow-y-auto rounded-lg sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Add New Subject</DialogTitle>
          </DialogHeader>
          <Field className="gap-2">
            <FieldLabel htmlFor="sub-name">Subject Name</FieldLabel>
            <Input
              id="sub-name"
              value={subjectName}
              onChange={(e) => setSubjectName(e.target.value)}
              placeholder="e.g. উচ্চতর গণিত (Higher Math)"
              className={MODAL_INPUT_CLASS}
            />
          </Field>
          <DialogFooter>
            <Button
              variant="outline"
              size="sm"
              className={MODAL_BTN_CLASS}
              onClick={() => setSubjectDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button
              size="sm"
              className={MODAL_BTN_CLASS}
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
        <DialogContent className="max-h-11/12 overflow-y-auto rounded-lg sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Add Topic / Chapter</DialogTitle>
          </DialogHeader>
          <FieldGroup className="gap-3.5">
            <Field>
              <FieldLabel htmlFor="admin-control-0">Parent Subject</FieldLabel>
              <Select value={topicSubjectId} onValueChange={setTopicSubjectId}>
                <SelectTrigger
                  id="admin-control-0"
                  size="sm"
                  className={MODAL_SELECT_CLASS}
                >
                  <SelectValue placeholder="Choose subject" />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {subjects.map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.name}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </Field>
            <Field>
              <FieldLabel htmlFor="top-name">Chapter Name</FieldLabel>
              <Input
                id="top-name"
                value={topicName}
                onChange={(e) => setTopicName(e.target.value)}
                placeholder="e.g. জৈব রসায়ন (Organic Chemistry)"
                className={MODAL_INPUT_CLASS}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="top-desc">Description</FieldLabel>
              <Textarea
                id="top-desc"
                value={topicDesc}
                onChange={(e) => setTopicDesc(e.target.value)}
                rows={2}
                className={MODAL_TEXTAREA_CLASS}
              />
            </Field>
          </FieldGroup>
          <DialogFooter>
            <Button
              variant="outline"
              size="sm"
              className={MODAL_BTN_CLASS}
              onClick={() => setTopicDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button
              size="sm"
              className={MODAL_BTN_CLASS}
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
        <DialogContent className="flex max-h-11/12 flex-col overflow-hidden rounded-lg sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>Author Reusable MCQ Question</DialogTitle>
            <DialogDescription>
              Published questions are immediately reusable across Quick
              Practice, Question Bank sets, Live Exams, and Spaced Review.
            </DialogDescription>
          </DialogHeader>
          <div className="min-h-0 flex-1 overflow-y-auto pr-1">
            <FieldGroup className="gap-3.5">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field>
                  <FieldLabel htmlFor="admin-control-1">
                    Topic / Chapter
                  </FieldLabel>
                  <Select value={qTopicId} onValueChange={setQTopicId}>
                    <SelectTrigger
                      id="admin-control-1"
                      size="sm"
                      className={MODAL_SELECT_CLASS}
                    >
                      <SelectValue placeholder="Select topic" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        {topics.map((t) => (
                          <SelectItem key={t.id} value={t.id}>
                            {t.subjectName} — {t.name}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </Field>
                <Field>
                  <FieldLabel htmlFor="admin-control-2">
                    Difficulty (1–5)
                  </FieldLabel>
                  <Select value={qDifficulty} onValueChange={setQDifficulty}>
                    <SelectTrigger
                      id="admin-control-2"
                      size="sm"
                      className={MODAL_SELECT_CLASS}
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        {["1", "2", "3", "4", "5"].map((d) => (
                          <SelectItem key={d} value={d}>
                            Level {d}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </Field>
              </div>

              <Field>
                <FieldLabel htmlFor="q-stmt">Question Statement</FieldLabel>
                <Textarea
                  id="q-stmt"
                  value={qStatement}
                  onChange={(e) => setQStatement(e.target.value)}
                  placeholder="Write the MCQ statement in Bangla or English..."
                  rows={3}
                  className={MODAL_TEXTAREA_CLASS}
                />
              </Field>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field>
                  <FieldLabel htmlFor="q-a">Option A</FieldLabel>
                  <Input
                    id="q-a"
                    value={qOptA}
                    onChange={(e) => setQOptA(e.target.value)}
                    className={MODAL_INPUT_CLASS}
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="q-b">Option B</FieldLabel>
                  <Input
                    id="q-b"
                    value={qOptB}
                    onChange={(e) => setQOptB(e.target.value)}
                    className={MODAL_INPUT_CLASS}
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="q-c">Option C</FieldLabel>
                  <Input
                    id="q-c"
                    value={qOptC}
                    onChange={(e) => setQOptC(e.target.value)}
                    className={MODAL_INPUT_CLASS}
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="q-d">Option D</FieldLabel>
                  <Input
                    id="q-d"
                    value={qOptD}
                    onChange={(e) => setQOptD(e.target.value)}
                    className={MODAL_INPUT_CLASS}
                  />
                </Field>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field>
                  <FieldLabel htmlFor="admin-control-3">
                    Correct Option
                  </FieldLabel>
                  <Select
                    value={qCorrect}
                    onValueChange={(v) => setQCorrect(v as OptionKey)}
                  >
                    <SelectTrigger
                      id="admin-control-3"
                      size="sm"
                      className={MODAL_SELECT_CLASS}
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        {(["A", "B", "C", "D"] as const).map((k) => (
                          <SelectItem key={k} value={k}>
                            Option {k}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </Field>
                <Field>
                  <FieldLabel htmlFor="q-src">
                    Exam Source Tags (comma-separated)
                  </FieldLabel>
                  <Input
                    id="q-src"
                    value={qSources}
                    onChange={(e) => setQSources(e.target.value)}
                    placeholder="46th BCS, Dental 2024-25"
                    className={MODAL_INPUT_CLASS}
                  />
                </Field>
              </div>

              <Field>
                <FieldLabel htmlFor="q-exp">Detailed Explanation</FieldLabel>
                <Textarea
                  id="q-exp"
                  value={qExplanation}
                  onChange={(e) => setQExplanation(e.target.value)}
                  rows={2}
                  className={MODAL_TEXTAREA_CLASS}
                />
              </Field>

              <Label
                htmlFor="q-publish-now"
                className="flex cursor-pointer items-center gap-2.5 text-sm font-semibold text-foreground"
              >
                <Checkbox
                  id="q-publish-now"
                  checked={qPublishNow}
                  onCheckedChange={(v) => setQPublishNow(v === true)}
                />
                Publish immediately
              </Label>
            </FieldGroup>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              size="sm"
              className={MODAL_BTN_CLASS}
              onClick={() => setQuestionDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button
              size="sm"
              className={MODAL_BTN_CLASS}
              disabled={
                busy ||
                !qTopicId ||
                !qStatement.trim() ||
                !qOptA.trim() ||
                !qOptB.trim()
              }
              onClick={() => void createQuestion()}
            >
              Save Question
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 5. Create Nested Question Bank Folder Dialog */}
      <Dialog open={folderDialogOpen} onOpenChange={setFolderDialogOpen}>
        <DialogContent className="max-h-11/12 overflow-y-auto rounded-lg sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Create Question Bank Folder</DialogTitle>
          </DialogHeader>
          <FieldGroup className="gap-3.5">
            <Field>
              <FieldLabel htmlFor="admin-control-4">Category</FieldLabel>
              <Select
                value={folderCategoryId}
                onValueChange={setFolderCategoryId}
              >
                <SelectTrigger
                  id="admin-control-4"
                  size="sm"
                  className={MODAL_SELECT_CLASS}
                >
                  <SelectValue placeholder="Choose category" />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {categories.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name} ({c.code})
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </Field>
            <Field>
              <FieldLabel htmlFor="admin-control-5">
                Parent Folder (Optional)
              </FieldLabel>
              <Select value={folderParentId} onValueChange={setFolderParentId}>
                <SelectTrigger
                  id="admin-control-5"
                  size="sm"
                  className={MODAL_SELECT_CLASS}
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem value="ROOT">Root folder</SelectItem>
                    {qbFolders.map((f) => (
                      <SelectItem key={f.id} value={f.id}>
                        {"— ".repeat(f.depth ?? 0)}
                        {f.name}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </Field>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Field className="sm:col-span-2">
                <FieldLabel htmlFor="f-name">Folder Name</FieldLabel>
                <Input
                  id="f-name"
                  value={folderName}
                  onChange={(e) => setFolderName(e.target.value)}
                  placeholder="e.g. AFMC Question Bank"
                  className={MODAL_INPUT_CLASS}
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="f-code">Short Code</FieldLabel>
                <Input
                  id="f-code"
                  value={folderShortCode}
                  onChange={(e) => setFolderShortCode(e.target.value)}
                  placeholder="AFMC"
                  className={MODAL_INPUT_CLASS}
                />
              </Field>
            </div>
            <Field>
              <FieldLabel htmlFor="f-sub">Subtitle</FieldLabel>
              <Input
                id="f-sub"
                value={folderSubtitle}
                onChange={(e) => setFolderSubtitle(e.target.value)}
                placeholder="Armed Forces Medical College past papers"
                className={MODAL_INPUT_CLASS}
              />
            </Field>
          </FieldGroup>
          <DialogFooter>
            <Button
              variant="outline"
              size="sm"
              className={MODAL_BTN_CLASS}
              onClick={() => setFolderDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button
              size="sm"
              className={MODAL_BTN_CLASS}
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
        <DialogContent className="flex max-h-11/12 flex-col overflow-hidden rounded-lg sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Create Reusable Practice Test Set</DialogTitle>
          </DialogHeader>
          <div className="min-h-0 flex-1 overflow-y-auto pr-1">
            <FieldGroup className="gap-3.5">
              <Field>
                <FieldLabel htmlFor="admin-control-6">Target Folder</FieldLabel>
                <Select value={paperFolderId} onValueChange={setPaperFolderId}>
                  <SelectTrigger
                    id="admin-control-6"
                    size="sm"
                    className={MODAL_SELECT_CLASS}
                  >
                    <SelectValue placeholder="Choose folder" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      {qbFolders.map((f) => (
                        <SelectItem key={f.id} value={f.id}>
                          {"— ".repeat(f.depth ?? 0)}
                          {f.name}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </Field>
              <Field>
                <FieldLabel htmlFor="p-title">Test Set Title</FieldLabel>
                <Input
                  id="p-title"
                  value={paperTitle}
                  onChange={(e) => setPaperTitle(e.target.value)}
                  placeholder="e.g. Dental 2025-26"
                  className={MODAL_INPUT_CLASS}
                />
              </Field>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <Field>
                  <FieldLabel htmlFor="p-unit">Unit</FieldLabel>
                  <Input
                    id="p-unit"
                    value={paperUnit}
                    onChange={(e) => setPaperUnit(e.target.value)}
                    className={MODAL_INPUT_CLASS}
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="p-year">Year</FieldLabel>
                  <Input
                    id="p-year"
                    value={paperYear}
                    onChange={(e) => setPaperYear(e.target.value)}
                    className={MODAL_INPUT_CLASS}
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="p-dur">Minutes</FieldLabel>
                  <Input
                    id="p-dur"
                    type="number"
                    value={paperDuration}
                    onChange={(e) => setPaperDuration(e.target.value)}
                    className={MODAL_INPUT_CLASS}
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="p-neg">Neg (Centi)</FieldLabel>
                  <Input
                    id="p-neg"
                    type="number"
                    value={paperNegCenti}
                    onChange={(e) => setPaperNegCenti(e.target.value)}
                    className={MODAL_INPUT_CLASS}
                  />
                </Field>
              </div>
              <QuestionPickerField
                label="Select Questions"
                questions={publishedQuestions}
                selectedIds={paperSelectedQIds}
                onChange={setPaperSelectedQIds}
              />
            </FieldGroup>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              size="sm"
              className={MODAL_BTN_CLASS}
              onClick={() => setPaperDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button
              size="sm"
              className={MODAL_BTN_CLASS}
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
        <DialogContent className="flex max-h-11/12 flex-col overflow-hidden rounded-lg sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Create Live or Scheduled Exam</DialogTitle>
            <DialogDescription>
              Leave Start Time empty to go live immediately, or pick a future
              time to publish under Upcoming Exams.
            </DialogDescription>
          </DialogHeader>
          <div className="min-h-0 flex-1 overflow-y-auto pr-1">
            <FieldGroup className="gap-3.5">
              <Field>
                <FieldLabel htmlFor="ex-title">Exam Title</FieldLabel>
                <Input
                  id="ex-title"
                  value={examTitle}
                  onChange={(e) => setExamTitle(e.target.value)}
                  placeholder="e.g. ৪৮তম বিসিএস গ্র্যান্ড লাইভ টেস্ট #০৩"
                  className={MODAL_INPUT_CLASS}
                />
              </Field>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field>
                  <FieldLabel htmlFor="admin-control-7">Category</FieldLabel>
                  <Select
                    value={examCategoryId}
                    onValueChange={setExamCategoryId}
                  >
                    <SelectTrigger
                      id="admin-control-7"
                      size="sm"
                      className={MODAL_SELECT_CLASS}
                    >
                      <SelectValue placeholder="Choose category" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        {categories.map((c) => (
                          <SelectItem key={c.id} value={c.id}>
                            {c.name}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </Field>
                <Field>
                  <FieldLabel htmlFor="admin-control-8">Exam Type</FieldLabel>
                  <Select
                    value={examType}
                    onValueChange={(v) =>
                      setExamType(v as "LIVE_MODEL_TEST" | "PRACTICE")
                    }
                  >
                    <SelectTrigger
                      id="admin-control-8"
                      size="sm"
                      className={MODAL_SELECT_CLASS}
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        <SelectItem value="LIVE_MODEL_TEST">
                          Live Model Test
                        </SelectItem>
                        <SelectItem value="PRACTICE">Practice Exam</SelectItem>
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </Field>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                <Field className="sm:col-span-3">
                  <FieldLabel htmlFor="ex-dur">Duration (min)</FieldLabel>
                  <Input
                    id="ex-dur"
                    type="number"
                    value={examDuration}
                    onChange={(e) => setExamDuration(e.target.value)}
                    className={MODAL_INPUT_CLASS}
                  />
                </Field>
                <Field className="sm:col-span-3">
                  <FieldLabel htmlFor="ex-neg">Neg (Centi)</FieldLabel>
                  <Input
                    id="ex-neg"
                    type="number"
                    value={examNegCenti}
                    onChange={(e) => setExamNegCenti(e.target.value)}
                    className={MODAL_INPUT_CLASS}
                  />
                </Field>
                <Field className="sm:col-span-6">
                  <FieldLabel htmlFor="ex-start">
                    Schedule Start (Optional)
                  </FieldLabel>
                  <Input
                    id="ex-start"
                    type="datetime-local"
                    value={examStartsAt}
                    onChange={(e) => setExamStartsAt(e.target.value)}
                    className={MODAL_INPUT_CLASS}
                  />
                </Field>
              </div>
              {/* Pre-Exam YouTube Video Lesson Gate (Optional) */}
              <div className="flex flex-col gap-3 rounded-md border border-border bg-muted/30 p-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <PlayCircle
                      className="size-4 text-accent-text"
                      aria-hidden="true"
                    />
                    <span className="text-sm font-extrabold text-foreground">
                      Pre-Exam YouTube Video Lesson (Optional)
                    </span>
                  </div>
                  {extractYouTubeVideoId(examYoutubeUrl) && (
                    <Badge
                      variant="success"
                      className="rounded-sm text-xs font-extrabold"
                    >
                      Valid YouTube ID
                    </Badge>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Field>
                    <FieldLabel htmlFor="ex-yt-url">
                      Paste YouTube URL or Video ID
                    </FieldLabel>
                    <Input
                      id="ex-yt-url"
                      value={examYoutubeUrl}
                      onChange={(e) => setExamYoutubeUrl(e.target.value)}
                      placeholder="https://www.youtube.com/watch?v=..."
                      className={MODAL_INPUT_CLASS}
                    />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="ex-yt-pick">
                      Or Pick Curriculum Lesson
                    </FieldLabel>
                    <Select
                      value={examVideoLessonId}
                      onValueChange={(v) => {
                        setExamVideoLessonId(v)
                        if (v !== "NONE") setExamYoutubeUrl("")
                      }}
                    >
                      <SelectTrigger
                        id="ex-yt-pick"
                        size="sm"
                        className={MODAL_SELECT_CLASS}
                      >
                        <SelectValue placeholder="None" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          <SelectItem value="NONE">No existing video</SelectItem>
                          {videos.map((v) => (
                            <SelectItem key={v.id} value={v.id}>
                              {v.title}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  </Field>
                </div>

                {(examYoutubeUrl.trim() || examVideoLessonId !== "NONE") && (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                    <Field className="sm:col-span-6">
                      <FieldLabel htmlFor="ex-yt-title">
                        Lesson Title (Optional)
                      </FieldLabel>
                      <Input
                        id="ex-yt-title"
                        value={examVideoTitle}
                        onChange={(e) => setExamVideoTitle(e.target.value)}
                        placeholder="Auto-fills from Exam Title if blank"
                        className={MODAL_INPUT_CLASS}
                      />
                    </Field>
                    <Field className="sm:col-span-3">
                      <FieldLabel htmlFor="ex-yt-pct">
                        Min Watch %
                      </FieldLabel>
                      <Select
                        value={examMinWatchPct}
                        onValueChange={setExamMinWatchPct}
                      >
                        <SelectTrigger
                          id="ex-yt-pct"
                          size="sm"
                          className={MODAL_SELECT_CLASS}
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectGroup>
                            <SelectItem value="50">50%</SelectItem>
                            <SelectItem value="70">70%</SelectItem>
                            <SelectItem value="80">80%</SelectItem>
                            <SelectItem value="90">90%</SelectItem>
                            <SelectItem value="100">100%</SelectItem>
                          </SelectGroup>
                        </SelectContent>
                      </Select>
                    </Field>
                    <div className="flex items-end sm:col-span-3">
                      <Label className="flex h-9 w-full cursor-pointer items-center gap-2 rounded-md border border-border bg-surface-elevated px-2.5 text-xs font-extrabold">
                        <Checkbox
                          checked={examRequireVideo}
                          onCheckedChange={(checked) =>
                            setExamRequireVideo(Boolean(checked))
                          }
                        />
                        <span>Required Gate</span>
                      </Label>
                    </div>
                  </div>
                )}
              </div>

              <QuestionPickerField
                label="Questions"
                questions={publishedQuestions}
                selectedIds={examSelectedQIds}
                onChange={setExamSelectedQIds}
              />
            </FieldGroup>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              size="sm"
              className={MODAL_BTN_CLASS}
              onClick={() => setExamDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button
              size="sm"
              className={MODAL_BTN_CLASS}
              disabled={busy || !examTitle.trim() || !examCategoryId}
              onClick={() => void createLiveExam()}
            >
              Publish Exam
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 8. Configure Pre-Exam YouTube Video Gate for an Existing Exam */}
      <Dialog
        open={videoGateExam !== null}
        onOpenChange={(open) => {
          if (!open) setVideoGateExam(null)
        }}
      >
        <DialogContent className="rounded-lg sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Pre-Exam YouTube Video Gate</DialogTitle>
            <DialogDescription>
              {videoGateExam?.title} — Students watch and listen to this YouTube
              class before taking the MCQ exam.
            </DialogDescription>
          </DialogHeader>
          <FieldGroup className="gap-3.5">
            <Field>
              <FieldLabel htmlFor="gate-yt-url">
                YouTube Video URL or ID
              </FieldLabel>
              <Input
                id="gate-yt-url"
                value={gateYoutubeUrl}
                onChange={(e) => setGateYoutubeUrl(e.target.value)}
                placeholder="https://www.youtube.com/watch?v=..."
                className={MODAL_INPUT_CLASS}
              />
            </Field>
            {extractYouTubeVideoId(gateYoutubeUrl) && (
              <div className="flex items-center gap-3 rounded-md border border-border bg-muted/35 p-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={getYouTubeThumbnailUrl(
                    extractYouTubeVideoId(gateYoutubeUrl)!,
                    "mqdefault"
                  )}
                  alt="YouTube lesson thumbnail preview"
                  className="h-14 w-24 shrink-0 rounded-sm border border-border object-cover"
                />
                <div className="min-w-0 flex-1">
                  <Badge
                    variant="success"
                    className="rounded-sm text-xs font-extrabold"
                  >
                    YouTube ID: {extractYouTubeVideoId(gateYoutubeUrl)}
                  </Badge>
                  <p className="mt-1 truncate text-xs font-bold text-muted-foreground">
                    Ready to embed in the Pre-Exam Classroom
                  </p>
                </div>
              </div>
            )}
            <Field>
              <FieldLabel htmlFor="gate-yt-pick">
                Or Pick Curriculum Video
              </FieldLabel>
              <Select
                value={gateVideoLessonId}
                onValueChange={(v) => {
                  setGateVideoLessonId(v)
                  const match = videos.find((item) => item.id === v)
                  if (match) {
                    setGateYoutubeUrl(getYouTubeWatchUrl(match.youtubeVideoId))
                    setGateVideoTitle(match.title)
                  }
                }}
              >
                <SelectTrigger
                  id="gate-yt-pick"
                  size="sm"
                  className={MODAL_SELECT_CLASS}
                >
                  <SelectValue placeholder="Choose existing lesson" />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem value="NONE">Custom YouTube URL</SelectItem>
                    {videos.map((v) => (
                      <SelectItem key={v.id} value={v.id}>
                        {v.title}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </Field>
            <Field>
              <FieldLabel htmlFor="gate-yt-title">Lesson Title</FieldLabel>
              <Input
                id="gate-yt-title"
                value={gateVideoTitle}
                onChange={(e) => setGateVideoTitle(e.target.value)}
                placeholder="e.g. অধ্যায় ১ — সম্পূর্ণ ব্যাখ্যা ও শর্টকাট"
                className={MODAL_INPUT_CLASS}
              />
            </Field>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field>
                <FieldLabel htmlFor="gate-yt-pct">
                  Minimum Watch Required
                </FieldLabel>
                <Select
                  value={gateMinWatchPct}
                  onValueChange={setGateMinWatchPct}
                >
                  <SelectTrigger
                    id="gate-yt-pct"
                    size="sm"
                    className={MODAL_SELECT_CLASS}
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem value="50">50% watched</SelectItem>
                      <SelectItem value="70">70% watched</SelectItem>
                      <SelectItem value="80">80% watched (Default)</SelectItem>
                      <SelectItem value="90">90% watched</SelectItem>
                      <SelectItem value="100">100% watched</SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </Field>
              <div className="flex items-end">
                <Label className="flex h-9 w-full cursor-pointer items-center gap-2 rounded-md border border-border bg-surface-elevated px-3 text-xs font-extrabold">
                  <Checkbox
                    checked={gateRequireVideo}
                    onCheckedChange={(checked) =>
                      setGateRequireVideo(Boolean(checked))
                    }
                  />
                  <Lock className="size-3.5 text-warning" aria-hidden="true" />
                  <span>Lock MCQ until watched</span>
                </Label>
              </div>
            </div>
          </FieldGroup>
          <DialogFooter className="gap-2 sm:justify-between">
            {videoGateExam?.videoLesson ? (
              <Button
                type="button"
                variant="destructive"
                size="sm"
                className={MODAL_BTN_CLASS}
                disabled={busy}
                onClick={() => void saveExamVideoGate(true)}
              >
                Remove Video
              </Button>
            ) : (
              <span />
            )}
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className={MODAL_BTN_CLASS}
                onClick={() => setVideoGateExam(null)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                className={MODAL_BTN_CLASS}
                disabled={busy}
                onClick={() => void saveExamVideoGate(false)}
              >
                Save Video Gate
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 9. Add YouTube Video Lesson to Curriculum */}
      <Dialog open={videoDialogOpen} onOpenChange={setVideoDialogOpen}>
        <DialogContent className="rounded-lg sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Add YouTube Video Lesson</DialogTitle>
            <DialogDescription>
              Link a YouTube class to a curriculum chapter so students can watch
              it in Study Materials or before an MCQ exam.
            </DialogDescription>
          </DialogHeader>
          <FieldGroup className="gap-3.5">
            <Field>
              <FieldLabel htmlFor="vid-yt-url">
                YouTube URL or Video ID
              </FieldLabel>
              <Input
                id="vid-yt-url"
                value={videoYoutubeUrl}
                onChange={(e) => setVideoYoutubeUrl(e.target.value)}
                placeholder="https://www.youtube.com/watch?v=..."
                className={MODAL_INPUT_CLASS}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="vid-title">Video Lesson Title</FieldLabel>
              <Input
                id="vid-title"
                value={videoTitle}
                onChange={(e) => setVideoTitle(e.target.value)}
                placeholder="e.g. বাংলাদেশের সংবিধান — পূর্ণাঙ্গ মাস্টারক্লাস"
                className={MODAL_INPUT_CLASS}
              />
            </Field>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field>
                <FieldLabel htmlFor="vid-topic">Chapter / Topic</FieldLabel>
                <Select value={videoTopicId} onValueChange={setVideoTopicId}>
                  <SelectTrigger
                    id="vid-topic"
                    size="sm"
                    className={MODAL_SELECT_CLASS}
                  >
                    <SelectValue placeholder="Optional topic" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem value="NONE">General (No topic)</SelectItem>
                      {topics.map((t) => (
                        <SelectItem key={t.id} value={t.id}>
                          {t.name}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </Field>
              <Field>
                <FieldLabel htmlFor="vid-dur">Duration (Minutes)</FieldLabel>
                <Input
                  id="vid-dur"
                  type="number"
                  min={1}
                  value={videoDurationMin}
                  onChange={(e) => setVideoDurationMin(e.target.value)}
                  className={MODAL_INPUT_CLASS}
                />
              </Field>
            </div>
          </FieldGroup>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className={MODAL_BTN_CLASS}
              onClick={() => setVideoDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              className={MODAL_BTN_CLASS}
              disabled={busy || !videoYoutubeUrl.trim() || !videoTitle.trim()}
              onClick={() => void createCurriculumVideo()}
            >
              Save Video Lesson
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
