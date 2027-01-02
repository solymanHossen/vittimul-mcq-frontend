"use client"

import { CARD_SURFACE_CLASS } from "@/components/ui/card-styles"
import { PageHeader } from "@/components/ui/page-header"
import { Progress } from "@/components/ui/progress"
import { StatCard } from "@/components/ui/stat-card"
import { useCallback, useEffect, useMemo, useState } from "react"
import { Controller, useWatch } from "react-hook-form"
import {
  keepPreviousData,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query"
import { cn, getInitials } from "@/lib/utils"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import api, { ApiError } from "@/lib/api"
import { isAdminRole } from "@/auth.config"
import { queryKeys } from "@/lib/query-client"
import { useDebouncedValue } from "@/hooks/use-debounced-value"
import { useResettablePage } from "@/hooks/use-resettable-page"
import { useZodForm } from "@/hooks/use-zod-form"
import {
  adminCategoryFormSchema,
  adminCurriculumVideoFormSchema,
  adminExamFormSchema,
  adminFolderFormSchema,
  adminPaperFormSchema,
  adminQuestionFormSchema,
  adminSubjectFormSchema,
  adminTopicFormSchema,
  adminVideoGateFormSchema,
  type AdminCategoryFormValues,
  type AdminCurriculumVideoFormValues,
  type AdminExamFormValues,
  type AdminFolderFormValues,
  type AdminPaperFormValues,
  type AdminQuestionFormValues,
  type AdminSubjectFormValues,
  type AdminTopicFormValues,
  type AdminVideoGateFormValues,
} from "@/lib/validators/forms"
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
import { isLiveExamResultSealed } from "@/lib/live-exam-policy"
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
import { DateTimePicker } from "@/components/ui/date-picker"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Textarea } from "@/components/ui/textarea"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { EmptyState } from "@/components/ui/empty-state"
import { Switch } from "@/components/ui/switch"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  FilterChipsRow,
  FilterField,
  FilterPopover,
  FilterSearchInput,
  FilterSegmentGroup,
  FilterToolbar,
  type ActiveFilterChip,
} from "@/components/ui/filter-toolbar"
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
  CornerDownRight,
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
  "h-10 rounded-xl border-border bg-surface-elevated px-3.5 text-sm font-medium"
const MODAL_SELECT_CLASS =
  "h-10 w-full rounded-xl border-border bg-surface-elevated px-3.5 text-sm font-medium"
const MODAL_TEXTAREA_CLASS =
  "rounded-xl border-border bg-surface-elevated px-3.5 py-2.5 text-sm font-medium"
const MODAL_BTN_CLASS = "h-9 rounded-[10px] px-3.5 text-sm font-bold"
const SOFT_OUTLINE_BTN_CLASS =
  "border-border/70 bg-muted/70 text-foreground hover:border-border hover:bg-muted"
const AVATAR_TONES = [
  "bg-accent text-accent-text",
  "bg-success-subtle text-success",
  "bg-warning-subtle text-warning",
  "bg-destructive-subtle text-destructive-text",
] as const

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
    <Field className="gap-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <FieldLabel className="text-sm font-extrabold">{label}</FieldLabel>
        <div className="flex items-center gap-2">
          <Badge variant="secondary" className="tabular-nums">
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
              className="h-auto p-0 text-sm font-extrabold text-muted-foreground hover:text-foreground"
            >
              Clear
            </Button>
          )}
        </div>
      </div>

      <FilterSearchInput
        value={query}
        onChange={setQuery}
        placeholder="Search published questions..."
        ariaLabel="Search published questions"
      />

      <ScrollArea className="h-48 rounded-2xl border border-border bg-muted/30 p-2.5">
        <div className="flex flex-col gap-1.5 pr-2">
          {filtered.length === 0 ? (
            <p className="py-6 text-center text-sm font-bold text-muted-foreground">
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
                    "flex cursor-pointer items-start gap-2.5 rounded-xl border px-3 py-2.5 text-sm leading-snug font-semibold transition-[background-color,border-color] duration-150 ease-out",
                    checked
                      ? "border-primary/40 bg-accent/55 text-foreground"
                      : "border-transparent hover:border-border hover:bg-surface-elevated"
                  )}
                >
                  <Checkbox
                    id={checkboxId}
                    checked={checked}
                    onCheckedChange={() => toggleId(q.id)}
                    className="mt-1 shrink-0"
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
  currentUserRole,
}: {
  initialTab?: string
  pageMode?: boolean
  currentUserId?: string
  currentUserRole?: string
}) {
  const canAccessAdminOnly = !currentUserRole || isAdminRole(currentUserRole)
  const visibleStudioSections = useMemo(
    () =>
      canAccessAdminOnly
        ? STUDIO_SECTIONS
        : STUDIO_SECTIONS.filter(
            (s) =>
              s.value !== "USERS" && s.value !== "BILLING" && s.value !== "AUDIT"
          ),
    [canAccessAdminOnly]
  )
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
  const [auditSearch, setAuditSearch] = useState("")
  const [questionSearch, setQuestionSearch] = useState("")
  const [questionStatusFilter, setQuestionStatusFilter] =
    useState<string>("ALL")
  const [questionDifficultyFilter, setQuestionDifficultyFilter] =
    useState<string>("ALL")
  const [questionTopicFilter, setQuestionTopicFilter] = useState<string>("ALL")
  const [questionPopoverOpen, setQuestionPopoverOpen] = useState(false)
  const [categorySearch, setCategorySearch] = useState("")
  const [categoryStatusFilter, setCategoryStatusFilter] =
    useState<string>("ALL")
  const [topicSearch, setTopicSearch] = useState("")
  const [qbSearch, setQbSearch] = useState("")
  const [qbCategoryFilter, setQbCategoryFilter] = useState<string>("ALL")
  const [qbPopoverOpen, setQbPopoverOpen] = useState(false)
  const [userSearch, setUserSearch] = useState("")
  const debouncedUserSearch = useDebouncedValue(userSearch.trim(), 300)
  const [userPage, setUserPage] = useResettablePage(debouncedUserSearch)
  const [userRoleFilter, setUserRoleFilter] = useState("ALL")
  const [userStatusFilter, setUserStatusFilter] = useState("ALL")
  const [userPopoverOpen, setUserPopoverOpen] = useState(false)
  const [reportStatusFilter, setReportStatusFilter] = useState("ALL")
  const [reportSearch, setReportSearch] = useState("")
  const [examSearch, setExamSearch] = useState("")
  const [examStatusFilter, setExamStatusFilter] = useState("ALL")
  const [examCategoryFilter, setExamCategoryFilter] = useState("ALL")
  const [examVideoFilter, setExamVideoFilter] = useState("ALL")
  const [examPopoverOpen, setExamPopoverOpen] = useState(false)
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

  // Dialog open states & React Hook Form controllers
  const [catDialogOpen, setCatDialogOpen] = useState(false)
  const [editingCat, setEditingCat] = useState<ExamCategory | null>(null)
  const categoryForm = useZodForm<AdminCategoryFormValues>(
    adminCategoryFormSchema,
    {
      defaultValues: {
        name: "",
        code: "",
        brandColor: DEFAULT_BRAND_COLOR,
        brandIcon: DEFAULT_BRAND_ICON,
        description: "",
        order: "1",
      },
    }
  )
  const watchedCatName = useWatch({
    control: categoryForm.control,
    name: "name",
  })
  const watchedCatBrandColor = useWatch({
    control: categoryForm.control,
    name: "brandColor",
  })
  const watchedCatBrandIcon = useWatch({
    control: categoryForm.control,
    name: "brandIcon",
  })

  const [subjectDialogOpen, setSubjectDialogOpen] = useState(false)
  const subjectForm = useZodForm<AdminSubjectFormValues>(
    adminSubjectFormSchema,
    { defaultValues: { name: "" } }
  )

  const [topicDialogOpen, setTopicDialogOpen] = useState(false)
  const topicForm = useZodForm<AdminTopicFormValues>(adminTopicFormSchema, {
    defaultValues: { subjectId: "", name: "", description: "" },
  })

  const [questionDialogOpen, setQuestionDialogOpen] = useState(false)
  const questionForm = useZodForm<AdminQuestionFormValues>(
    adminQuestionFormSchema,
    {
      defaultValues: {
        topicId: "",
        statement: "",
        explanation: "",
        difficulty: "2",
        sources: "",
        optA: "",
        optB: "",
        optC: "",
        optD: "",
        correctOption: "A",
        publishImmediately: true,
      },
    }
  )

  const [folderDialogOpen, setFolderDialogOpen] = useState(false)
  const folderForm = useZodForm<AdminFolderFormValues>(adminFolderFormSchema, {
    defaultValues: {
      categoryId: "",
      parentId: "ROOT",
      name: "",
      shortCode: "",
      subtitle: "",
    },
  })

  const [paperDialogOpen, setPaperDialogOpen] = useState(false)
  const paperForm = useZodForm<AdminPaperFormValues>(adminPaperFormSchema, {
    defaultValues: {
      folderId: "",
      title: "",
      subtitle: "",
      unitCode: "Set 1",
      year: "2025-26",
      durationMin: "60",
      negativeMarkCenti: "25",
      questionIds: [],
    },
  })

  const [examDialogOpen, setExamDialogOpen] = useState(false)
  const examForm = useZodForm<AdminExamFormValues>(adminExamFormSchema, {
    defaultValues: {
      title: "",
      type: "LIVE_MODEL_TEST",
      categoryId: "",
      subjectId: "NONE",
      durationMin: "30",
      negativeMarkCenti: "25",
      startsAt: "",
      endsAt: "",
      questionIds: [],
      youtubeUrl: "",
      videoLessonId: "NONE",
      videoTitle: "",
      requireVideoBeforeExam: true,
      minVideoWatchPercent: "80",
    },
  })
  const watchedExamYoutubeUrl = useWatch({
    control: examForm.control,
    name: "youtubeUrl",
  })
  const watchedExamVideoLessonId = useWatch({
    control: examForm.control,
    name: "videoLessonId",
  })

  // Configure Study Material & YouTube Video for an existing exam
  const [videoGateExam, setVideoGateExam] = useState<AdminExamRow | null>(null)
  const videoGateForm = useZodForm<AdminVideoGateFormValues>(
    adminVideoGateFormSchema,
    {
      defaultValues: {
        subjectId: "NONE",
        youtubeUrl: "",
        videoLessonId: "NONE",
        videoTitle: "",
        requireVideoBeforeExam: true,
        minVideoWatchPercent: "80",
      },
    }
  )
  const watchedGateYoutubeUrl = useWatch({
    control: videoGateForm.control,
    name: "youtubeUrl",
  })

  // Add YouTube Video Lesson under Curriculum
  const [videoDialogOpen, setVideoDialogOpen] = useState(false)
  const videoForm = useZodForm<AdminCurriculumVideoFormValues>(
    adminCurriculumVideoFormSchema,
    {
      defaultValues: {
        youtubeUrl: "",
        title: "",
        topicId: "NONE",
        durationMin: "10",
      },
    }
  )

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
      canAccessAdminOnly &&
      (scope === "ALL" || scope === "OVERVIEW" || scope === "AUDIT")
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
    const needUsers =
      canAccessAdminOnly && (scope === "ALL" || scope === "OVERVIEW")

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
  }, [activeTab, pageMode, canAccessAdminOnly])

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

  function parseNonNegativeInt(raw: string, fallback: number): number {
  const trimmed = raw.trim()
  if (trimmed === "") return fallback
  const n = Number(trimmed)
  return Number.isFinite(n) && n >= 0 ? Math.trunc(n) : fallback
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
    const nextPreset =
      BRAND_COLOR_PRESETS[categories.length % BRAND_COLOR_PRESETS.length]
    const nextIcon =
      CATEGORY_ICON_OPTIONS[categories.length % CATEGORY_ICON_OPTIONS.length]
    categoryForm.reset({
      name: "",
      code: "",
      brandColor: nextPreset?.hex ?? DEFAULT_BRAND_COLOR,
      brandIcon: nextIcon?.key ?? DEFAULT_BRAND_ICON,
      description: "",
      order: String(categories.length + 1),
    })
    setCatDialogOpen(true)
  }

  const openEditCategory = (cat: ExamCategory) => {
    setEditingCat(cat)
    categoryForm.reset({
      name: cat.name,
      code: cat.code,
      brandColor: normalizeHexColor(cat.brandColor, DEFAULT_BRAND_COLOR),
      brandIcon: normalizeBrandIcon(cat.brandIcon),
      description: cat.description,
      order: String(cat.order),
    })
    setCatDialogOpen(true)
  }

  const openSubjectDialog = () => {
    subjectForm.reset({ name: "" })
    setSubjectDialogOpen(true)
  }

  const openTopicDialog = () => {
    topicForm.reset({
      subjectId: subjects[0]?.id ?? "",
      name: "",
      description: "",
    })
    setTopicDialogOpen(true)
  }

  const openQuestionDialog = () => {
    questionForm.reset({
      topicId: topics[0]?.id ?? "",
      statement: "",
      explanation: "",
      difficulty: "2",
      sources: "",
      optA: "",
      optB: "",
      optC: "",
      optD: "",
      correctOption: "A",
      publishImmediately: true,
    })
    setQuestionDialogOpen(true)
  }

  const openFolderDialog = () => {
    folderForm.reset({
      categoryId: categories[0]?.id ?? "",
      parentId: "ROOT",
      name: "",
      shortCode: "",
      subtitle: "",
    })
    setFolderDialogOpen(true)
  }

  const openPaperDialog = () => {
    paperForm.reset({
      folderId: qbFolders[0]?.id ?? "",
      title: "",
      subtitle: "",
      unitCode: "Set 1",
      year: "2025-26",
      durationMin: "60",
      negativeMarkCenti: "25",
      questionIds: [],
    })
    setPaperDialogOpen(true)
  }

  const openExamDialog = () => {
    examForm.reset({
      title: "",
      type: "LIVE_MODEL_TEST",
      categoryId: categories[0]?.id ?? "",
      subjectId: "NONE",
      durationMin: "30",
      negativeMarkCenti: "25",
      startsAt: "",
      endsAt: "",
      questionIds: [],
      youtubeUrl: "",
      videoLessonId: "NONE",
      videoTitle: "",
      requireVideoBeforeExam: true,
      minVideoWatchPercent: "80",
    })
    setExamDialogOpen(true)
  }

  const openVideoDialog = () => {
    videoForm.reset({
      youtubeUrl: "",
      title: "",
      topicId: "NONE",
      durationMin: "10",
    })
    setVideoDialogOpen(true)
  }

  const saveCategory = async (values: AdminCategoryFormValues) => {
    const safeColor = normalizeHexColor(values.brandColor, DEFAULT_BRAND_COLOR)
    const safeIcon = normalizeBrandIcon(values.brandIcon)
    await runAction(
      async () => {
        if (editingCat) {
          await api.patch(`/admin/categories/${editingCat.id}`, {
            name: values.name.trim(),
            code: values.code.trim() || undefined,
            brandColor: safeColor,
            brandIcon: safeIcon,
            description: values.description.trim(),
            order: parseNonNegativeInt(values.order, 0),
          })
        } else {
          await api.post("/admin/categories", {
            name: values.name.trim(),
            code: values.code.trim() || undefined,
            brandColor: safeColor,
            brandIcon: safeIcon,
            description: values.description.trim(),
            order: parseNonNegativeInt(values.order, categories.length + 1),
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
  const createSubject = async (values: AdminSubjectFormValues) => {
    await runAction(async () => {
      await api.post("/admin/curriculum", {
        entity: "SUBJECT",
        name: values.name.trim(),
      })
      subjectForm.reset({ name: "" })
      setSubjectDialogOpen(false)
    }, "Subject created.")
  }

  const createTopic = async (values: AdminTopicFormValues) => {
    await runAction(async () => {
      await api.post("/admin/curriculum", {
        entity: "TOPIC",
        subjectId: values.subjectId,
        name: values.name.trim(),
        description: values.description.trim(),
      })
      topicForm.reset({
        subjectId: values.subjectId,
        name: "",
        description: "",
      })
      setTopicDialogOpen(false)
    }, "Topic / chapter created.")
  }

  /* ---- Handlers: Questions ---- */
  const createQuestion = async (values: AdminQuestionFormValues) => {
    const opts: Array<{
      optionKey: OptionKey
      label: string
      isCorrect: boolean
    }> = [
      {
        optionKey: "A",
        label: values.optA.trim(),
        isCorrect: values.correctOption === "A",
      },
      {
        optionKey: "B",
        label: values.optB.trim(),
        isCorrect: values.correctOption === "B",
      },
      {
        optionKey: "C",
        label: values.optC.trim(),
        isCorrect: values.correctOption === "C",
      },
      {
        optionKey: "D",
        label: values.optD.trim(),
        isCorrect: values.correctOption === "D",
      },
    ]
    await runAction(
      async () => {
        await api.post("/admin/questions", {
          topicId: values.topicId,
          statement: values.statement.trim(),
          explanation: values.explanation.trim() || "Verified explanation.",
          difficulty: Number(values.difficulty) || 2,
          examSourceNames: values.sources
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
          options: opts,
          publishImmediately: values.publishImmediately,
        })
        questionForm.reset({
          topicId: values.topicId,
          statement: "",
          explanation: "",
          difficulty: "2",
          sources: "",
          optA: "",
          optB: "",
          optC: "",
          optD: "",
          correctOption: "A",
          publishImmediately: true,
        })
        setQuestionDialogOpen(false)
      },
      values.publishImmediately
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
  const createQbFolder = async (values: AdminFolderFormValues) => {
    await runAction(async () => {
      await api.post("/admin/question-bank", {
        entity: "FOLDER",
        name: values.name.trim(),
        shortCode: values.shortCode.trim(),
        subtitle: values.subtitle.trim() || `${values.name.trim()} archive`,
        categoryId: values.categoryId,
        parentId: values.parentId === "ROOT" ? null : values.parentId,
      })
      folderForm.reset({
        categoryId: values.categoryId,
        parentId: "ROOT",
        name: "",
        shortCode: "",
        subtitle: "",
      })
      setFolderDialogOpen(false)
    }, "Question bank folder created.")
  }

  const createQbPaper = async (values: AdminPaperFormValues) => {
    await runAction(async () => {
      await api.post("/admin/question-bank", {
        entity: "PAPER",
        folderId: values.folderId,
        title: values.title.trim(),
        subtitle: values.subtitle.trim(),
        unitCode: values.unitCode.trim() || "Set",
        year: values.year.trim() || "2025",
        durationMin: Number(values.durationMin) || 60,
        negativeMarkCenti: parseNonNegativeInt(values.negativeMarkCenti, 25),
        questionIds: values.questionIds,
      })
      paperForm.reset({
        folderId: values.folderId,
        title: "",
        subtitle: "",
        unitCode: "Set 1",
        year: "2025-26",
        durationMin: "60",
        negativeMarkCenti: "25",
        questionIds: [],
      })
      setPaperDialogOpen(false)
    }, "Reusable test set created and linked to a canonical exam.")
  }

  /* ---- Handlers: Live Exams & YouTube Video Lessons ---- */
  const createLiveExam = async (values: AdminExamFormValues) => {
    const trimmedUrl = values.youtubeUrl.trim()
    await runAction(async () => {
      await api.post("/admin/exams", {
        title: values.title.trim(),
        type: values.type,
        categoryId: values.categoryId,
        subjectId: values.subjectId !== "NONE" ? values.subjectId : null,
        durationMin: Number(values.durationMin) || 30,
        marksPerCorrectCenti: 100,
        negativeMarkCenti: parseNonNegativeInt(values.negativeMarkCenti, 25),
        startsAtIso: values.startsAt
          ? new Date(values.startsAt).toISOString()
          : null,
        endsAtIso: values.endsAt ? new Date(values.endsAt).toISOString() : null,
        questionIds: values.questionIds,
        ...(trimmedUrl
          ? {
              youtubeUrl: trimmedUrl,
              videoTitle: values.videoTitle.trim() || undefined,
              requireVideoBeforeExam: values.requireVideoBeforeExam,
              minVideoWatchPercent: parseNonNegativeInt(
                values.minVideoWatchPercent,
                80
              ),
            }
          : values.videoLessonId !== "NONE"
            ? {
                videoLessonId: values.videoLessonId,
                requireVideoBeforeExam: values.requireVideoBeforeExam,
                minVideoWatchPercent: parseNonNegativeInt(
                  values.minVideoWatchPercent,
                  80
                ),
              }
            : {}),
      })
      setExamDialogOpen(false)
    }, "Exam created and published.")
  }

  const openVideoGateDialog = (exam: AdminExamRow) => {
    setVideoGateExam(exam)
    videoGateForm.reset({
      subjectId: exam.subjectId ?? "NONE",
      youtubeUrl: exam.videoLesson
        ? getYouTubeWatchUrl(exam.videoLesson.youtubeVideoId)
        : "",
      videoLessonId: exam.videoLessonId ?? "NONE",
      videoTitle: exam.videoLesson?.title ?? "",
      requireVideoBeforeExam: exam.videoLesson
        ? Boolean(exam.requireVideoBeforeExam)
        : true,
      minVideoWatchPercent: String(exam.minVideoWatchPercent ?? 80),
    })
  }

  const saveExamVideoGate = async (values: AdminVideoGateFormValues) => {
    if (!videoGateExam) return
    const trimmedUrl = values.youtubeUrl.trim()
    const nextSubjectId = values.subjectId !== "NONE" ? values.subjectId : null
    const hasVideoSelection = Boolean(
      trimmedUrl || values.videoLessonId !== "NONE"
    )
    await runAction(async () => {
      await api.patch("/admin/exams", {
        id: videoGateExam.id,
        subjectId: nextSubjectId,
        ...(hasVideoSelection
          ? {
              youtubeUrl: trimmedUrl || undefined,
              videoLessonId:
                !trimmedUrl && values.videoLessonId !== "NONE"
                  ? values.videoLessonId
                  : undefined,
              videoTitle: values.videoTitle.trim() || undefined,
              requireVideoBeforeExam: values.requireVideoBeforeExam,
              minVideoWatchPercent: parseNonNegativeInt(
                values.minVideoWatchPercent,
                80
              ),
            }
          : {}),
      })
      setVideoGateExam(null)
    }, "Exam study material & video settings saved.")
  }

  const removeExamVideoGate = async () => {
    if (!videoGateExam) return
    const currentSubjectId = videoGateForm.getValues("subjectId")
    await runAction(async () => {
      await api.patch("/admin/exams", {
        id: videoGateExam.id,
        subjectId: currentSubjectId !== "NONE" ? currentSubjectId : null,
        removeVideo: true,
      })
      setVideoGateExam(null)
    }, "YouTube lesson removed from exam.")
  }

  const createCurriculumVideo = async (
    values: AdminCurriculumVideoFormValues
  ) => {
    const trimmedUrl = values.youtubeUrl.trim()
    await runAction(async () => {
      await api.post("/admin/curriculum", {
        entity: "VIDEO",
        youtubeUrl: trimmedUrl,
        title: values.title.trim(),
        topicId: values.topicId !== "NONE" ? values.topicId : null,
        durationSec: Math.max(
          0,
          Math.round((Number(values.durationMin) || 0) * 60)
        ),
      })
      videoForm.reset({
        youtubeUrl: "",
        title: "",
        topicId: "NONE",
        durationMin: "10",
      })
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
      if (
        questionDifficultyFilter !== "ALL" &&
        String(item.difficulty) !== questionDifficultyFilter
      ) {
        return false
      }
      if (
        questionTopicFilter !== "ALL" &&
        item.topicId !== questionTopicFilter
      ) {
        return false
      }
      if (!q) return true
      return (
        item.statement.toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q)
      )
    })
  }, [
    questions,
    questionSearch,
    questionStatusFilter,
    questionDifficultyFilter,
    questionTopicFilter,
  ])

  const filteredCategories = useMemo(() => {
    const q = categorySearch.trim().toLowerCase()
    return categories.filter((cat) => {
      if (categoryStatusFilter === "ACTIVE" && !cat.isActive) return false
      if (categoryStatusFilter === "PAUSED" && cat.isActive) return false
      if (!q) return true
      return (
        cat.name.toLowerCase().includes(q) ||
        cat.code.toLowerCase().includes(q) ||
        (cat.description ?? "").toLowerCase().includes(q)
      )
    })
  }, [categories, categorySearch, categoryStatusFilter])

  const filteredTopics = useMemo(() => {
    const q = topicSearch.trim().toLowerCase()
    if (!q) return topics
    return topics.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        (t.subjectName ?? "").toLowerCase().includes(q) ||
        (t.description ?? "").toLowerCase().includes(q)
    )
  }, [topics, topicSearch])

  const filteredQbFolders = useMemo(() => {
    const q = qbSearch.trim().toLowerCase()
    return qbFolders.filter((folder) => {
      if (
        qbCategoryFilter !== "ALL" &&
        folder.categoryId !== qbCategoryFilter &&
        folder.category !== qbCategoryFilter
      ) {
        return false
      }
      if (!q) return true
      return (
        folder.name.toLowerCase().includes(q) ||
        folder.shortCode.toLowerCase().includes(q) ||
        (folder.path ?? "").toLowerCase().includes(q)
      )
    })
  }, [qbFolders, qbSearch, qbCategoryFilter])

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
    return exams.filter((exam) => {
      if (!showArchiveExams && exam.isArchivePaper) return false
      if (examStatusFilter !== "ALL" && exam.status !== examStatusFilter) {
        return false
      }
      if (
        examCategoryFilter !== "ALL" &&
        exam.categoryId !== examCategoryFilter &&
        exam.targetTrack !== examCategoryFilter
      ) {
        return false
      }
      if (examVideoFilter === "WITH_VIDEO" && !exam.videoLesson) return false
      if (examVideoFilter === "NO_VIDEO" && Boolean(exam.videoLesson)) {
        return false
      }
      if (!q) return true
      return `${exam.title} ${exam.categoryName ?? exam.targetTrack}`
        .toLowerCase()
        .includes(q)
    })
  }, [
    exams,
    showArchiveExams,
    examStatusFilter,
    examCategoryFilter,
    examVideoFilter,
    examSearch,
  ])

  const filteredReports = useMemo(() => {
    const q = reportSearch.trim().toLowerCase()
    return reports.filter((report) => {
      if (reportStatusFilter !== "ALL" && report.status !== reportStatusFilter) {
        return false
      }
      if (!q) return true
      return (
        report.reason.toLowerCase().includes(q) ||
        report.details.toLowerCase().includes(q) ||
        report.questionId.toLowerCase().includes(q) ||
        report.reportedByName.toLowerCase().includes(q)
      )
    })
  }, [reports, reportStatusFilter, reportSearch])

  const filteredAuditLogs = useMemo(() => {
    const q = auditSearch.trim().toLowerCase()
    return auditLogs.filter((l) => {
      if (severityFilter !== "ALL" && l.severity !== severityFilter) {
        return false
      }
      if (!q) return true
      return (
        l.action.toLowerCase().includes(q) ||
        (l.actorEmail ?? "").toLowerCase().includes(q) ||
        l.ip.toLowerCase().includes(q)
      )
    })
  }, [auditLogs, severityFilter, auditSearch])

  const topicSubjectMap = useMemo(
    () => new Map(topics.map((t) => [t.id, t.subjectName || t.name])),
    [topics]
  )
  const activeLiveExamsCount = useMemo(
    () =>
      exams.filter((e) => !e.isArchivePaper && e.status === "PUBLISHED").length,
    [exams]
  )
  const archivedExamsCount = useMemo(
    () => exams.filter((e) => e.status === "ARCHIVED").length,
    [exams]
  )
  const totalExamAttempts = useMemo(
    () => exams.reduce((sum, e) => sum + e.attemptCount, 0),
    [exams]
  )

  if (loading) {
    return (
      <div
        className="flex w-full min-w-0 flex-col gap-5"
        role="status"
        aria-label="Loading Admin"
        aria-busy="true"
      >
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Skeleton className="h-10 w-28 rounded-md" />
          <Skeleton className="h-10 w-32 rounded-md" />
        </div>
        <div className="grid grid-cols-2 gap-3.5 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton
              key={i}
              className="h-28 rounded-lg bg-surface-elevated shadow-2xs"
            />
          ))}
        </div>
        <Skeleton className="h-80 w-full rounded-lg bg-surface-elevated shadow-2xs" />
      </div>
    )
  }

  const activeSection =
    STUDIO_SECTIONS.find((section) => section.value === activeTab) ??
    STUDIO_SECTIONS[0]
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

  // Active Filter Chips & Reset helpers across all tabs
  const questionPopoverCount = [
    questionDifficultyFilter !== "ALL",
    questionTopicFilter !== "ALL",
  ].filter(Boolean).length

  const questionChips: ActiveFilterChip[] = []
  if (questionStatusFilter !== "ALL") {
    questionChips.push({
      key: "qStatus",
      label: `Status: ${questionStatusFilter.replaceAll("_", " ")}`,
      onClear: () => setQuestionStatusFilter("ALL"),
    })
  }
  if (questionDifficultyFilter !== "ALL") {
    questionChips.push({
      key: "qDiff",
      label: `Difficulty: Level ${questionDifficultyFilter}`,
      onClear: () => setQuestionDifficultyFilter("ALL"),
    })
  }
  if (questionTopicFilter !== "ALL") {
    const topicName =
      topics.find((t) => t.id === questionTopicFilter)?.name ?? "Topic"
    questionChips.push({
      key: "qTopic",
      label: `Topic: ${topicName}`,
      onClear: () => setQuestionTopicFilter("ALL"),
    })
  }
  if (questionSearch.trim()) {
    questionChips.push({
      key: "qSearch",
      label: `Search: "${questionSearch.trim()}"`,
      onClear: () => setQuestionSearch(""),
    })
  }
  const resetQuestionFilters = () => {
    setQuestionStatusFilter("ALL")
    setQuestionDifficultyFilter("ALL")
    setQuestionTopicFilter("ALL")
    setQuestionSearch("")
  }

  const categoryChips: ActiveFilterChip[] = []
  if (categoryStatusFilter !== "ALL") {
    categoryChips.push({
      key: "catStatus",
      label: `Status: ${categoryStatusFilter === "ACTIVE" ? "Active" : "Paused"}`,
      onClear: () => setCategoryStatusFilter("ALL"),
    })
  }
  if (categorySearch.trim()) {
    categoryChips.push({
      key: "catSearch",
      label: `Search: "${categorySearch.trim()}"`,
      onClear: () => setCategorySearch(""),
    })
  }
  const resetCategoryFilters = () => {
    setCategoryStatusFilter("ALL")
    setCategorySearch("")
  }

  const qbPopoverCount = qbCategoryFilter !== "ALL" ? 1 : 0
  const qbChips: ActiveFilterChip[] = []
  if (qbCategoryFilter !== "ALL") {
    const catName =
      categories.find((c) => c.id === qbCategoryFilter)?.name ??
      qbCategoryFilter
    qbChips.push({
      key: "qbCat",
      label: `Category: ${catName}`,
      onClear: () => setQbCategoryFilter("ALL"),
    })
  }
  if (qbSearch.trim()) {
    qbChips.push({
      key: "qbSearch",
      label: `Search: "${qbSearch.trim()}"`,
      onClear: () => setQbSearch(""),
    })
  }
  const resetQbFilters = () => {
    setQbCategoryFilter("ALL")
    setQbSearch("")
  }

  const examPopoverCount = [
    examCategoryFilter !== "ALL",
    examVideoFilter !== "ALL",
    showArchiveExams,
  ].filter(Boolean).length

  const examChips: ActiveFilterChip[] = []
  if (examStatusFilter !== "ALL") {
    examChips.push({
      key: "exStatus",
      label: `Status: ${examStatusFilter}`,
      onClear: () => setExamStatusFilter("ALL"),
    })
  }
  if (examCategoryFilter !== "ALL") {
    const catName =
      categories.find((c) => c.id === examCategoryFilter)?.name ??
      examCategoryFilter
    examChips.push({
      key: "exCat",
      label: `Category: ${catName}`,
      onClear: () => setExamCategoryFilter("ALL"),
    })
  }
  if (examVideoFilter !== "ALL") {
    examChips.push({
      key: "exVideo",
      label:
        examVideoFilter === "WITH_VIDEO"
          ? "Video Gate: Linked"
          : "Video Gate: None",
      onClear: () => setExamVideoFilter("ALL"),
    })
  }
  if (showArchiveExams) {
    examChips.push({
      key: "exArchive",
      label: "Archive papers included",
      onClear: () => setShowArchiveExams(false),
    })
  }
  if (examSearch.trim()) {
    examChips.push({
      key: "exSearch",
      label: `Search: "${examSearch.trim()}"`,
      onClear: () => setExamSearch(""),
    })
  }
  const resetExamFilters = () => {
    setExamStatusFilter("ALL")
    setExamCategoryFilter("ALL")
    setExamVideoFilter("ALL")
    setShowArchiveExams(false)
    setExamSearch("")
  }

  const userPopoverCount = [
    userRoleFilter !== "ALL",
    userStatusFilter !== "ALL",
  ].filter(Boolean).length

  const userChips: ActiveFilterChip[] = []
  if (userRoleFilter !== "ALL") {
    userChips.push({
      key: "uRole",
      label: `Role: ${userRoleFilter.toLowerCase().replaceAll("_", " ")}`,
      onClear: () => setUserRoleFilter("ALL"),
    })
  }
  if (userStatusFilter !== "ALL") {
    userChips.push({
      key: "uStatus",
      label: `Status: ${userStatusFilter === "ACTIVE" ? "Active" : "Suspended"}`,
      onClear: () => setUserStatusFilter("ALL"),
    })
  }
  if (userSearch.trim()) {
    userChips.push({
      key: "uSearch",
      label: `Search: "${userSearch.trim()}"`,
      onClear: () => setUserSearch(""),
    })
  }
  const resetUserFilters = () => {
    setUserRoleFilter("ALL")
    setUserStatusFilter("ALL")
    setUserSearch("")
  }

  const reportChips: ActiveFilterChip[] = []
  if (reportStatusFilter !== "ALL") {
    reportChips.push({
      key: "rStatus",
      label: `Status: ${
        reportStatusFilter === "REJECTED"
          ? "Dismissed"
          : reportStatusFilter.toLowerCase()
      }`,
      onClear: () => setReportStatusFilter("ALL"),
    })
  }
  if (reportSearch.trim()) {
    reportChips.push({
      key: "rSearch",
      label: `Search: "${reportSearch.trim()}"`,
      onClear: () => setReportSearch(""),
    })
  }
  const resetReportFilters = () => {
    setReportStatusFilter("ALL")
    setReportSearch("")
  }

  const auditChips: ActiveFilterChip[] = []
  if (severityFilter !== "ALL") {
    auditChips.push({
      key: "aSev",
      label: `Severity: ${severityFilter}`,
      onClear: () => setSeverityFilter("ALL"),
    })
  }
  if (auditSearch.trim()) {
    auditChips.push({
      key: "aSearch",
      label: `Search: "${auditSearch.trim()}"`,
      onClear: () => setAuditSearch(""),
    })
  }
  const resetAuditFilters = () => {
    setSeverityFilter("ALL")
    setAuditSearch("")
  }

  const overviewKpiCards = overview
    ? [
        {
          label: "Learners",
          value: overview.totalUsers.toLocaleString(),
          hint: `${overview.activeCategories} active categories`,
          hintClassName: "[&>div>p:last-child]:text-accent-text",
          icon: Users,
          tone: "primary" as const,
        },
        {
          label: "Published Questions",
          value: overview.publishedQuestions.toLocaleString(),
          hint: `${overview.draftQuestions} drafts, ${overview.totalSubjects} subjects`,
          hintClassName: "[&>div>p:last-child]:text-success",
          icon: Layers,
          tone: "success" as const,
        },
        {
          label: "Practice Test Sets",
          value: overview.totalTestSets.toLocaleString(),
          hint: `${overview.totalFolders} folders`,
          hintClassName: "[&>div>p:last-child]:text-accent-text",
          icon: Database,
          tone: "primary" as const,
        },
        {
          label: "Active Exams",
          value: overview.liveExams.toLocaleString(),
          hint: `${overview.totalAttempts} attempts, ${overview.pendingReports} reports`,
          hintClassName:
            overview.pendingReports > 0
              ? "[&>div>p:last-child]:text-destructive-text"
              : "[&>div>p:last-child]:text-success",
          icon: Timer,
          tone:
            overview.pendingReports > 0
              ? ("destructive" as const)
              : ("success" as const),
        },
      ]
    : []

  const totalQuestionCount = questions.length
  const explainedQuestionsCount = questions.filter((q) =>
    Boolean(q.explanation?.trim())
  ).length
  const explainedPct =
    totalQuestionCount > 0
      ? Math.round((explainedQuestionsCount / totalQuestionCount) * 100)
      : 0
  const publishedQuestionPct =
    totalQuestionCount > 0
      ? Math.round((publishedQuestions.length / totalQuestionCount) * 100)
      : 0
  const activeCategoriesCount = categories.filter((c) => c.isActive).length
  const activeCategoryPct =
    categories.length > 0
      ? Math.round((activeCategoriesCount / categories.length) * 100)
      : 0
  const publishedExamsCount = exams.filter(
    (exam) => exam.status === "PUBLISHED"
  ).length
  const publishedExamPct =
    exams.length > 0 ? Math.round((publishedExamsCount / exams.length) * 100) : 0

  return (
    <div className="flex w-full min-w-0 flex-col gap-5">
      <PageHeader
        title={
          pageMode
            ? activeTab === "OVERVIEW"
              ? "Admin Overview"
              : activeSection.label
            : "Admin Studio"
        }
        subtitle={activeSection.subtitle}
        actions={
          <>
            {activeTab === "OVERVIEW" && (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  className="bg-surface-elevated hover:bg-muted/70"
                  onClick={openQuestionDialog}
                >
                  <Plus data-icon="inline-start" aria-hidden="true" />
                  Add Question
                </Button>
                <Button size="sm" onClick={openExamDialog}>
                  <Plus data-icon="inline-start" aria-hidden="true" />
                  Create Exam
                </Button>
              </>
            )}
            <Button
              variant="outline"
              size="sm"
              className={SOFT_OUTLINE_BTN_CLASS}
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
              className={SOFT_OUTLINE_BTN_CLASS}
            >
              <Link href="/dashboard">
                Student View
                <ExternalLink data-icon="inline-end" aria-hidden="true" />
              </Link>
            </Button>
          </>
        }
      />

      {loadWarning && (
        <Alert className="rounded-2xl border-warning/35 bg-warning-subtle/60">
          <AlertDescription className="text-sm font-semibold text-foreground">
            {loadWarning}
          </AlertDescription>
        </Alert>
      )}
      {error && (
        <Alert variant="destructive" role="alert" className="rounded-2xl">
          <AlertDescription className="text-sm font-semibold">
            {error}
          </AlertDescription>
        </Alert>
      )}
      {info && (
        <Alert
          role="status"
          className="rounded-2xl border-success/30 bg-success-subtle"
        >
          <AlertDescription className="text-sm font-semibold text-success">
            {info}
          </AlertDescription>
        </Alert>
      )}

      {/* Real-Time Overview KPI Strip */}
      {activeTab === "OVERVIEW" && overviewKpiCards.length > 0 && (
        <section
          aria-label="Platform metrics"
          className="grid grid-cols-2 gap-3.5 xl:grid-cols-4"
        >
          {overviewKpiCards.map((card) => {
            const Icon = card.icon
            return (
              <StatCard
                key={card.label}
                label={card.label}
                value={card.value}
                hint={card.hint}
                tone={card.tone}
                className={cn("h-full", card.hintClassName)}
                icon={<Icon strokeWidth={2} aria-hidden="true" />}
              />
            )
          })}
        </section>
      )}

      {/* Official shadcn Tabs Command Center (Mobile route nav in pageMode, full TabsList in embedded mode) */}
      <Tabs
        value={activeTab}
        onValueChange={(v) => selectTab(v as StudioTab)}
        className="flex min-w-0 flex-col gap-5"
      >
        <div
          className={cn(
            "max-w-full overflow-x-auto pb-0.5",
            pageMode && "lg:hidden"
          )}
        >
          {pageMode ? (
            <nav
              aria-label="Admin sections"
              className="flex min-w-max items-center justify-start gap-1 rounded-[14px] border border-border/70 bg-muted/75 p-1 sm:rounded-full"
            >
              {visibleStudioSections.map(({ value, href, label, icon: Icon }) => {
                const isCurrent = value === activeTab
                return (
                  <Link
                    key={value}
                    href={href}
                    aria-current={isCurrent ? "page" : undefined}
                    className={cn(
                      "inline-flex min-h-8 flex-none items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold whitespace-nowrap transition-[background-color,color] duration-150 ease-out sm:text-[13px]",
                      isCurrent
                        ? "bg-surface-elevated font-extrabold text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    <Icon className="size-4" aria-hidden="true" />
                    {label}
                  </Link>
                )
              })}
            </nav>
          ) : (
            <TabsList
              aria-label="Admin sections"
              className="h-auto min-w-max justify-start gap-1 p-1"
            >
              {visibleStudioSections.map(({ value, label, icon: Icon }) => (
                <TabsTrigger key={value} value={value} className="flex-none">
                  <Icon aria-hidden="true" />
                  {label}
                  {value === "QUESTIONS" && draftQuestions > 0 && (
                    <Badge
                      variant="warning"
                      className="px-1.5 py-0 tabular-nums"
                    >
                      {draftQuestions}
                    </Badge>
                  )}
                  {value === "REPORTS" && pendingReports > 0 && (
                    <Badge
                      variant="warning"
                      className="px-1.5 py-0 tabular-nums"
                    >
                      {pendingReports}
                    </Badge>
                  )}
                </TabsTrigger>
              ))}
            </TabsList>
          )}
        </div>

        <TabsContent value="OVERVIEW" className="flex flex-col gap-5">
          {/* Primary Bento: Content Health + Needs Attention */}
          <div className="grid items-stretch gap-5 xl:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
            <section
              className={cn(
                CARD_SURFACE_CLASS,
                "flex h-full flex-col gap-5 p-5 sm:p-6"
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-lg font-extrabold tracking-tight text-foreground sm:text-xl">
                  Content Health
                </h2>
                <span className="text-xs font-semibold text-muted-foreground tabular-nums">
                  {subjects.length} subjects, {topics.length} chapters
                </span>
              </div>
              <div className="flex flex-1 flex-col justify-between gap-4">
                {[
                  {
                    title: "Verified Explanations",
                    hint: `${explainedQuestionsCount} of ${totalQuestionCount} questions`,
                    pct: explainedPct,
                    valueClass: "text-success",
                    indicatorClass: "bg-success",
                    tab: "QUESTIONS" as const,
                  },
                  {
                    title: "Published Questions",
                    hint: `${publishedQuestions.length} of ${totalQuestionCount} questions`,
                    pct: publishedQuestionPct,
                    valueClass: "text-accent-text",
                    indicatorClass: "bg-primary",
                    tab: "QUESTIONS" as const,
                  },
                  {
                    title: "Active Categories",
                    hint: `${activeCategoriesCount} of ${categories.length} categories`,
                    pct: activeCategoryPct,
                    valueClass: "text-warning",
                    indicatorClass: "bg-chart-3",
                    tab: "CATEGORIES" as const,
                  },
                  {
                    title: "Published Exams",
                    hint: `${publishedExamsCount} of ${exams.length} exams`,
                    pct: publishedExamPct,
                    valueClass: "text-success",
                    indicatorClass: "bg-chart-2",
                    tab: "EXAMS" as const,
                  },
                ].map((item) => (
                  <button
                    key={item.title}
                    type="button"
                    onClick={() => selectTab(item.tab)}
                    className="group -mx-2 flex flex-col gap-2 rounded-xl px-2 py-1.5 text-left transition-colors hover:bg-muted/45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                  >
                    <div className="flex items-baseline justify-between gap-3">
                      <div className="flex min-w-0 flex-wrap items-baseline gap-x-2">
                        <span className="text-sm font-bold text-foreground transition-colors group-hover:text-accent-text">
                          {item.title}
                        </span>
                        <span className="text-xs font-medium text-muted-foreground tabular-nums">
                          {item.hint}
                        </span>
                      </div>
                      <span
                        className={cn(
                          "shrink-0 text-sm font-extrabold tabular-nums",
                          item.valueClass
                        )}
                      >
                        {item.pct}%
                      </span>
                    </div>
                    <Progress
                      value={item.pct}
                      max={100}
                      label={item.title}
                      className="h-2.5"
                      indicatorClassName={item.indicatorClass}
                    />
                  </button>
                ))}
              </div>
            </section>

            <section
              className={cn(
                CARD_SURFACE_CLASS,
                "flex h-full flex-col gap-4 p-5 sm:p-6"
              )}
            >
              <h2 className="font-display text-lg font-extrabold tracking-tight text-foreground sm:text-xl">
                Needs Attention
              </h2>
              <div className="flex flex-1 flex-col justify-between gap-2.5">
                <button
                  type="button"
                  className="group flex w-full min-w-0 items-center justify-between gap-3 rounded-2xl bg-muted/45 px-4 py-3.5 text-left transition-colors duration-150 hover:bg-muted/75 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                  onClick={() => {
                    setQuestionStatusFilter("IN_REVIEW")
                    selectTab("QUESTIONS")
                  }}
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-foreground tabular-nums">
                      {inReviewQuestions} awaiting review
                    </p>
                    <p className="mt-0.5 truncate text-xs font-medium text-muted-foreground">
                      Questions pending editorial review
                    </p>
                  </div>
                  <Badge
                    variant={inReviewQuestions > 0 ? "destructive" : "outline"}
                  >
                    Review
                  </Badge>
                </button>

                <button
                  type="button"
                  className="group flex w-full min-w-0 items-center justify-between gap-3 rounded-2xl bg-muted/45 px-4 py-3.5 text-left transition-colors duration-150 hover:bg-muted/75 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                  onClick={() => {
                    setQuestionStatusFilter("DRAFT")
                    selectTab("QUESTIONS")
                  }}
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-foreground tabular-nums">
                      {draftQuestions} drafts to publish
                    </p>
                    <p className="mt-0.5 truncate text-xs font-medium text-muted-foreground">
                      Unpublished question items
                    </p>
                  </div>
                  <Badge variant={draftQuestions > 0 ? "warning" : "outline"}>
                    Draft
                  </Badge>
                </button>

                <button
                  type="button"
                  className="group flex w-full min-w-0 items-center justify-between gap-3 rounded-2xl bg-muted/45 px-4 py-3.5 text-left transition-colors duration-150 hover:bg-muted/75 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                  onClick={() => {
                    setReportStatusFilter("PENDING")
                    selectTab("REPORTS")
                  }}
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-foreground tabular-nums">
                      {pendingReports} open reports
                    </p>
                    <p className="mt-0.5 truncate text-xs font-medium text-muted-foreground">
                      Reported by students
                    </p>
                  </div>
                  <Badge variant={pendingReports > 0 ? "accent" : "outline"}>
                    Open
                  </Badge>
                </button>

                <button
                  type="button"
                  className="group flex w-full min-w-0 items-center justify-between gap-3 rounded-2xl bg-muted/45 px-4 py-3.5 text-left transition-colors duration-150 hover:bg-muted/75 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                  onClick={() => {
                    setSeverityFilter("CRITICAL")
                    selectTab("AUDIT")
                  }}
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-foreground tabular-nums">
                      {criticalEvents} critical events
                    </p>
                    <p className="mt-0.5 truncate text-xs font-medium text-muted-foreground">
                      Security audit alerts
                    </p>
                  </div>
                  <Badge
                    variant={criticalEvents > 0 ? "destructive" : "outline"}
                  >
                    Audit
                  </Badge>
                </button>
              </div>
            </section>
          </div>

          {/* Secondary Bento: Recent Users + YouTube Video Lessons */}
          <div className="grid items-stretch gap-5 xl:grid-cols-2">
            <section
              className={cn(
                CARD_SURFACE_CLASS,
                "flex h-full flex-col gap-4 p-5 sm:p-6"
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-lg font-extrabold tracking-tight text-foreground sm:text-xl">
                  Recent Users
                </h2>
                <Button
                  variant="outline"
                  size="sm"
                  className={SOFT_OUTLINE_BTN_CLASS}
                  onClick={() => selectTab("USERS")}
                >
                  Directory
                  <ArrowRight data-icon="inline-end" aria-hidden="true" />
                </Button>
              </div>
              {recentUsers.length === 0 ? (
                <EmptyState
                  icon={<Users aria-hidden="true" />}
                  title="No learners yet"
                  description="Learners appear after registration."
                />
              ) : (
                <div className="flex flex-col gap-2.5">
                  {recentUsers.map((user, index) => (
                    <div
                      key={user.id}
                      className="flex items-center gap-3 rounded-2xl bg-muted/45 px-4 py-3 transition-colors duration-150 hover:bg-muted/70"
                    >
                      <Avatar className="size-9 shrink-0 rounded-full after:rounded-full after:border-transparent">
                        <AvatarFallback
                          className={cn(
                            "rounded-full text-xs font-extrabold",
                            AVATAR_TONES[index % AVATAR_TONES.length]
                          )}
                        >
                          {getInitials(user.name, user.email)}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-bold text-foreground">
                          {user.name || "New learner"}
                        </p>
                        <p className="truncate text-xs font-medium text-muted-foreground">
                          {user.email}
                        </p>
                      </div>
                      <Badge
                        variant={
                          user.role === "ADMIN" || user.role === "SUPER_ADMIN"
                            ? "accent"
                            : user.role === "TEACHER" ||
                                user.role === "INSTRUCTOR" ||
                                user.role === "MODERATOR"
                              ? "success"
                              : "outline"
                        }
                        className="shrink-0 uppercase"
                      >
                        {user.role.toLowerCase().replaceAll("_", " ")}
                      </Badge>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* YouTube Video Lessons Library */}
            <section
              className={cn(
                CARD_SURFACE_CLASS,
                "flex h-full flex-col gap-4 p-5 sm:p-6"
              )}
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="font-display text-lg font-extrabold tracking-tight text-foreground sm:text-xl">
                    YouTube Video Lessons ({videos.length})
                  </h2>
                  <p className="mt-0.5 text-xs font-medium text-muted-foreground sm:text-sm">
                    Attach YouTube lessons to chapters and pre-exam watch gates.
                  </p>
                </div>
                <Button size="sm" onClick={openVideoDialog}>
                  <Plus data-icon="inline-start" aria-hidden="true" />
                  Add YouTube Video
                </Button>
              </div>
              {videos.length === 0 ? (
                <EmptyState
                  icon={<Video aria-hidden="true" />}
                  title="No YouTube lessons yet"
                  description="Add a YouTube video lesson and map it to any topic or pre-exam gate."
                />
              ) : (
                <div className="flex flex-col gap-2.5">
                  {videos.map((vid) => (
                    <div
                      key={vid.id}
                      className="flex items-center justify-between gap-3 rounded-2xl bg-muted/45 px-4 py-3 transition-colors duration-150 hover:bg-muted/70"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-text">
                          <PlayCircle className="size-4.5" aria-hidden="true" />
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-foreground">
                            {vid.title}
                          </p>
                          <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-medium text-muted-foreground tabular-nums">
                            <span>YT: {vid.youtubeVideoId}</span>
                            {vid.durationSec > 0 && (
                              <span>{formatVideoDuration(vid.durationSec)}</span>
                            )}
                            {vid.topicName && (
                              <Badge variant="outline" className="px-2 py-0">
                                {vid.topicName}
                              </Badge>
                            )}
                          </div>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <Button
                          asChild
                          size="icon-sm"
                          variant="ghost"
                          aria-label={`Open ${vid.title} on YouTube`}
                          className="text-muted-foreground hover:text-foreground"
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
                          size="icon-sm"
                          variant="ghost"
                          aria-label={`Delete video ${vid.title}`}
                          className="text-muted-foreground hover:bg-destructive-subtle hover:text-destructive-text"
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
            </section>
          </div>
        </TabsContent>

        {/* =================================================================== */}
        {/* TAB 1: QUESTIONS POOL & AUTHORING                                   */}
        {/* =================================================================== */}
        <TabsContent value="QUESTIONS" className="flex flex-col gap-4">
          <div className="flex min-w-0 flex-col gap-3">
            <FilterToolbar aria-label="Filter questions">
              <FilterSegmentGroup
                value={questionStatusFilter}
                onValueChange={setQuestionStatusFilter}
                ariaLabel="Filter questions by status"
                options={[
                  { value: "ALL", label: "All", count: questions.length },
                  {
                    value: "PUBLISHED",
                    label: "Published",
                    count: publishedQuestions.length,
                  },
                  {
                    value: "IN_REVIEW",
                    label: "In Review",
                    count: inReviewQuestions,
                  },
                  {
                    value: "DRAFT",
                    label: "Draft",
                    count: questions.filter((q) => q.status === "DRAFT").length,
                  },
                ]}
              />

              <div className="flex flex-1 flex-col gap-2.5 sm:flex-row sm:items-center xl:max-w-2xl xl:justify-end">
                <FilterSearchInput
                  value={questionSearch}
                  onChange={setQuestionSearch}
                  ariaLabel="Search questions"
                  placeholder="Search questions in English or বাংলা..."
                />

                <div className="flex items-center gap-2">
                  <FilterPopover
                    open={questionPopoverOpen}
                    onOpenChange={setQuestionPopoverOpen}
                    activeCount={questionPopoverCount}
                    title="Filter Questions"
                    onClear={() => {
                      setQuestionDifficultyFilter("ALL")
                      setQuestionTopicFilter("ALL")
                    }}
                  >
                    <FilterField label="Difficulty">
                      <Select
                        value={questionDifficultyFilter}
                        onValueChange={setQuestionDifficultyFilter}
                      >
                        <SelectTrigger
                          aria-label="Filter questions by difficulty"
                          className="h-10 w-full rounded-xl border-border bg-surface-elevated px-3 text-sm font-semibold text-foreground"
                        >
                          <SelectValue placeholder="All Levels" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectGroup>
                            <SelectItem value="ALL">All Levels</SelectItem>
                            {["1", "2", "3", "4", "5"].map((d) => (
                              <SelectItem key={d} value={d}>
                                Level {d}
                              </SelectItem>
                            ))}
                          </SelectGroup>
                        </SelectContent>
                      </Select>
                    </FilterField>

                    <FilterField label="Topic / Chapter">
                      <Select
                        value={questionTopicFilter}
                        onValueChange={setQuestionTopicFilter}
                      >
                        <SelectTrigger
                          aria-label="Filter questions by topic"
                          className="h-10 w-full rounded-xl border-border bg-surface-elevated px-3 text-sm font-semibold text-foreground"
                        >
                          <SelectValue placeholder="All Topics" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectGroup>
                            <SelectItem value="ALL">All Topics</SelectItem>
                            {topics.map((t) => (
                              <SelectItem key={t.id} value={t.id}>
                                {t.name}
                              </SelectItem>
                            ))}
                          </SelectGroup>
                        </SelectContent>
                      </Select>
                    </FilterField>
                  </FilterPopover>

                  <Button
                    type="button"
                    size="sm"
                    className="h-10"
                    onClick={openQuestionDialog}
                  >
                    <Plus data-icon="inline-start" aria-hidden="true" />
                    New Question
                  </Button>
                </div>
              </div>
            </FilterToolbar>

            <FilterChipsRow
              chips={questionChips}
              onResetAll={resetQuestionFilters}
            />
          </div>

          {filteredQuestions.length === 0 ? (
            <EmptyState
              icon={<Layers aria-hidden="true" />}
              title={
                questions.length ? "No matching questions" : "No questions yet"
              }
              description={
                questions.length
                  ? "Try a different keyword, status, or filter to find what you need."
                  : "Create a question to begin."
              }
              action={
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    if (questions.length) {
                      resetQuestionFilters()
                    } else {
                      openQuestionDialog()
                    }
                  }}
                >
                  {questions.length ? "Reset filters" : "Create a question"}
                </Button>
              }
            />
          ) : (
            <div className={cn(CARD_SURFACE_CLASS, "overflow-x-auto")}>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="px-5">Question</TableHead>
                    <TableHead className="w-44 px-4">Subject</TableHead>
                    <TableHead className="w-28 px-4">Difficulty</TableHead>
                    <TableHead className="w-32 px-4">Status</TableHead>
                    <TableHead className="w-20 px-4">Ver.</TableHead>
                    <TableHead className="w-48 px-5 text-right">
                      Action
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredQuestions.map((q) => (
                    <TableRow key={q.id}>
                      <TableCell className="max-w-xl px-5 py-4 align-top whitespace-normal">
                        <p className="text-sm leading-relaxed font-bold wrap-anywhere text-pretty text-foreground sm:text-[15px]">
                          {q.statement}
                        </p>
                        <details className="mt-1.5 text-sm">
                          <summary className="w-fit cursor-pointer rounded-sm py-0.5 text-xs font-bold text-accent-text hover:underline sm:text-sm">
                            Review answer &amp; explanation
                          </summary>
                          <div className="mt-3 grid gap-2 sm:grid-cols-2">
                            {q.options.map((option) => (
                              <div
                                key={option.optionKey}
                                className={cn(
                                  "flex items-start gap-2 rounded-xl border p-2.5 text-xs sm:text-sm",
                                  option.isCorrect
                                    ? "border-success/35 bg-success-subtle text-success"
                                    : "border-border bg-muted/35 text-foreground"
                                )}
                              >
                                <span className="font-mono font-extrabold">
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
                      </TableCell>
                      <TableCell className="px-4 py-4 align-top">
                        <span className="block max-w-40 truncate text-sm font-medium text-muted-foreground">
                          {topicSubjectMap.get(q.topicId) ?? "General"}
                        </span>
                      </TableCell>
                      <TableCell className="px-4 py-4 align-top">
                        <Badge
                          variant={
                            q.difficulty >= 4
                              ? "destructive"
                              : q.difficulty === 3
                                ? "warning"
                                : "secondary"
                          }
                          className="min-w-16 justify-center tabular-nums"
                        >
                          Diff {q.difficulty}/5
                        </Badge>
                      </TableCell>
                      <TableCell className="px-4 py-4 align-top">
                        <Badge
                          variant={
                            q.status === "PUBLISHED"
                              ? "success"
                              : q.status === "IN_REVIEW"
                                ? "warning"
                                : "outline"
                          }
                          dot={q.status === "PUBLISHED"}
                        >
                          {q.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="px-4 py-4 align-top">
                        <span
                          className="text-xs font-semibold text-muted-foreground tabular-nums"
                          title={q.id}
                        >
                          v{q.latestVersion}
                        </span>
                      </TableCell>
                      <TableCell className="px-5 py-4 text-right align-top">
                        <div className="inline-flex items-center justify-end gap-2">
                          {q.status !== "PUBLISHED" && (
                            <Button
                              size="sm"
                              disabled={busy}
                              onClick={() => void publishQuestion(q.id)}
                            >
                              Publish question
                            </Button>
                          )}
                          <Button
                            size="icon-sm"
                            variant="outline"
                            className={cn(
                              SOFT_OUTLINE_BTN_CLASS,
                              "text-muted-foreground hover:border-destructive/40 hover:bg-destructive-subtle hover:text-destructive-text"
                            )}
                            aria-label={`Archive ${q.id}`}
                            disabled={busy}
                            onClick={() => void archiveQuestion(q.id)}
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
          )}
        </TabsContent>

        {/* =================================================================== */}
        {/* TAB 2: 100% DYNAMIC EXAM CATEGORIES                                 */}
        {/* =================================================================== */}
        <TabsContent value="CATEGORIES" className="flex flex-col gap-4">
          <div className="flex min-w-0 flex-col gap-3">
            <FilterToolbar aria-label="Filter exam categories">
              <FilterSegmentGroup
                value={categoryStatusFilter}
                onValueChange={setCategoryStatusFilter}
                ariaLabel="Filter categories by status"
                options={[
                  { value: "ALL", label: "All", count: categories.length },
                  {
                    value: "ACTIVE",
                    label: "Active",
                    count: categories.filter((c) => c.isActive).length,
                  },
                  {
                    value: "PAUSED",
                    label: "Paused",
                    count: categories.filter((c) => !c.isActive).length,
                  },
                ]}
              />

              <div className="flex flex-1 flex-col gap-2.5 sm:flex-row sm:items-center xl:max-w-2xl xl:justify-end">
                <FilterSearchInput
                  value={categorySearch}
                  onChange={setCategorySearch}
                  ariaLabel="Search categories"
                  placeholder="Search categories or codes..."
                />

                <Button
                  type="button"
                  size="sm"
                  className="h-10 shrink-0"
                  onClick={openCreateCategory}
                >
                  <Plus data-icon="inline-start" aria-hidden="true" />
                  Add Category
                </Button>
              </div>
            </FilterToolbar>

            <FilterChipsRow
              chips={categoryChips}
              onResetAll={resetCategoryFilters}
            />
          </div>

          <div className={cn(CARD_SURFACE_CLASS, "overflow-x-auto")}>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-20 px-4">Order</TableHead>
                  <TableHead className="px-4">Category Name</TableHead>
                  <TableHead className="px-4">Brand Color</TableHead>
                  <TableHead className="px-4">Code</TableHead>
                  <TableHead className="px-4">Folders / Exams</TableHead>
                  <TableHead className="px-4">Status</TableHead>
                  <TableHead className="px-4 text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredCategories.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={7}>
                      <EmptyState
                        icon={<Tags aria-hidden="true" />}
                        title={
                          categories.length
                            ? "No matching categories"
                            : "No categories yet"
                        }
                        description="Create an exam category or clear your active filters."
                      />
                    </TableCell>
                  </TableRow>
                )}
                {filteredCategories.map((cat) => {
                  const catColor = normalizeHexColor(
                    cat.brandColor,
                    DEFAULT_BRAND_COLOR
                  )
                  const catTokens = buildBrandColorTokens(catColor, "light")
                  return (
                    <TableRow key={cat.id}>
                      <TableCell className="px-4 py-3.5 text-sm font-bold text-muted-foreground tabular-nums">
                        #{cat.order}
                      </TableCell>
                      <TableCell className="px-4 py-3.5">
                        <div className="flex items-center gap-3">
                          <span
                            aria-hidden="true"
                            className="flex size-10 shrink-0 items-center justify-center rounded-xl shadow-2xs"
                            style={{
                              backgroundColor: catColor,
                              color: catTokens.primaryForeground,
                            }}
                          >
                            <CategoryBrandIcon
                              iconKey={cat.brandIcon}
                              className="size-4.5"
                            />
                          </span>
                          <div>
                            <p className="text-sm font-bold text-foreground sm:text-[15px]">
                              {cat.name}
                            </p>
                            <p className="text-xs font-medium text-muted-foreground">
                              {cat.description || cat.slug}
                            </p>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="px-4 py-3.5">
                        <span className="inline-flex items-center gap-2 rounded-full border border-border bg-muted/45 px-2.5 py-1 font-mono text-xs font-bold text-foreground">
                          <span
                            aria-hidden="true"
                            className="size-3 rounded-full border border-border/50"
                            style={{ backgroundColor: catColor }}
                          />
                          {catColor.toUpperCase()}
                        </span>
                      </TableCell>
                      <TableCell className="px-4 py-3.5">
                        <Badge variant="secondary" className="font-mono">
                          {cat.code}
                        </Badge>
                      </TableCell>
                      <TableCell className="px-4 py-3.5 text-sm font-medium text-muted-foreground tabular-nums">
                        <span className="inline-flex items-center gap-3">
                          <span>{cat.folderCount ?? 0} folders</span>
                          <span>{cat.examCount ?? 0} exams</span>
                        </span>
                      </TableCell>
                      <TableCell className="px-4 py-3.5">
                        <Badge
                          variant={cat.isActive ? "success" : "secondary"}
                          dot={cat.isActive}
                        >
                          {cat.isActive ? "Active" : "Paused"}
                        </Badge>
                      </TableCell>
                      <TableCell className="px-4 py-3.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => openEditCategory(cat)}
                          >
                            Edit
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={busy}
                            onClick={() => void toggleCategoryActive(cat)}
                          >
                            {cat.isActive ? "Pause" : "Activate"}
                          </Button>
                          <Button
                            size="icon-sm"
                            variant="ghost"
                            className="text-muted-foreground hover:bg-destructive-subtle hover:text-destructive-text"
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
        </TabsContent>

        {/* =================================================================== */}
        {/* TAB 3: CURRICULUM (SUBJECTS & TOPICS)                               */}
        {/* =================================================================== */}
        <TabsContent value="CURRICULUM" className="flex flex-col gap-5">
          <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
            <section
              className={cn(
                CARD_SURFACE_CLASS,
                "flex flex-col gap-4 p-5 sm:p-6"
              )}
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-text">
                    <BookOpen
                      className="size-4.5"
                      strokeWidth={2}
                      aria-hidden="true"
                    />
                  </span>
                  <h2 className="font-display text-lg font-extrabold tracking-tight text-foreground sm:text-xl">
                    Subjects ({subjects.length})
                  </h2>
                </div>
                <Button size="sm" onClick={openSubjectDialog}>
                  <Plus data-icon="inline-start" aria-hidden="true" />
                  Add Subject
                </Button>
              </div>
              {subjects.length === 0 ? (
                <EmptyState
                  icon={<BookOpen aria-hidden="true" />}
                  title="No subjects yet"
                  description="Create a subject before adding chapters and MCQs."
                />
              ) : (
                <div className="flex flex-col gap-2">
                  {subjects.map((sub) => (
                    <div
                      key={sub.id}
                      className="flex items-center justify-between gap-3 rounded-2xl bg-muted/45 px-4 py-3"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-foreground">
                          {sub.name}
                        </p>
                        <p className="flex flex-wrap items-center gap-x-2.5 text-xs font-medium text-muted-foreground tabular-nums">
                          <span>{sub.topicCount ?? 0} chapters</span>
                          <span>{sub.slug}</span>
                        </p>
                      </div>
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        aria-label={`Delete subject ${sub.name}`}
                        className="shrink-0 text-muted-foreground hover:bg-destructive-subtle hover:text-destructive-text"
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
                  ))}
                </div>
              )}
            </section>

            <section
              className={cn(
                CARD_SURFACE_CLASS,
                "flex flex-col gap-4 p-5 sm:p-6"
              )}
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-text">
                    <Layers
                      className="size-4.5"
                      strokeWidth={2}
                      aria-hidden="true"
                    />
                  </span>
                  <h2 className="font-display text-lg font-extrabold tracking-tight text-foreground sm:text-xl">
                    Topics / Chapters ({filteredTopics.length})
                  </h2>
                </div>
                <Button size="sm" onClick={openTopicDialog}>
                  <Plus data-icon="inline-start" aria-hidden="true" />
                  Add Topic
                </Button>
              </div>
              {topics.length > 0 && (
                <FilterSearchInput
                  value={topicSearch}
                  onChange={setTopicSearch}
                  placeholder="Search topics or subject..."
                  ariaLabel="Search curriculum topics"
                  className="rounded-xl"
                />
              )}
              {filteredTopics.length === 0 ? (
                <EmptyState
                  icon={<Layers aria-hidden="true" />}
                  title={topics.length ? "No matching topics" : "No topics yet"}
                  description={
                    topics.length
                      ? "Try clearing your topic search."
                      : "Add chapters under your subjects to map questions."
                  }
                />
              ) : (
                <ScrollArea className="h-96 pr-3">
                  <div className="flex flex-col gap-2">
                    {filteredTopics.map((top) => (
                      <div
                        key={top.id}
                        className="flex items-center justify-between gap-3 rounded-2xl bg-muted/45 px-4 py-3"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-sm font-bold text-foreground">
                              {top.name}
                            </p>
                            <Badge variant="outline">{top.subjectName}</Badge>
                          </div>
                          <p className="mt-0.5 flex flex-wrap items-center gap-x-2.5 text-xs font-medium text-muted-foreground tabular-nums">
                            <span>{top.questionCount ?? 0} questions</span>
                            <span>{top.description || top.slug}</span>
                          </p>
                        </div>
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          aria-label={`Delete topic ${top.name}`}
                          className="shrink-0 text-muted-foreground hover:bg-destructive-subtle hover:text-destructive-text"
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
            </section>
          </div>

          {/* YouTube Video Lessons Library under Curriculum */}
          <section
            className={cn(
              CARD_SURFACE_CLASS,
              "flex flex-col gap-4 p-5 sm:p-6"
            )}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-warning-subtle text-warning">
                  <Video
                    className="size-4.5"
                    strokeWidth={2}
                    aria-hidden="true"
                  />
                </span>
                <div>
                  <h2 className="font-display text-lg font-extrabold tracking-tight text-foreground sm:text-xl">
                    YouTube Video Lessons ({videos.length})
                  </h2>
                  <p className="text-xs font-medium text-muted-foreground sm:text-sm">
                    Attach YouTube lessons to chapters and reuse them as
                    pre-exam watch gates.
                  </p>
                </div>
              </div>
              <Button size="sm" onClick={openVideoDialog}>
                <Plus data-icon="inline-start" aria-hidden="true" />
                Add YouTube Video
              </Button>
            </div>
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
                    className="flex items-center justify-between gap-3 rounded-2xl bg-muted/45 px-4 py-3 transition-colors duration-150 hover:bg-muted/70"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-text">
                        <PlayCircle className="size-4.5" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-foreground">
                          {vid.title}
                        </p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-medium text-muted-foreground tabular-nums">
                          <span>YT: {vid.youtubeVideoId}</span>
                          {vid.durationSec > 0 && (
                            <span>{formatVideoDuration(vid.durationSec)}</span>
                          )}
                          {vid.topicName && (
                            <Badge variant="outline" className="px-2 py-0">
                              {vid.topicName}
                            </Badge>
                          )}
                        </div>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <Button
                        asChild
                        size="icon-sm"
                        variant="ghost"
                        aria-label={`Open ${vid.title} on YouTube`}
                        className="text-muted-foreground hover:text-foreground"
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
                        size="icon-sm"
                        variant="ghost"
                        aria-label={`Delete video ${vid.title}`}
                        className="text-muted-foreground hover:bg-destructive-subtle hover:text-destructive-text"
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
          </section>
        </TabsContent>

        {/* =================================================================== */}
        {/* TAB 4: HIERARCHICAL QUESTION BANK & REUSABLE TEST SETS              */}
        {/* =================================================================== */}
        <TabsContent value="QUESTION_BANK" className="flex flex-col gap-4">
          <div className="flex min-w-0 flex-col gap-3">
            <FilterToolbar aria-label="Filter question bank folders">
              <div className="flex flex-1 flex-col gap-2.5 sm:flex-row sm:items-center">
                <FilterSearchInput
                  value={qbSearch}
                  onChange={setQbSearch}
                  ariaLabel="Search question bank folders"
                  placeholder="Search folders, codes, or paths..."
                />

                <FilterPopover
                  open={qbPopoverOpen}
                  onOpenChange={setQbPopoverOpen}
                  activeCount={qbPopoverCount}
                  title="Filter Folders"
                  onClear={() => setQbCategoryFilter("ALL")}
                >
                  <FilterField label="Category">
                    <Select
                      value={qbCategoryFilter}
                      onValueChange={setQbCategoryFilter}
                    >
                      <SelectTrigger
                        aria-label="Filter folders by category"
                        className="h-10 w-full rounded-xl border-border bg-surface-elevated px-3 text-sm font-semibold text-foreground"
                      >
                        <SelectValue placeholder="All Categories" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          <SelectItem value="ALL">All Categories</SelectItem>
                          {categories.map((c) => (
                            <SelectItem key={c.id} value={c.id}>
                              {c.name} ({c.code})
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  </FilterField>
                </FilterPopover>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-10"
                  onClick={openFolderDialog}
                >
                  <FolderPlus data-icon="inline-start" aria-hidden="true" />
                  New Folder
                </Button>
                <Button
                  type="button"
                  size="sm"
                  className="h-10"
                  onClick={openPaperDialog}
                >
                  <FilePlus2 data-icon="inline-start" aria-hidden="true" />
                  New Test Set
                </Button>
              </div>
            </FilterToolbar>

            <FilterChipsRow chips={qbChips} onResetAll={resetQbFilters} />
          </div>

          <div className={cn(CARD_SURFACE_CLASS, "overflow-x-auto")}>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="px-4">Folder Hierarchy</TableHead>
                  <TableHead className="px-4">Category</TableHead>
                  <TableHead className="px-4">Code</TableHead>
                  <TableHead className="px-4">Subfolders / Sets</TableHead>
                  <TableHead className="px-4 text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredQbFolders.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={5}>
                      <EmptyState
                        icon={<Database aria-hidden="true" />}
                        title={
                          qbFolders.length
                            ? "No matching folders"
                            : "No folders yet"
                        }
                        description="Create a folder or adjust your search and category filter."
                      />
                    </TableCell>
                  </TableRow>
                )}
                {filteredQbFolders.map((folder) => (
                  <TableRow key={folder.id}>
                    <TableCell className="px-4 py-3.5">
                      <div
                        style={{
                          paddingLeft: `${(folder.depth ?? 0) * 18}px`,
                        }}
                      >
                        <p className="flex items-center gap-1.5 text-sm font-bold text-foreground sm:text-[15px]">
                          {(folder.depth ?? 0) > 0 && (
                            <CornerDownRight
                              className="size-3.5 shrink-0 text-muted-foreground"
                              aria-hidden="true"
                            />
                          )}
                          <span>{folder.name}</span>
                        </p>
                        <p className="text-xs font-medium text-muted-foreground tabular-nums">
                          {folder.path}
                        </p>
                      </div>
                    </TableCell>
                    <TableCell className="px-4 py-3.5">
                      <Badge variant="category">
                        {folder.categoryName ?? folder.category}
                      </Badge>
                    </TableCell>
                    <TableCell className="px-4 py-3.5 font-mono text-sm font-bold text-foreground tabular-nums">
                      {folder.shortCode}
                    </TableCell>
                    <TableCell className="px-4 py-3.5 text-sm font-medium text-muted-foreground tabular-nums">
                      <span className="inline-flex items-center gap-3">
                        <span>{folder.childFolderCount ?? 0} folders</span>
                        <span>{folder.paperCount} sets</span>
                      </span>
                    </TableCell>
                    <TableCell className="px-4 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <Button asChild size="sm" variant="outline">
                          <Link href={`/question-bank/${folder.id}`}>
                            Open
                            <ExternalLink
                              data-icon="inline-end"
                              aria-hidden="true"
                            />
                          </Link>
                        </Button>
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          aria-label={`Archive folder ${folder.name}`}
                          className="text-muted-foreground hover:bg-destructive-subtle hover:text-destructive-text"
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
        </TabsContent>

        {/* =================================================================== */}
        {/* TAB 5: LIVE & SCHEDULED EXAMS BUILDER                               */}
        {/* =================================================================== */}
        <TabsContent value="EXAMS" className="flex flex-col gap-4">
          <div className="flex min-w-0 flex-col gap-3">
            <FilterToolbar aria-label="Filter exams">
              <FilterSegmentGroup
                value={examStatusFilter}
                onValueChange={setExamStatusFilter}
                ariaLabel="Filter exams by status"
                options={[
                  {
                    value: "ALL",
                    label: "All",
                    count: exams.filter(
                      (e) => showArchiveExams || !e.isArchivePaper
                    ).length,
                  },
                  {
                    value: "PUBLISHED",
                    label: "Published",
                    count: exams.filter(
                      (e) =>
                        (showArchiveExams || !e.isArchivePaper) &&
                        e.status === "PUBLISHED"
                    ).length,
                  },
                  {
                    value: "ARCHIVED",
                    label: "Archived",
                    count: exams.filter(
                      (e) =>
                        (showArchiveExams || !e.isArchivePaper) &&
                        e.status === "ARCHIVED"
                    ).length,
                  },
                  {
                    value: "DRAFT",
                    label: "Draft",
                    count: exams.filter(
                      (e) =>
                        (showArchiveExams || !e.isArchivePaper) &&
                        e.status === "DRAFT"
                    ).length,
                  },
                ]}
              />

              <div className="flex flex-1 flex-col gap-2.5 sm:flex-row sm:items-center xl:max-w-2xl xl:justify-end">
                <FilterSearchInput
                  value={examSearch}
                  onChange={setExamSearch}
                  ariaLabel="Search exams"
                  placeholder="Search exams or categories..."
                />

                <div className="flex items-center gap-2">
                  <FilterPopover
                    open={examPopoverOpen}
                    onOpenChange={setExamPopoverOpen}
                    activeCount={examPopoverCount}
                    title="Filter Exams"
                    onClear={() => {
                      setExamCategoryFilter("ALL")
                      setExamVideoFilter("ALL")
                      setShowArchiveExams(false)
                    }}
                  >
                    <FilterField label="Category">
                      <Select
                        value={examCategoryFilter}
                        onValueChange={setExamCategoryFilter}
                      >
                        <SelectTrigger
                          aria-label="Filter exams by category"
                          className="h-10 w-full rounded-xl border-border bg-surface-elevated px-3 text-sm font-semibold text-foreground"
                        >
                          <SelectValue placeholder="All Categories" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectGroup>
                            <SelectItem value="ALL">All Categories</SelectItem>
                            {categories.map((c) => (
                              <SelectItem key={c.id} value={c.id}>
                                {c.name}
                              </SelectItem>
                            ))}
                          </SelectGroup>
                        </SelectContent>
                      </Select>
                    </FilterField>

                    <FilterField label="YouTube Video Gate">
                      <Select
                        value={examVideoFilter}
                        onValueChange={setExamVideoFilter}
                      >
                        <SelectTrigger
                          aria-label="Filter exams by video gate"
                          className="h-10 w-full rounded-xl border-border bg-surface-elevated px-3 text-sm font-semibold text-foreground"
                        >
                          <SelectValue placeholder="All Exams" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectGroup>
                            <SelectItem value="ALL">All Exams</SelectItem>
                            <SelectItem value="WITH_VIDEO">
                              Has YouTube Video
                            </SelectItem>
                            <SelectItem value="NO_VIDEO">
                              No Video Attached
                            </SelectItem>
                          </SelectGroup>
                        </SelectContent>
                      </Select>
                    </FilterField>

                    <FilterField label="Archive Papers">
                      <label className="flex h-10 cursor-pointer items-center justify-between gap-3 rounded-xl border border-border bg-muted/45 px-3.5 text-sm font-semibold text-foreground">
                        <span>Include archive papers</span>
                        <Switch
                          checked={showArchiveExams}
                          onCheckedChange={setShowArchiveExams}
                          aria-label="Include archive papers"
                        />
                      </label>
                    </FilterField>
                  </FilterPopover>

                  <Button
                    type="button"
                    size="sm"
                    className="h-10"
                    onClick={openExamDialog}
                  >
                    <Plus data-icon="inline-start" aria-hidden="true" />
                    Create Exam
                  </Button>
                </div>
              </div>
            </FilterToolbar>

            <FilterChipsRow chips={examChips} onResetAll={resetExamFilters} />

            <div
              className="flex flex-wrap items-center gap-2"
              aria-label="Exam status summary"
            >
              <span className="inline-flex items-center rounded-full bg-destructive-subtle px-3 py-1 text-xs font-bold text-destructive-text tabular-nums">
                Active Live: {activeLiveExamsCount.toLocaleString()}
              </span>
              <span className="inline-flex items-center rounded-full bg-accent px-3 py-1 text-xs font-bold text-accent-text tabular-nums">
                Archived: {archivedExamsCount.toLocaleString()}
              </span>
              <span className="inline-flex items-center rounded-full bg-success-subtle px-3 py-1 text-xs font-bold text-success tabular-nums">
                Total Exams: {exams.length.toLocaleString()}
              </span>
              <span className="inline-flex items-center rounded-full bg-warning-subtle px-3 py-1 text-xs font-bold text-warning tabular-nums">
                Total Attempts: {totalExamAttempts.toLocaleString()}
              </span>
            </div>
          </div>

          <div className={cn(CARD_SURFACE_CLASS, "overflow-x-auto")}>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="px-5">Exam Title</TableHead>
                  <TableHead className="px-4">Category</TableHead>
                  <TableHead className="px-4">Questions / Duration</TableHead>
                  <TableHead className="px-4">Attempts</TableHead>
                  <TableHead className="px-4">Status</TableHead>
                  <TableHead className="px-5 text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredExams.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={6}>
                      <EmptyState
                        icon={<Timer aria-hidden="true" />}
                        title="No matching exams"
                        description="Create an exam or adjust your search and filter options."
                      />
                    </TableCell>
                  </TableRow>
                )}
                {filteredExams.map((ex) => {
                  const isResultSealed = isLiveExamResultSealed({
                    type: ex.type,
                    status: ex.status,
                    endsAtMs: ex.endsAtMs ?? null,
                  })
                  return (
                    <TableRow key={ex.id}>
                      <TableCell className="max-w-md px-5 py-4 whitespace-normal">
                        <p className="text-sm leading-snug font-bold wrap-anywhere text-foreground sm:text-[15px]">
                          {ex.title}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-medium text-muted-foreground tabular-nums">
                          <span>{ex.type}</span>
                          {ex.startsAtMs && (
                            <span>
                              Starts {new Date(ex.startsAtMs).toLocaleString()}
                            </span>
                          )}
                          {ex.endsAtMs && (
                            <span>
                              Results {new Date(ex.endsAtMs).toLocaleString()}
                            </span>
                          )}
                          {isResultSealed && (
                            <Badge variant="warning" className="gap-1">
                              <Lock className="size-3" aria-hidden="true" />
                              Answers Sealed
                            </Badge>
                          )}
                          {ex.subjectName && (
                            <Badge variant="outline" className="gap-1 text-foreground">
                              <BookOpen
                                className="size-3 text-accent-text"
                                aria-hidden="true"
                              />
                              {ex.subjectName}
                            </Badge>
                          )}
                          {ex.videoLesson && (
                            <Badge
                              variant={
                                ex.requireVideoBeforeExam ? "warning" : "accent"
                              }
                              className="gap-1"
                            >
                              <PlayCircle className="size-3" aria-hidden="true" />
                              {ex.requireVideoBeforeExam
                                ? `Watch ${ex.minVideoWatchPercent ?? 80}% Gate`
                                : "YouTube Lesson"}
                            </Badge>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="px-4 py-4">
                        <Badge variant="category">
                          {ex.categoryName ?? ex.targetTrack}
                        </Badge>
                      </TableCell>
                      <TableCell className="px-4 py-4 text-sm font-medium text-muted-foreground tabular-nums">
                        <span className="inline-flex items-center gap-2.5">
                          <span>{ex.questionIds.length} Qs</span>
                          <span>{ex.durationMin} min</span>
                        </span>
                      </TableCell>
                      <TableCell className="px-4 py-4 text-sm font-bold text-foreground tabular-nums">
                        {ex.attemptCount.toLocaleString()}
                      </TableCell>
                      <TableCell className="px-4 py-4">
                        <Badge
                          variant={
                            ex.status === "PUBLISHED"
                              ? "success"
                              : ex.status === "ARCHIVED"
                                ? "outline"
                                : "warning"
                          }
                          dot={ex.status === "PUBLISHED"}
                        >
                          {ex.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="px-5 py-4 text-right">
                        <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                          {isResultSealed && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline-primary"
                              disabled={busy}
                              onClick={() =>
                                void runAction(async () => {
                                  await api.patch("/admin/exams", {
                                    id: ex.id,
                                    publishResultsNow: true,
                                  })
                                }, "Official results and merit list published for all students.")
                              }
                            >
                              <CheckCircle2
                                data-icon="inline-start"
                                aria-hidden="true"
                              />
                              Publish Result
                            </Button>
                          )}
                          <Button
                            type="button"
                            size="sm"
                            variant={
                              ex.videoLesson || ex.subjectId
                                ? "outline-primary"
                                : "outline"
                            }
                            className={
                              ex.videoLesson || ex.subjectId
                                ? undefined
                                : SOFT_OUTLINE_BTN_CLASS
                            }
                            onClick={() => openVideoGateDialog(ex)}
                          >
                            <BookOpen
                              data-icon="inline-start"
                              aria-hidden="true"
                            />
                            Study Material
                          </Button>
                          <Button
                            asChild
                            size="sm"
                            variant="outline"
                            className={SOFT_OUTLINE_BTN_CLASS}
                          >
                            <Link href={`/exams/${ex.id}`}>Open</Link>
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={busy}
                            onClick={() => void toggleExamStatus(ex)}
                          >
                            {ex.status === "PUBLISHED" ? "Archive" : "Publish"}
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </div>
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
        <TabsContent value="USERS" className="flex flex-col gap-4">
          <div className="flex min-w-0 flex-col gap-3">
            <FilterToolbar aria-label="Filter users">
              <div className="flex flex-1 flex-col gap-2.5 sm:flex-row sm:items-center">
                <FilterSearchInput
                  value={userSearch}
                  onChange={setUserSearch}
                  ariaLabel="Search users"
                  placeholder="Search name, email, phone, or role..."
                />

                <FilterPopover
                  open={userPopoverOpen}
                  onOpenChange={setUserPopoverOpen}
                  activeCount={userPopoverCount}
                  title="Filter Users"
                  onClear={() => {
                    setUserRoleFilter("ALL")
                    setUserStatusFilter("ALL")
                  }}
                >
                  <FilterField label="Role">
                    <Select
                      value={userRoleFilter}
                      onValueChange={setUserRoleFilter}
                    >
                      <SelectTrigger
                        id="admin-user-role-filter"
                        aria-label="Filter users by role"
                        className="h-10 w-full rounded-xl border-border bg-surface-elevated px-3 text-sm font-semibold text-foreground"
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
                  </FilterField>

                  <FilterField label="Account Status">
                    <Select
                      value={userStatusFilter}
                      onValueChange={setUserStatusFilter}
                    >
                      <SelectTrigger
                        id="admin-user-status-filter"
                        aria-label="Filter users by account status"
                        className="h-10 w-full rounded-xl border-border bg-surface-elevated px-3 text-sm font-semibold text-foreground"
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
                  </FilterField>
                </FilterPopover>
              </div>

              <span className="shrink-0 text-sm font-extrabold text-muted-foreground tabular-nums">
                {filteredUsers.length} of{" "}
                {userPagination?.total ?? activeUsers.length} people
              </span>
            </FilterToolbar>

            <FilterChipsRow chips={userChips} onResetAll={resetUserFilters} />
          </div>

          <div className={cn(CARD_SURFACE_CLASS, "overflow-x-auto")}>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="px-5">User</TableHead>
                  <TableHead className="px-4">Role</TableHead>
                  <TableHead className="px-4">Activity</TableHead>
                  <TableHead className="px-4">Status</TableHead>
                  <TableHead className="px-5 text-right">Action</TableHead>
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
                {filteredUsers.map((u, index) => (
                  <TableRow key={u.id}>
                    <TableCell className="px-5 py-3.5">
                      <div className="flex items-center gap-3">
                        <Avatar className="size-9 shrink-0 rounded-full after:rounded-full after:border-transparent">
                          <AvatarFallback
                            className={cn(
                              "rounded-full text-xs font-extrabold",
                              AVATAR_TONES[index % AVATAR_TONES.length]
                            )}
                          >
                            {getInitials(u.name, u.email)}
                          </AvatarFallback>
                        </Avatar>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-foreground">
                            {u.name || "Unnamed"}
                          </p>
                          <p className="flex flex-wrap items-center gap-x-2 text-xs font-medium text-muted-foreground">
                            <span>{u.email}</span>
                            {u.phone && <span className="tabular-nums">{u.phone}</span>}
                          </p>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="px-4 py-3.5">
                      {u.role === "SUPER_ADMIN" ? (
                        <Badge variant="accent">Super admin</Badge>
                      ) : (
                        <Select
                          disabled={busy || u.id === currentUserId}
                          value={u.role}
                          onValueChange={(val) => void updateUserRole(u.id, val)}
                        >
                          <SelectTrigger
                            aria-label={`Role for ${u.name || u.email}`}
                            className="h-9 w-36 rounded-[10px] border-border bg-surface-elevated text-xs font-bold sm:w-40 sm:text-sm"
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
                    <TableCell className="px-4 py-3.5 text-xs font-semibold text-muted-foreground tabular-nums sm:text-sm">
                      <span className="inline-flex flex-wrap items-center gap-x-3 gap-y-0.5">
                        <span>{u.contributorPoints} XP</span>
                        <span>{u.attemptCount} exams</span>
                        <span>{u.streakDays}d streak</span>
                      </span>
                    </TableCell>
                    <TableCell className="px-4 py-3.5">
                      <Badge
                        variant={u.isActive ? "success" : "warning"}
                        dot={u.isActive}
                      >
                        {u.isActive ? "Active" : "Suspended"}
                      </Badge>
                    </TableCell>
                    <TableCell className="px-5 py-3.5 text-right">
                      <Button
                        size="sm"
                        variant="outline"
                        className={SOFT_OUTLINE_BTN_CLASS}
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
        </TabsContent>

        {/* =================================================================== */}
        {/* TAB 7: STUDENT QUESTION REPORTS                                     */}
        {/* =================================================================== */}
        <TabsContent value="REPORTS" className="flex flex-col gap-4">
          <div className="flex min-w-0 flex-col gap-3">
            <FilterToolbar aria-label="Filter student reports">
              <FilterSegmentGroup
                value={reportStatusFilter}
                onValueChange={setReportStatusFilter}
                ariaLabel="Filter reports by status"
                options={[
                  { value: "ALL", label: "All", count: reports.length },
                  {
                    value: "PENDING",
                    label: "Pending",
                    count: pendingReports,
                  },
                  {
                    value: "RESOLVED",
                    label: "Resolved",
                    count: reports.filter((r) => r.status === "RESOLVED")
                      .length,
                  },
                  {
                    value: "REJECTED",
                    label: "Dismissed",
                    count: reports.filter((r) => r.status === "REJECTED")
                      .length,
                  },
                ]}
              />

              <div className="flex flex-1 flex-col gap-2.5 sm:flex-row sm:items-center xl:max-w-lg xl:justify-end">
                <FilterSearchInput
                  value={reportSearch}
                  onChange={setReportSearch}
                  ariaLabel="Search reports"
                  placeholder="Search reason, details, or question ID..."
                />
              </div>
            </FilterToolbar>

            <FilterChipsRow
              chips={reportChips}
              onResetAll={resetReportFilters}
            />
          </div>

          {filteredReports.length === 0 ? (
            <EmptyState
              icon={<ClipboardCheck aria-hidden="true" />}
              title={
                reports.length ? "No reports in this view" : "No reports yet"
              }
              description="Student feedback will appear here when someone flags a question."
            />
          ) : (
            <div className={cn(CARD_SURFACE_CLASS, "flex flex-col gap-2.5 p-4 sm:p-5")}>
              {filteredReports.map((r) => (
                <article
                  key={r.id}
                  className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-muted/45 px-4 py-3.5"
                >
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge
                        variant={
                          r.status === "PENDING"
                            ? "warning"
                            : r.status === "RESOLVED"
                              ? "success"
                              : "secondary"
                        }
                      >
                        {r.status === "REJECTED" ? "DISMISSED" : r.status}
                      </Badge>
                      <span className="text-sm font-bold text-foreground sm:text-[15px]">
                        {r.reason}
                      </span>
                    </div>
                    <p className="text-sm font-medium wrap-anywhere text-foreground">
                      {r.details}
                    </p>
                    <p className="flex flex-wrap items-center gap-x-3 text-xs font-medium text-muted-foreground">
                      <span>Question: {r.questionId}</span>
                      <span>By {r.reportedByName}</span>
                    </p>
                  </div>
                  {r.status === "PENDING" && (
                    <div className="flex shrink-0 items-center gap-2">
                      <Button
                        size="sm"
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
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        onClick={() => void resolveReport(r.id, "REJECTED")}
                      >
                        Dismiss
                      </Button>
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </TabsContent>

        {/* =================================================================== */}
        {/* TAB 8: SECURITY AUDIT TRAIL                                         */}
        {/* =================================================================== */}
        <TabsContent value="AUDIT" className="flex flex-col gap-4">
          <div className="flex min-w-0 flex-col gap-3">
            <FilterToolbar aria-label="Filter security audit trail">
              <div
                className="inline-flex w-fit max-w-full flex-wrap items-center gap-1 rounded-[14px] border border-border/70 bg-muted/75 p-1 sm:rounded-full"
                role="group"
                aria-label="Filter audit severity"
              >
                {(["ALL", "INFO", "WARN", "CRITICAL"] as const).map((sev) => (
                  <Button
                    key={sev}
                    type="button"
                    size="sm"
                    variant="ghost"
                    className={cn(
                      "h-8 rounded-full px-3.5 text-xs font-bold sm:text-[13px]",
                      severityFilter === sev
                        ? "bg-surface-elevated font-extrabold text-foreground shadow-xs hover:bg-surface-elevated"
                        : "text-muted-foreground hover:bg-transparent hover:text-foreground"
                    )}
                    aria-pressed={severityFilter === sev}
                    onClick={() => setSeverityFilter(sev)}
                  >
                    {sev}
                  </Button>
                ))}
              </div>

              <div className="flex flex-1 flex-col gap-2.5 sm:flex-row sm:items-center xl:max-w-lg xl:justify-end">
                <FilterSearchInput
                  value={auditSearch}
                  onChange={setAuditSearch}
                  ariaLabel="Search audit logs"
                  placeholder="Search action, actor email, or IP..."
                  className="rounded-xl"
                />
              </div>
            </FilterToolbar>

            <FilterChipsRow chips={auditChips} onResetAll={resetAuditFilters} />
          </div>

          {filteredAuditLogs.length === 0 ? (
            <EmptyState
              icon={<Shield aria-hidden="true" />}
              title="No matching security events"
              description="Choose another severity or clear your search to review recent platform activity."
            />
          ) : (
            <div
              className={cn(
                CARD_SURFACE_CLASS,
                "flex flex-col gap-2.5 p-4 sm:p-5"
              )}
            >
              {filteredAuditLogs.map((log) => (
                <div
                  key={log.id}
                  className="flex flex-col justify-between gap-2 rounded-xl bg-muted/45 px-4 py-3.5 text-sm transition-colors duration-150 hover:bg-muted/70 sm:flex-row sm:items-center"
                >
                  <div className="flex flex-wrap items-center gap-2.5">
                    <Badge
                      variant={
                        log.severity === "CRITICAL"
                          ? "destructive"
                          : log.severity === "WARN"
                            ? "warning"
                            : "accent"
                      }
                      className="min-w-16 justify-center"
                    >
                      {log.severity}
                    </Badge>
                    <span className="font-mono text-xs font-bold text-foreground sm:text-sm">
                      {log.action}
                    </span>
                    {log.actorEmail && (
                      <span className="text-xs font-medium text-muted-foreground sm:text-sm">
                        ({log.actorEmail})
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 text-xs font-medium text-muted-foreground tabular-nums">
                    <span>{log.ip}</span>
                    <span>{new Date(log.timestamp).toLocaleString()}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="BILLING">
          <AdminBillingPanel />
        </TabsContent>
      </Tabs>

      {/* ==================== DIALOGS (Official shadcn Dialog) ==================== */}

      {/* 1. Category Create / Edit Dialog */}
      <Dialog open={catDialogOpen} onOpenChange={setCatDialogOpen}>
        <DialogContent className="max-h-11/12 overflow-y-auto rounded-[20px] sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-display text-xl font-extrabold tracking-tight sm:text-2xl">
              {editingCat ? "Edit Category" : "Create Category"}
            </DialogTitle>
          </DialogHeader>
          <form
            onSubmit={categoryForm.handleSubmit(saveCategory)}
            noValidate
            className="flex flex-col gap-4"
          >
            <FieldGroup className="gap-3.5">
              <Field
                data-invalid={
                  Boolean(categoryForm.formState.errors.name) || undefined
                }
              >
                <FieldLabel htmlFor="cat-name">Category Name</FieldLabel>
                <Input
                  id="cat-name"
                  placeholder="e.g. HSC Science, Medical & Dental, IELTS"
                  className={MODAL_INPUT_CLASS}
                  aria-invalid={
                    Boolean(categoryForm.formState.errors.name) || undefined
                  }
                  {...categoryForm.register("name")}
                />
                <FieldError errors={[categoryForm.formState.errors.name]} />
              </Field>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field
                  data-invalid={
                    Boolean(categoryForm.formState.errors.code) || undefined
                  }
                >
                  <FieldLabel htmlFor="cat-code">Short Code</FieldLabel>
                  <Input
                    id="cat-code"
                    placeholder="e.g. HSC_SCI"
                    className={MODAL_INPUT_CLASS}
                    aria-invalid={
                      Boolean(categoryForm.formState.errors.code) || undefined
                    }
                    {...categoryForm.register("code")}
                  />
                  <FieldError errors={[categoryForm.formState.errors.code]} />
                </Field>
                <Field
                  data-invalid={
                    Boolean(categoryForm.formState.errors.order) || undefined
                  }
                >
                  <FieldLabel htmlFor="cat-order">Display Order</FieldLabel>
                  <Input
                    id="cat-order"
                    type="number"
                    className={MODAL_INPUT_CLASS}
                    aria-invalid={
                      Boolean(categoryForm.formState.errors.order) || undefined
                    }
                    {...categoryForm.register("order")}
                  />
                  <FieldError errors={[categoryForm.formState.errors.order]} />
                </Field>
              </div>
              <Field
                data-invalid={
                  Boolean(categoryForm.formState.errors.brandColor) || undefined
                }
              >
                <FieldLabel htmlFor="cat-brand-color">
                  Category Brand Color
                </FieldLabel>
                <Controller
                  control={categoryForm.control}
                  name="brandColor"
                  render={({ field }) => {
                    const currentColor = field.value || DEFAULT_BRAND_COLOR
                    const preview = buildBrandColorTokens(currentColor, "light")
                    return (
                      <div className="flex flex-col gap-3 rounded-2xl bg-muted/45 p-3.5">
                        <div className="flex flex-wrap items-center gap-2">
                          {BRAND_COLOR_PRESETS.map((preset) => {
                            const selected =
                              normalizeHexColor(currentColor) === preset.hex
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
                                onClick={() => field.onChange(preset.hex)}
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
                                  <Check
                                    className="size-3.5"
                                    aria-hidden="true"
                                  />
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
                            value={normalizeHexColor(currentColor)}
                            onChange={(e) => field.onChange(e.target.value)}
                            className="h-11 w-12 shrink-0 cursor-pointer rounded-md border border-border bg-surface-elevated p-1"
                          />
                          <Input
                            id="cat-brand-color"
                            value={field.value}
                            onChange={field.onChange}
                            onBlur={field.onBlur}
                            placeholder={DEFAULT_BRAND_COLOR}
                            aria-invalid={
                              Boolean(
                                categoryForm.formState.errors.brandColor
                              ) || undefined
                            }
                            className="h-11 rounded-md font-mono text-sm font-semibold sm:text-base"
                          />
                        </div>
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
                                iconKey={
                                  watchedCatBrandIcon || DEFAULT_BRAND_ICON
                                }
                                className="size-3.5"
                              />
                              {(watchedCatName ?? "").trim() ||
                                "Category Preview"}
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
                      </div>
                    )
                  }}
                />
                <FieldError
                  errors={[categoryForm.formState.errors.brandColor]}
                />
              </Field>
              <Field>
                <FieldLabel>Category Brand Icon</FieldLabel>
                <Controller
                  control={categoryForm.control}
                  name="brandIcon"
                  render={({ field }) => {
                    const normalizedColor = normalizeHexColor(
                      watchedCatBrandColor || DEFAULT_BRAND_COLOR,
                      DEFAULT_BRAND_COLOR
                    )
                    const selectedTokens = buildBrandColorTokens(
                      normalizedColor,
                      "light"
                    )
                    return (
                      <div className="grid grid-cols-5 gap-2 rounded-2xl bg-muted/45 p-2.5">
                        {CATEGORY_ICON_OPTIONS.map((opt) => {
                          const IconComp = opt.icon
                          const selected =
                            normalizeBrandIcon(field.value) === opt.key
                          return (
                            <button
                              key={opt.key}
                              type="button"
                              title={opt.label}
                              aria-label={opt.label}
                              onClick={() => field.onChange(opt.key)}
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
                    )
                  }}
                />
              </Field>
              <Field
                data-invalid={
                  Boolean(categoryForm.formState.errors.description) ||
                  undefined
                }
              >
                <FieldLabel htmlFor="cat-desc">Description</FieldLabel>
                <Textarea
                  id="cat-desc"
                  placeholder="Short description shown to students"
                  rows={2}
                  className={MODAL_TEXTAREA_CLASS}
                  aria-invalid={
                    Boolean(categoryForm.formState.errors.description) ||
                    undefined
                  }
                  {...categoryForm.register("description")}
                />
                <FieldError
                  errors={[categoryForm.formState.errors.description]}
                />
              </Field>
            </FieldGroup>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className={MODAL_BTN_CLASS}
                onClick={() => setCatDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                className={MODAL_BTN_CLASS}
                disabled={busy || categoryForm.formState.isSubmitting}
              >
                {editingCat ? "Save Changes" : "Create Category"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* 2. Create Subject Dialog */}
      <Dialog open={subjectDialogOpen} onOpenChange={setSubjectDialogOpen}>
        <DialogContent className="max-h-11/12 overflow-y-auto rounded-[20px] sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-display text-xl font-extrabold tracking-tight sm:text-2xl">
              Add New Subject
            </DialogTitle>
          </DialogHeader>
          <form
            onSubmit={subjectForm.handleSubmit(createSubject)}
            noValidate
            className="flex flex-col gap-4"
          >
            <FieldGroup className="gap-3.5">
              <Field
                className="gap-2"
                data-invalid={
                  Boolean(subjectForm.formState.errors.name) || undefined
                }
              >
                <FieldLabel htmlFor="sub-name">Subject Name</FieldLabel>
                <Input
                  id="sub-name"
                  placeholder="e.g. উচ্চতর গণিত (Higher Math)"
                  className={MODAL_INPUT_CLASS}
                  aria-invalid={
                    Boolean(subjectForm.formState.errors.name) || undefined
                  }
                  {...subjectForm.register("name")}
                />
                <FieldError errors={[subjectForm.formState.errors.name]} />
              </Field>
            </FieldGroup>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className={MODAL_BTN_CLASS}
                onClick={() => setSubjectDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                className={MODAL_BTN_CLASS}
                disabled={busy || subjectForm.formState.isSubmitting}
              >
                Create Subject
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* 3. Create Topic Dialog */}
      <Dialog open={topicDialogOpen} onOpenChange={setTopicDialogOpen}>
        <DialogContent className="max-h-11/12 overflow-y-auto rounded-[20px] sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-display text-xl font-extrabold tracking-tight sm:text-2xl">
              Add Topic / Chapter
            </DialogTitle>
          </DialogHeader>
          <form
            onSubmit={topicForm.handleSubmit(createTopic)}
            noValidate
            className="flex flex-col gap-4"
          >
            <FieldGroup className="gap-3.5">
              <Field
                data-invalid={
                  Boolean(topicForm.formState.errors.subjectId) || undefined
                }
              >
                <FieldLabel htmlFor="admin-control-0">
                  Parent Subject
                </FieldLabel>
                <Controller
                  control={topicForm.control}
                  name="subjectId"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger
                        id="admin-control-0"
                        className={MODAL_SELECT_CLASS}
                        aria-invalid={
                          Boolean(topicForm.formState.errors.subjectId) ||
                          undefined
                        }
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
                  )}
                />
                <FieldError errors={[topicForm.formState.errors.subjectId]} />
              </Field>
              <Field
                data-invalid={
                  Boolean(topicForm.formState.errors.name) || undefined
                }
              >
                <FieldLabel htmlFor="top-name">Chapter Name</FieldLabel>
                <Input
                  id="top-name"
                  placeholder="e.g. জৈব রসায়ন (Organic Chemistry)"
                  className={MODAL_INPUT_CLASS}
                  aria-invalid={
                    Boolean(topicForm.formState.errors.name) || undefined
                  }
                  {...topicForm.register("name")}
                />
                <FieldError errors={[topicForm.formState.errors.name]} />
              </Field>
              <Field
                data-invalid={
                  Boolean(topicForm.formState.errors.description) || undefined
                }
              >
                <FieldLabel htmlFor="top-desc">Description</FieldLabel>
                <Textarea
                  id="top-desc"
                  rows={2}
                  className={MODAL_TEXTAREA_CLASS}
                  aria-invalid={
                    Boolean(topicForm.formState.errors.description) || undefined
                  }
                  {...topicForm.register("description")}
                />
                <FieldError errors={[topicForm.formState.errors.description]} />
              </Field>
            </FieldGroup>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className={MODAL_BTN_CLASS}
                onClick={() => setTopicDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                className={MODAL_BTN_CLASS}
                disabled={busy || topicForm.formState.isSubmitting}
              >
                Create Topic
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* 4. Create Question Dialog */}
      <Dialog open={questionDialogOpen} onOpenChange={setQuestionDialogOpen}>
        <DialogContent className="flex max-h-11/12 flex-col overflow-hidden rounded-[20px] sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle className="font-display text-xl font-extrabold tracking-tight sm:text-2xl">
              Author Reusable MCQ Question
            </DialogTitle>
            <DialogDescription className="text-sm font-semibold sm:text-base">
              Published questions are immediately reusable across Quick
              Practice, Question Bank sets, Live Exams, and Spaced Review.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={questionForm.handleSubmit(createQuestion)}
            noValidate
            className="flex min-h-0 flex-1 flex-col gap-4 overflow-hidden"
          >
            <div className="min-h-0 flex-1 overflow-y-auto pr-1">
              <FieldGroup className="gap-3.5">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Field
                    data-invalid={
                      Boolean(questionForm.formState.errors.topicId) ||
                      undefined
                    }
                  >
                    <FieldLabel htmlFor="admin-control-1">
                      Topic / Chapter
                    </FieldLabel>
                    <Controller
                      control={questionForm.control}
                      name="topicId"
                      render={({ field }) => (
                        <Select
                          value={field.value}
                          onValueChange={field.onChange}
                        >
                          <SelectTrigger
                            id="admin-control-1"
                            className={MODAL_SELECT_CLASS}
                            aria-invalid={
                              Boolean(questionForm.formState.errors.topicId) ||
                              undefined
                            }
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
                      )}
                    />
                    <FieldError
                      errors={[questionForm.formState.errors.topicId]}
                    />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="admin-control-2">
                      Difficulty (1–5)
                    </FieldLabel>
                    <Controller
                      control={questionForm.control}
                      name="difficulty"
                      render={({ field }) => (
                        <Select
                          value={field.value}
                          onValueChange={field.onChange}
                        >
                          <SelectTrigger
                            id="admin-control-2"
                            className={MODAL_SELECT_CLASS}
                          >
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectGroup>
                              {(["1", "2", "3", "4", "5"] as const).map((d) => (
                                <SelectItem key={d} value={d}>
                                  Level {d}
                                </SelectItem>
                              ))}
                            </SelectGroup>
                          </SelectContent>
                        </Select>
                      )}
                    />
                  </Field>
                </div>

                <Field
                  data-invalid={
                    Boolean(questionForm.formState.errors.statement) ||
                    undefined
                  }
                >
                  <FieldLabel htmlFor="q-stmt">Question Statement</FieldLabel>
                  <Textarea
                    id="q-stmt"
                    placeholder="Write the MCQ statement in Bangla or English..."
                    rows={3}
                    className={MODAL_TEXTAREA_CLASS}
                    aria-invalid={
                      Boolean(questionForm.formState.errors.statement) ||
                      undefined
                    }
                    {...questionForm.register("statement")}
                  />
                  <FieldError
                    errors={[questionForm.formState.errors.statement]}
                  />
                </Field>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Field
                    data-invalid={
                      Boolean(questionForm.formState.errors.optA) || undefined
                    }
                  >
                    <FieldLabel htmlFor="q-a">Option A</FieldLabel>
                    <Input
                      id="q-a"
                      className={MODAL_INPUT_CLASS}
                      aria-invalid={
                        Boolean(questionForm.formState.errors.optA) || undefined
                      }
                      {...questionForm.register("optA")}
                    />
                    <FieldError errors={[questionForm.formState.errors.optA]} />
                  </Field>
                  <Field
                    data-invalid={
                      Boolean(questionForm.formState.errors.optB) || undefined
                    }
                  >
                    <FieldLabel htmlFor="q-b">Option B</FieldLabel>
                    <Input
                      id="q-b"
                      className={MODAL_INPUT_CLASS}
                      aria-invalid={
                        Boolean(questionForm.formState.errors.optB) || undefined
                      }
                      {...questionForm.register("optB")}
                    />
                    <FieldError errors={[questionForm.formState.errors.optB]} />
                  </Field>
                  <Field
                    data-invalid={
                      Boolean(questionForm.formState.errors.optC) || undefined
                    }
                  >
                    <FieldLabel htmlFor="q-c">Option C</FieldLabel>
                    <Input
                      id="q-c"
                      className={MODAL_INPUT_CLASS}
                      aria-invalid={
                        Boolean(questionForm.formState.errors.optC) || undefined
                      }
                      {...questionForm.register("optC")}
                    />
                    <FieldError errors={[questionForm.formState.errors.optC]} />
                  </Field>
                  <Field
                    data-invalid={
                      Boolean(questionForm.formState.errors.optD) || undefined
                    }
                  >
                    <FieldLabel htmlFor="q-d">Option D</FieldLabel>
                    <Input
                      id="q-d"
                      className={MODAL_INPUT_CLASS}
                      aria-invalid={
                        Boolean(questionForm.formState.errors.optD) || undefined
                      }
                      {...questionForm.register("optD")}
                    />
                    <FieldError errors={[questionForm.formState.errors.optD]} />
                  </Field>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Field>
                    <FieldLabel htmlFor="admin-control-3">
                      Correct Option
                    </FieldLabel>
                    <Controller
                      control={questionForm.control}
                      name="correctOption"
                      render={({ field }) => (
                        <Select
                          value={field.value}
                          onValueChange={field.onChange}
                        >
                          <SelectTrigger
                            id="admin-control-3"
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
                      )}
                    />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="q-src">
                      Exam Source Tags (comma-separated)
                    </FieldLabel>
                    <Input
                      id="q-src"
                      placeholder="46th BCS, Dental 2024-25"
                      className={MODAL_INPUT_CLASS}
                      {...questionForm.register("sources")}
                    />
                  </Field>
                </div>

                <Field>
                  <FieldLabel htmlFor="q-exp">Detailed Explanation</FieldLabel>
                  <Textarea
                    id="q-exp"
                    rows={2}
                    className={MODAL_TEXTAREA_CLASS}
                    {...questionForm.register("explanation")}
                  />
                </Field>

                <Controller
                  control={questionForm.control}
                  name="publishImmediately"
                  render={({ field }) => (
                    <Label
                      htmlFor="q-publish-now"
                      className="flex cursor-pointer items-center gap-2.5 text-sm font-semibold text-foreground"
                    >
                      <Checkbox
                        id="q-publish-now"
                        checked={field.value}
                        onCheckedChange={(v) => field.onChange(v === true)}
                      />
                      Publish immediately
                    </Label>
                  )}
                />
              </FieldGroup>
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className={MODAL_BTN_CLASS}
                onClick={() => setQuestionDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                className={MODAL_BTN_CLASS}
                disabled={busy || questionForm.formState.isSubmitting}
              >
                Save Question
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* 5. Create Nested Question Bank Folder Dialog */}
      <Dialog open={folderDialogOpen} onOpenChange={setFolderDialogOpen}>
        <DialogContent className="max-h-11/12 overflow-y-auto rounded-[20px] sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-display text-xl font-extrabold tracking-tight sm:text-2xl">
              Create Question Bank Folder
            </DialogTitle>
          </DialogHeader>
          <form
            onSubmit={folderForm.handleSubmit(createQbFolder)}
            noValidate
            className="flex flex-col gap-4"
          >
            <FieldGroup className="gap-3.5">
              <Field
                data-invalid={
                  Boolean(folderForm.formState.errors.categoryId) || undefined
                }
              >
                <FieldLabel htmlFor="admin-control-4">Category</FieldLabel>
                <Controller
                  control={folderForm.control}
                  name="categoryId"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger
                        id="admin-control-4"
                        className={MODAL_SELECT_CLASS}
                        aria-invalid={
                          Boolean(folderForm.formState.errors.categoryId) ||
                          undefined
                        }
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
                  )}
                />
                <FieldError errors={[folderForm.formState.errors.categoryId]} />
              </Field>
              <Field>
                <FieldLabel htmlFor="admin-control-5">
                  Parent Folder (Optional)
                </FieldLabel>
                <Controller
                  control={folderForm.control}
                  name="parentId"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger
                        id="admin-control-5"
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
                  )}
                />
              </Field>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <Field
                  className="sm:col-span-2"
                  data-invalid={
                    Boolean(folderForm.formState.errors.name) || undefined
                  }
                >
                  <FieldLabel htmlFor="f-name">Folder Name</FieldLabel>
                  <Input
                    id="f-name"
                    placeholder="e.g. AFMC Question Bank"
                    className={MODAL_INPUT_CLASS}
                    aria-invalid={
                      Boolean(folderForm.formState.errors.name) || undefined
                    }
                    {...folderForm.register("name")}
                  />
                  <FieldError errors={[folderForm.formState.errors.name]} />
                </Field>
                <Field
                  data-invalid={
                    Boolean(folderForm.formState.errors.shortCode) || undefined
                  }
                >
                  <FieldLabel htmlFor="f-code">Short Code</FieldLabel>
                  <Input
                    id="f-code"
                    placeholder="AFMC"
                    className={MODAL_INPUT_CLASS}
                    aria-invalid={
                      Boolean(folderForm.formState.errors.shortCode) ||
                      undefined
                    }
                    {...folderForm.register("shortCode")}
                  />
                  <FieldError
                    errors={[folderForm.formState.errors.shortCode]}
                  />
                </Field>
              </div>
              <Field
                data-invalid={
                  Boolean(folderForm.formState.errors.subtitle) || undefined
                }
              >
                <FieldLabel htmlFor="f-sub">Subtitle</FieldLabel>
                <Input
                  id="f-sub"
                  placeholder="Armed Forces Medical College past papers"
                  className={MODAL_INPUT_CLASS}
                  aria-invalid={
                    Boolean(folderForm.formState.errors.subtitle) || undefined
                  }
                  {...folderForm.register("subtitle")}
                />
                <FieldError errors={[folderForm.formState.errors.subtitle]} />
              </Field>
            </FieldGroup>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className={MODAL_BTN_CLASS}
                onClick={() => setFolderDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                className={MODAL_BTN_CLASS}
                disabled={busy || folderForm.formState.isSubmitting}
              >
                Create Folder
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* 6. Create Reusable Question Bank Test Set Dialog */}
      <Dialog open={paperDialogOpen} onOpenChange={setPaperDialogOpen}>
        <DialogContent className="flex max-h-11/12 flex-col overflow-hidden rounded-[20px] sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="font-display text-xl font-extrabold tracking-tight sm:text-2xl">
              Create Reusable Practice Test Set
            </DialogTitle>
          </DialogHeader>
          <form
            onSubmit={paperForm.handleSubmit(createQbPaper)}
            noValidate
            className="flex min-h-0 flex-1 flex-col gap-4 overflow-hidden"
          >
            <div className="min-h-0 flex-1 overflow-y-auto pr-1">
              <FieldGroup className="gap-3.5">
                <Field
                  data-invalid={
                    Boolean(paperForm.formState.errors.folderId) || undefined
                  }
                >
                  <FieldLabel htmlFor="admin-control-6">
                    Target Folder
                  </FieldLabel>
                  <Controller
                    control={paperForm.control}
                    name="folderId"
                    render={({ field }) => (
                      <Select
                        value={field.value}
                        onValueChange={field.onChange}
                      >
                        <SelectTrigger
                          id="admin-control-6"
                          className={MODAL_SELECT_CLASS}
                          aria-invalid={
                            Boolean(paperForm.formState.errors.folderId) ||
                            undefined
                          }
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
                    )}
                  />
                  <FieldError errors={[paperForm.formState.errors.folderId]} />
                </Field>
                <Field
                  data-invalid={
                    Boolean(paperForm.formState.errors.title) || undefined
                  }
                >
                  <FieldLabel htmlFor="p-title">Test Set Title</FieldLabel>
                  <Input
                    id="p-title"
                    placeholder="e.g. Dental 2025-26"
                    className={MODAL_INPUT_CLASS}
                    aria-invalid={
                      Boolean(paperForm.formState.errors.title) || undefined
                    }
                    {...paperForm.register("title")}
                  />
                  <FieldError errors={[paperForm.formState.errors.title]} />
                </Field>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <Field>
                    <FieldLabel htmlFor="p-unit">Unit</FieldLabel>
                    <Input
                      id="p-unit"
                      className={MODAL_INPUT_CLASS}
                      {...paperForm.register("unitCode")}
                    />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="p-year">Year</FieldLabel>
                    <Input
                      id="p-year"
                      className={MODAL_INPUT_CLASS}
                      {...paperForm.register("year")}
                    />
                  </Field>
                  <Field
                    data-invalid={
                      Boolean(paperForm.formState.errors.durationMin) ||
                      undefined
                    }
                  >
                    <FieldLabel htmlFor="p-dur">Minutes</FieldLabel>
                    <Input
                      id="p-dur"
                      type="number"
                      className={MODAL_INPUT_CLASS}
                      aria-invalid={
                        Boolean(paperForm.formState.errors.durationMin) ||
                        undefined
                      }
                      {...paperForm.register("durationMin")}
                    />
                    <FieldError
                      errors={[paperForm.formState.errors.durationMin]}
                    />
                  </Field>
                  <Field
                    data-invalid={
                      Boolean(paperForm.formState.errors.negativeMarkCenti) ||
                      undefined
                    }
                  >
                    <FieldLabel htmlFor="p-neg">Neg (Centi)</FieldLabel>
                    <Input
                      id="p-neg"
                      type="number"
                      className={MODAL_INPUT_CLASS}
                      aria-invalid={
                        Boolean(paperForm.formState.errors.negativeMarkCenti) ||
                        undefined
                      }
                      {...paperForm.register("negativeMarkCenti")}
                    />
                    <FieldError
                      errors={[paperForm.formState.errors.negativeMarkCenti]}
                    />
                  </Field>
                </div>
                <Controller
                  control={paperForm.control}
                  name="questionIds"
                  render={({ field }) => (
                    <QuestionPickerField
                      label="Select Questions"
                      questions={publishedQuestions}
                      selectedIds={field.value}
                      onChange={field.onChange}
                    />
                  )}
                />
              </FieldGroup>
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className={MODAL_BTN_CLASS}
                onClick={() => setPaperDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                className={MODAL_BTN_CLASS}
                disabled={busy || paperForm.formState.isSubmitting}
              >
                Create Test Set
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* 7. Create Live / Upcoming Exam Dialog */}
      <Dialog open={examDialogOpen} onOpenChange={setExamDialogOpen}>
        <DialogContent className="flex max-h-11/12 flex-col overflow-hidden rounded-[20px] sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="font-display text-xl font-extrabold tracking-tight sm:text-2xl">
              Create Live or Scheduled Exam
            </DialogTitle>
            <DialogDescription className="text-sm font-semibold sm:text-base">
              Leave Start Time empty to go live immediately, or pick a future
              time to publish under Upcoming Exams.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={examForm.handleSubmit(createLiveExam)}
            noValidate
            className="flex min-h-0 flex-1 flex-col gap-4 overflow-hidden"
          >
            <div className="min-h-0 flex-1 overflow-y-auto pr-1">
              <FieldGroup className="gap-3.5">
                <Field
                  data-invalid={
                    Boolean(examForm.formState.errors.title) || undefined
                  }
                >
                  <FieldLabel htmlFor="ex-title">Exam Title</FieldLabel>
                  <Input
                    id="ex-title"
                    placeholder="e.g. ৪৮তম বিসিএস গ্র্যান্ড লাইভ টেস্ট #০৩"
                    className={MODAL_INPUT_CLASS}
                    aria-invalid={
                      Boolean(examForm.formState.errors.title) || undefined
                    }
                    {...examForm.register("title")}
                  />
                  <FieldError errors={[examForm.formState.errors.title]} />
                </Field>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Field
                    data-invalid={
                      Boolean(examForm.formState.errors.categoryId) || undefined
                    }
                  >
                    <FieldLabel htmlFor="admin-control-7">Category</FieldLabel>
                    <Controller
                      control={examForm.control}
                      name="categoryId"
                      render={({ field }) => (
                        <Select
                          value={field.value}
                          onValueChange={field.onChange}
                        >
                          <SelectTrigger
                            id="admin-control-7"
                            className={MODAL_SELECT_CLASS}
                            aria-invalid={
                              Boolean(examForm.formState.errors.categoryId) ||
                              undefined
                            }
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
                      )}
                    />
                    <FieldError
                      errors={[examForm.formState.errors.categoryId]}
                    />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="admin-control-8">Exam Type</FieldLabel>
                    <Controller
                      control={examForm.control}
                      name="type"
                      render={({ field }) => (
                        <Select
                          value={field.value}
                          onValueChange={field.onChange}
                        >
                          <SelectTrigger
                            id="admin-control-8"
                            className={MODAL_SELECT_CLASS}
                          >
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectGroup>
                              <SelectItem value="LIVE_MODEL_TEST">
                                Live Model Test
                              </SelectItem>
                              <SelectItem value="PRACTICE">
                                Practice Exam
                              </SelectItem>
                            </SelectGroup>
                          </SelectContent>
                        </Select>
                      )}
                    />
                  </Field>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                  <Field
                    className="sm:col-span-3"
                    data-invalid={
                      Boolean(examForm.formState.errors.durationMin) ||
                      undefined
                    }
                  >
                    <FieldLabel htmlFor="ex-dur">Duration (min)</FieldLabel>
                    <Input
                      id="ex-dur"
                      type="number"
                      className={MODAL_INPUT_CLASS}
                      aria-invalid={
                        Boolean(examForm.formState.errors.durationMin) ||
                        undefined
                      }
                      {...examForm.register("durationMin")}
                    />
                    <FieldError
                      errors={[examForm.formState.errors.durationMin]}
                    />
                  </Field>
                  <Field
                    className="sm:col-span-3"
                    data-invalid={
                      Boolean(examForm.formState.errors.negativeMarkCenti) ||
                      undefined
                    }
                  >
                    <FieldLabel htmlFor="ex-neg">Neg (Centi)</FieldLabel>
                    <Input
                      id="ex-neg"
                      type="number"
                      className={MODAL_INPUT_CLASS}
                      aria-invalid={
                        Boolean(examForm.formState.errors.negativeMarkCenti) ||
                        undefined
                      }
                      {...examForm.register("negativeMarkCenti")}
                    />
                    <FieldError
                      errors={[examForm.formState.errors.negativeMarkCenti]}
                    />
                  </Field>
                  <Field className="sm:col-span-6">
                    <FieldLabel htmlFor="ex-start">
                      Schedule Start (Optional)
                    </FieldLabel>
                    <Controller
                      control={examForm.control}
                      name="startsAt"
                      render={({ field }) => (
                        <DateTimePicker
                          id="ex-start"
                          value={field.value ?? ""}
                          onChange={field.onChange}
                          placeholder="Select start date & time"
                          className={MODAL_INPUT_CLASS}
                        />
                      )}
                    />
                  </Field>
                  <Field className="sm:col-span-6">
                    <FieldLabel htmlFor="ex-end">
                      Close &amp; Publish Result Time (Anti-Leak)
                    </FieldLabel>
                    <Controller
                      control={examForm.control}
                      name="endsAt"
                      render={({ field }) => (
                        <DateTimePicker
                          id="ex-end"
                          value={field.value ?? ""}
                          onChange={field.onChange}
                          placeholder="Select close & publish time"
                          className={MODAL_INPUT_CLASS}
                        />
                      )}
                    />
                  </Field>
                </div>
                {/* Study Material & Pre-Exam YouTube Video Lesson (Optional) */}
                <div className="flex flex-col gap-3 rounded-2xl bg-muted/45 p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <BookOpen
                        className="size-4 text-accent-text"
                        aria-hidden="true"
                      />
                      <span className="text-sm font-extrabold text-foreground">
                        Study Material &amp; Pre-Exam Video (Optional)
                      </span>
                    </div>
                    {extractYouTubeVideoId(watchedExamYoutubeUrl ?? "") && (
                      <Badge
                        variant="success"
                        className="rounded-full text-[11px] font-bold"
                      >
                        Valid YouTube ID
                      </Badge>
                    )}
                  </div>

                  <Field>
                    <FieldLabel htmlFor="ex-subject-pick">
                      Link Study Material Subject (shows Study Material link on
                      Exam card)
                    </FieldLabel>
                    <Controller
                      control={examForm.control}
                      name="subjectId"
                      render={({ field }) => (
                        <Select
                          value={field.value}
                          onValueChange={field.onChange}
                        >
                          <SelectTrigger
                            id="ex-subject-pick"
                            className={MODAL_SELECT_CLASS}
                          >
                            <SelectValue placeholder="No linked subject" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectGroup>
                              <SelectItem value="NONE">
                                No linked subject
                              </SelectItem>
                              {subjects.map((s) => (
                                <SelectItem key={s.id} value={s.id}>
                                  {s.name}
                                </SelectItem>
                              ))}
                            </SelectGroup>
                          </SelectContent>
                        </Select>
                      )}
                    />
                  </Field>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <Field
                      data-invalid={
                        Boolean(examForm.formState.errors.youtubeUrl) ||
                        undefined
                      }
                    >
                      <FieldLabel htmlFor="ex-yt-url">
                        Paste YouTube URL or Video ID
                      </FieldLabel>
                      <Input
                        id="ex-yt-url"
                        placeholder="https://www.youtube.com/watch?v=..."
                        className={MODAL_INPUT_CLASS}
                        aria-invalid={
                          Boolean(examForm.formState.errors.youtubeUrl) ||
                          undefined
                        }
                        {...examForm.register("youtubeUrl")}
                      />
                      <FieldError
                        errors={[examForm.formState.errors.youtubeUrl]}
                      />
                    </Field>
                    <Field>
                      <FieldLabel htmlFor="ex-yt-pick">
                        Or Pick Curriculum Lesson
                      </FieldLabel>
                      <Controller
                        control={examForm.control}
                        name="videoLessonId"
                        render={({ field }) => (
                          <Select
                            value={field.value}
                            onValueChange={(v) => {
                              field.onChange(v)
                              if (v !== "NONE") {
                                examForm.setValue("youtubeUrl", "")
                              }
                            }}
                          >
                            <SelectTrigger
                              id="ex-yt-pick"
                              className={MODAL_SELECT_CLASS}
                            >
                              <SelectValue placeholder="None" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectGroup>
                                <SelectItem value="NONE">
                                  No existing video
                                </SelectItem>
                                {videos.map((v) => (
                                  <SelectItem key={v.id} value={v.id}>
                                    {v.title}
                                  </SelectItem>
                                ))}
                              </SelectGroup>
                            </SelectContent>
                          </Select>
                        )}
                      />
                    </Field>
                  </div>

                  {((watchedExamYoutubeUrl ?? "").trim() ||
                    watchedExamVideoLessonId !== "NONE") && (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                      <Field className="sm:col-span-6">
                        <FieldLabel htmlFor="ex-yt-title">
                          Lesson Title (Optional)
                        </FieldLabel>
                        <Input
                          id="ex-yt-title"
                          placeholder="Auto-fills from Exam Title if blank"
                          className={MODAL_INPUT_CLASS}
                          {...examForm.register("videoTitle")}
                        />
                      </Field>
                      <Field className="sm:col-span-3">
                        <FieldLabel htmlFor="ex-yt-pct">Min Watch %</FieldLabel>
                        <Controller
                          control={examForm.control}
                          name="minVideoWatchPercent"
                          render={({ field }) => (
                            <Select
                              value={field.value}
                              onValueChange={field.onChange}
                            >
                              <SelectTrigger
                                id="ex-yt-pct"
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
                          )}
                        />
                      </Field>
                      <div className="flex items-end sm:col-span-3">
                        <Controller
                          control={examForm.control}
                          name="requireVideoBeforeExam"
                          render={({ field }) => (
                            <Label className="flex h-11 w-full cursor-pointer items-center gap-2 rounded-md border border-border bg-surface-elevated px-3 text-sm font-extrabold">
                              <Checkbox
                                checked={field.value}
                                onCheckedChange={(checked) =>
                                  field.onChange(Boolean(checked))
                                }
                              />
                              <span>Required Gate</span>
                            </Label>
                          )}
                        />
                      </div>
                    </div>
                  )}
                </div>

                <Controller
                  control={examForm.control}
                  name="questionIds"
                  render={({ field }) => (
                    <QuestionPickerField
                      label="Questions"
                      questions={publishedQuestions}
                      selectedIds={field.value}
                      onChange={field.onChange}
                    />
                  )}
                />
              </FieldGroup>
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className={MODAL_BTN_CLASS}
                onClick={() => setExamDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                className={MODAL_BTN_CLASS}
                disabled={busy || examForm.formState.isSubmitting}
              >
                Publish Exam
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* 8. Configure Study Material & Pre-Exam YouTube Video for an Existing Exam */}
      <Dialog
        open={videoGateExam !== null}
        onOpenChange={(open) => {
          if (!open) setVideoGateExam(null)
        }}
      >
        <DialogContent className="rounded-[20px] sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-display text-xl font-extrabold tracking-tight sm:text-2xl">
              Exam Study Material &amp; Video
            </DialogTitle>
            <DialogDescription className="text-sm font-semibold sm:text-base">
              {videoGateExam?.title} — Link a study material subject and/or
              YouTube video class directly to this exam card.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={videoGateForm.handleSubmit(saveExamVideoGate)}
            noValidate
            className="flex flex-col gap-4"
          >
            <FieldGroup className="gap-3.5">
              <Field>
                <FieldLabel htmlFor="gate-subject-pick">
                  Study Material Subject (Optional)
                </FieldLabel>
                <Controller
                  control={videoGateForm.control}
                  name="subjectId"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger
                        id="gate-subject-pick"
                        className={MODAL_SELECT_CLASS}
                      >
                        <SelectValue placeholder="Choose study material subject" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          <SelectItem value="NONE">
                            No linked subject
                          </SelectItem>
                          {subjects.map((s) => (
                            <SelectItem key={s.id} value={s.id}>
                              {s.name}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  )}
                />
              </Field>
              <Field
                data-invalid={
                  Boolean(videoGateForm.formState.errors.youtubeUrl) ||
                  undefined
                }
              >
                <FieldLabel htmlFor="gate-yt-url">
                  YouTube Video URL or ID (Optional)
                </FieldLabel>
                <Input
                  id="gate-yt-url"
                  placeholder="https://www.youtube.com/watch?v=..."
                  className={MODAL_INPUT_CLASS}
                  aria-invalid={
                    Boolean(videoGateForm.formState.errors.youtubeUrl) ||
                    undefined
                  }
                  {...videoGateForm.register("youtubeUrl")}
                />
                <FieldError
                  errors={[videoGateForm.formState.errors.youtubeUrl]}
                />
              </Field>
              {extractYouTubeVideoId(watchedGateYoutubeUrl ?? "") && (
                <div className="flex items-center gap-3 rounded-2xl bg-muted/45 p-2.5">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={getYouTubeThumbnailUrl(
                      extractYouTubeVideoId(watchedGateYoutubeUrl ?? "")!,
                      "mqdefault"
                    )}
                    alt="YouTube lesson thumbnail preview"
                    className="h-14 w-24 shrink-0 rounded-sm border border-border object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <Badge
                      variant="success"
                      className="rounded-full text-[11px] font-bold"
                    >
                      YouTube ID:{" "}
                      {extractYouTubeVideoId(watchedGateYoutubeUrl ?? "")}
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
                <Controller
                  control={videoGateForm.control}
                  name="videoLessonId"
                  render={({ field }) => (
                    <Select
                      value={field.value}
                      onValueChange={(v) => {
                        field.onChange(v)
                        const match = videos.find((item) => item.id === v)
                        if (match) {
                          videoGateForm.setValue(
                            "youtubeUrl",
                            getYouTubeWatchUrl(match.youtubeVideoId),
                            { shouldValidate: true }
                          )
                          videoGateForm.setValue("videoTitle", match.title)
                        }
                      }}
                    >
                      <SelectTrigger
                        id="gate-yt-pick"
                        className={MODAL_SELECT_CLASS}
                      >
                        <SelectValue placeholder="Choose existing lesson" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          <SelectItem value="NONE">
                            Custom YouTube URL
                          </SelectItem>
                          {videos.map((v) => (
                            <SelectItem key={v.id} value={v.id}>
                              {v.title}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  )}
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="gate-yt-title">Lesson Title</FieldLabel>
                <Input
                  id="gate-yt-title"
                  placeholder="e.g. অধ্যায় ১ — সম্পূর্ণ ব্যাখ্যা ও শর্টকাট"
                  className={MODAL_INPUT_CLASS}
                  {...videoGateForm.register("videoTitle")}
                />
              </Field>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field>
                  <FieldLabel htmlFor="gate-yt-pct">
                    Minimum Watch Required
                  </FieldLabel>
                  <Controller
                    control={videoGateForm.control}
                    name="minVideoWatchPercent"
                    render={({ field }) => (
                      <Select
                        value={field.value}
                        onValueChange={field.onChange}
                      >
                        <SelectTrigger
                          id="gate-yt-pct"
                          className={MODAL_SELECT_CLASS}
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectGroup>
                            <SelectItem value="50">50% watched</SelectItem>
                            <SelectItem value="70">70% watched</SelectItem>
                            <SelectItem value="80">
                              80% watched (Default)
                            </SelectItem>
                            <SelectItem value="90">90% watched</SelectItem>
                            <SelectItem value="100">100% watched</SelectItem>
                          </SelectGroup>
                        </SelectContent>
                      </Select>
                    )}
                  />
                </Field>
                <div className="flex items-end">
                  <Controller
                    control={videoGateForm.control}
                    name="requireVideoBeforeExam"
                    render={({ field }) => (
                      <Label className="flex h-11 w-full cursor-pointer items-center gap-2 rounded-md border border-border bg-surface-elevated px-3 text-sm font-extrabold">
                        <Checkbox
                          checked={field.value}
                          onCheckedChange={(checked) =>
                            field.onChange(Boolean(checked))
                          }
                        />
                        <Lock
                          className="size-3.5 text-warning"
                          aria-hidden="true"
                        />
                        <span>Lock MCQ until watched</span>
                      </Label>
                    )}
                  />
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
                  disabled={busy || videoGateForm.formState.isSubmitting}
                  onClick={() => void removeExamVideoGate()}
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
                  type="submit"
                  size="sm"
                  className={MODAL_BTN_CLASS}
                  disabled={busy || videoGateForm.formState.isSubmitting}
                >
                  Save Study Material
                </Button>
              </div>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* 9. Add YouTube Video Lesson to Curriculum */}
      <Dialog open={videoDialogOpen} onOpenChange={setVideoDialogOpen}>
        <DialogContent className="rounded-[20px] sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-display text-xl font-extrabold tracking-tight sm:text-2xl">
              Add YouTube Video Lesson
            </DialogTitle>
            <DialogDescription className="text-sm font-semibold sm:text-base">
              Link a YouTube class to a curriculum chapter so students can watch
              it in Study Materials or before an MCQ exam.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={videoForm.handleSubmit(createCurriculumVideo)}
            noValidate
            className="flex flex-col gap-4"
          >
            <FieldGroup className="gap-3.5">
              <Field
                data-invalid={
                  Boolean(videoForm.formState.errors.youtubeUrl) || undefined
                }
              >
                <FieldLabel htmlFor="vid-yt-url">
                  YouTube URL or Video ID
                </FieldLabel>
                <Input
                  id="vid-yt-url"
                  placeholder="https://www.youtube.com/watch?v=..."
                  className={MODAL_INPUT_CLASS}
                  aria-invalid={
                    Boolean(videoForm.formState.errors.youtubeUrl) || undefined
                  }
                  {...videoForm.register("youtubeUrl")}
                />
                <FieldError errors={[videoForm.formState.errors.youtubeUrl]} />
              </Field>
              <Field
                data-invalid={
                  Boolean(videoForm.formState.errors.title) || undefined
                }
              >
                <FieldLabel htmlFor="vid-title">Video Lesson Title</FieldLabel>
                <Input
                  id="vid-title"
                  placeholder="e.g. বাংলাদেশের সংবিধান — পূর্ণাঙ্গ মাস্টারক্লাস"
                  className={MODAL_INPUT_CLASS}
                  aria-invalid={
                    Boolean(videoForm.formState.errors.title) || undefined
                  }
                  {...videoForm.register("title")}
                />
                <FieldError errors={[videoForm.formState.errors.title]} />
              </Field>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field>
                  <FieldLabel htmlFor="vid-topic">Chapter / Topic</FieldLabel>
                  <Controller
                    control={videoForm.control}
                    name="topicId"
                    render={({ field }) => (
                      <Select
                        value={field.value}
                        onValueChange={field.onChange}
                      >
                        <SelectTrigger
                          id="vid-topic"
                          className={MODAL_SELECT_CLASS}
                        >
                          <SelectValue placeholder="Optional topic" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectGroup>
                            <SelectItem value="NONE">
                              General (No topic)
                            </SelectItem>
                            {topics.map((t) => (
                              <SelectItem key={t.id} value={t.id}>
                                {t.name}
                              </SelectItem>
                            ))}
                          </SelectGroup>
                        </SelectContent>
                      </Select>
                    )}
                  />
                </Field>
                <Field
                  data-invalid={
                    Boolean(videoForm.formState.errors.durationMin) || undefined
                  }
                >
                  <FieldLabel htmlFor="vid-dur">Duration (Minutes)</FieldLabel>
                  <Input
                    id="vid-dur"
                    type="number"
                    min={1}
                    className={MODAL_INPUT_CLASS}
                    aria-invalid={
                      Boolean(videoForm.formState.errors.durationMin) ||
                      undefined
                    }
                    {...videoForm.register("durationMin")}
                  />
                  <FieldError
                    errors={[videoForm.formState.errors.durationMin]}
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
                type="submit"
                size="sm"
                className={MODAL_BTN_CLASS}
                disabled={busy || videoForm.formState.isSubmitting}
              >
                Save Video Lesson
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
