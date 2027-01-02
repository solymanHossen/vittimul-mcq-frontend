import "server-only"
import { randomUUID } from "node:crypto"
import type {
  Prisma,
  TargetTrack as PrismaTargetTrack,
} from "@/lib/generated/prisma/client"
import { prisma } from "@/lib/server/prisma"

const VALID_TARGET_TRACKS = new Set<string>([
  "BCS",
  "NTRCA",
  "BANK",
  "PRIMARY",
  "GENERAL",
])

function isTargetTrack(code: string): code is PrismaTargetTrack {
  return VALID_TARGET_TRACKS.has(code)
}
import { getPlatformState } from "@/lib/server/platform-store"
import { getHubState } from "@/lib/server/hub-store"
import { getDhakaDayKey, hubDb, isMemoryTestMode } from "@/lib/server/hub-db"
import {
  excludeReservedLiveExamQuestionsWhere,
  getActiveExamLockState,
} from "@/lib/server/review-helpers"
import { isLiveExamResultSealed } from "@/lib/live-exam-policy"
import type {
  CentralResultItem,
  Exam,
  ExamModeType,
  GlobalSearchResponse,
  KnowledgeEntryDto,
  KnowledgeEntryKind,
  OptionKey,
  QuestionCrowdStats,
  RoutineExamItem,
  StudyResourceDto,
  StudyResourceKind,
  SubjectMarkSheetRow,
  TodayAgendaSummary,
  WrongUnansweredItem,
} from "@/types/domain"

// ---------------------------------------------------------------------------
// Curated starter data (used seamlessly in memory test mode OR when new tables
// have not yet been seeded in MySQL so students always get rich content)
// ---------------------------------------------------------------------------

const DEFAULT_STUDY_RESOURCES: StudyResourceDto[] = [
  {
    id: "res_omr_200",
    title: "২০০ মার্কের অফিসিয়াল প্রিন্টেবল OMR শিট (BCS & Full Model Test)",
    description:
      "বিসিএস প্রিলিমিনারি ও ২০০ নম্বরের ফুল মডেল টেস্টের জন্য প্রিন্টযোগ্য A4 OMR উত্তরপত্র। OMR মোডে পরীক্ষা দিয়ে বাস্তব পরীক্ষার হলে বৃত্ত ভরাটের গতি বাড়ান।",
    kind: "OMR_SHEET",
    fileUrl: null,
    contentMd:
      "# ২০০ মার্কের OMR উত্তরপত্র গাইডলাইন\n\n- **মোট প্রশ্ন:** ২০০ টি (প্রতি কলামে ৫০ টি করে ৪টি কলাম)\n- **সময় বরাদ্দ:** In-App ১ ঘণ্টা ৩০ মিনিট | OMR মোড ১ ঘণ্টা ৪৫ মিনিট\n- **নেগেটিভ মার্কিং:** প্রতিটি ভুল উত্তরের জন্য ০.৫০ নম্বর কাটা যাবে\n- **প্রিন্ট সেটিংস:** A4 সাইজ, Scale 100%, Portrait মোডে প্রিন্ট করুন।",
    pageCount: 1,
    isFree: true,
    categoryId: null,
    categoryName: "All Categories",
    subjectId: null,
    subjectName: null,
    topicId: null,
    topicName: null,
    examId: null,
    examTitle: null,
    order: 1,
    createdAtMs: Date.UTC(2026, 11, 1),
  },
  {
    id: "res_bcs_syllabus",
    title: "বিসিএস প্রিলিমিনারি পূর্ণাঙ্গ ২০০ নম্বরের সিলেবাস ও নম্বর বণ্টন",
    description:
      "বাংলা (৩৫), ইংরেজি (৩৫), বাংলাদেশ বিষয়াবলি (৩০), আন্তর্জাতিক (২০), ভূগোল (১০), সাধারণ বিজ্ঞান (১৫), কম্পিউটার ও তথ্যপ্রযুক্তি (১৫), গাণিতিক যুক্তি (১৫), মানসিক দক্ষতা (১৫), নৈতিকতা ও সুশাসন (১০)।",
    kind: "SYLLABUS",
    fileUrl: null,
    contentMd:
      "# বিসিএস প্রিলিমিনারি পূর্ণাঙ্গ নম্বর বণ্টন (২০০ নম্বর)\n\n| বিষয় | নম্বর |\n|---|---|\n| বাংলা ভাষা ও সাহিত্য | ৩৫ |\n| ইংরেজি ভাষা ও সাহিত্য | ৩৫ |\n| বাংলাদেশ বিষয়াবলি | ৩০ |\n| আন্তর্জাতিক বিষয়াবলি | ২০ |\n| ভূগোল, পরিবেশ ও দুর্যোগ ব্যবস্থাপনা | ১০ |\n| সাধারণ বিজ্ঞান | ১৫ |\n| কম্পিউটার ও তথ্যপ্রযুক্তি | ১৫ |\n| গাণিতিক যুক্তি | ১৫ |\n| মানসিক দক্ষতা | ১৫ |\n| নৈতিকতা, মূল্যবোধ ও সুশাসন | ১০ |",
    pageCount: 4,
    isFree: true,
    categoryId: null,
    categoryName: "BCS",
    subjectId: null,
    subjectName: null,
    topicId: null,
    topicName: null,
    examId: null,
    examTitle: null,
    order: 2,
    createdAtMs: Date.UTC(2026, 11, 2),
  },
  {
    id: "res_const_sheet",
    title: "বাংলাদেশের সংবিধান: গুরুত্বপূর্ণ অনুচ্ছেদ ও ১৭টি সংশোধনী লেকচার শিট",
    description:
      "প্রিলি ও লিখিত পরীক্ষার জন্য অনুচ্ছেদ ১–১৫৩ এর হাই-ইল্ড সারাংশ, ৭/৭ক/৭খ তুলনা এবং সব সংশোধনীর শর্ট-নোট।",
    kind: "PDF_LECTURE",
    fileUrl: null,
    contentMd:
      "# সংবিধান হাই-ইল্ড শর্ট নোট\n\n- **অনুচ্ছেদ ৭:** সংবিধানের প্রাধান্য (প্রজাতন্ত্রের সকল ক্ষমতার মালিক জনগণ)\n- **অনুচ্ছেদ ৭ক:** অসাংবিধানিক পন্থায় সংবিধান বাতিল বা স্থগিতকরণের অপরাধ (১৫তম সংশোধনী)\n- **অনুচ্ছেদ ৭খ:** সংবিধানের মৌলিক বিধানাবলি সংশোধন অযোগ্যতা\n- **অনুচ্ছেদ ২৭–৪৪:** মৌলিক অধিকারসমূহ (রিট এখতিয়ার অনুচ্ছেদ ১০২)",
    pageCount: 12,
    isFree: true,
    categoryId: null,
    categoryName: "BCS",
    subjectId: null,
    subjectName: "Bangladesh Affairs",
    topicId: null,
    topicName: "Constitution of Bangladesh",
    examId: null,
    examTitle: null,
    order: 3,
    createdAtMs: Date.UTC(2026, 11, 3),
  },
  {
    id: "res_bank_formula",
    title: "ব্যাংক ও IBA ম্যাথ শর্টকাট ফর্মুলা ও ব্যাংকিং টার্মিনোলজি শিট",
    description:
      "Percentage, Profit-Loss, Compound Interest, Repo/Reverse Repo, CRR, SLR এবং বাংলাদেশ ব্যাংক মনিটারি পলিসির কুইক রিভিশন নোট।",
    kind: "STUDY_NOTE",
    fileUrl: null,
    contentMd:
      "# ব্যাংকিং ও ম্যাথ কুইক ফর্মুলা\n\n- **Effective % Change:** `a + b + (ab / 100)`\n- **Repo Rate:** যে সুদের হারে বাণিজ্যিক ব্যাংকগুলো বাংলাদেশ ব্যাংক থেকে স্বল্পমেয়াদি ঋণ নেয়।\n- **CRR (Cash Reserve Ratio):** মোট তলবি ও মেয়াদি দায়ের যে অংশ নগদ হিসেবে কেন্দ্রীয় ব্যাংকে জমা রাখতে হয়।",
    pageCount: 8,
    isFree: true,
    categoryId: null,
    categoryName: "BANK",
    subjectId: null,
    subjectName: "Banking, Economy & ICT",
    topicId: null,
    topicName: null,
    examId: null,
    examTitle: null,
    order: 4,
    createdAtMs: Date.UTC(2026, 11, 4),
  },
]

const DEFAULT_KNOWLEDGE_ENTRIES: KnowledgeEntryDto[] = [
  {
    id: "kn_dyn_bd_econ",
    kind: "DYNAMIC_INFO",
    title: "বাংলাদেশ অর্থনীতি ও জাতীয় সূচক (আপডেটেড ডাইনামিক প্যানেল)",
    summary:
      "মাথাপিছু আয়, জিডিপি প্রবৃদ্ধি, বৈদেশিক মুদ্রার রিজার্ভ এবং বাজেট সংক্রান্ত পরিবর্তনশীল তথ্যসমূহ।",
    content:
      "ডাইনামিক ইনফো প্যানেলে নিয়মিত পরিবর্তনশীল জাতীয় ও আন্তর্জাতিক ডেটা এক জায়গায় আপডেট রাখা হয়:\n\n• **স্বাধীনতা ও সংবিধান:** প্রজাতন্ত্রের সর্বোচ্চ আইন সংবিধান (কার্যকর ১৬ ডিসেম্বর ১৯৭২)\n• **প্রশাসনিক কাঠামো:** বিভাগ ৮টি, জেলা ৬৪টি, উপজেলা ৪৯৫টি, সিটি কর্পোরেশন ১২টি\n• **কেন্দ্রীয় ব্যাংক:** বাংলাদেশ ব্যাংক (প্রতিষ্ঠা ১৬ ডিসেম্বর ১৯৭১), মনিটারি পলিসি বছরে ২ বার ঘোষিত হয়।",
    categoryTag: "Bangladesh Economy",
    subjectId: null,
    subjectName: "Bangladesh Affairs",
    linkedQuestionId: null,
    linkedExamId: null,
    effectiveDateMs: Date.UTC(2026, 11, 28),
    verifiedAtMs: Date.UTC(2026, 11, 30),
    isPinned: true,
    createdAtMs: Date.UTC(2026, 11, 28),
  },
  {
    id: "kn_ca_weekly",
    kind: "CURRENT_AFFAIRS",
    title: "সাম্প্রতিক সমাচার — সাপ্তাহিক বুলেটিন (ডিসেম্বর ২০২৬)",
    summary:
      "বিগত সপ্তাহের জাতীয়, আন্তর্জাতিক, অর্থনীতি ও ক্রীড়াঙ্গনের বাছাইকৃত সাম্প্রতিক সাধারণ জ্ঞান।",
    content:
      "• **জাতীয়:** ডিজিটাল পাবলিক সার্ভিস ও শিক্ষা আধুনিকায়নে নতুন সমন্বিত রোডম্যাপ প্রকাশ।\n• **অর্থনীতি:** রেমিট্যান্স প্রবাহ ও রপ্তানি খাতে প্রবৃদ্ধির ধারা বজায় রয়েছে।\n• **আন্তর্জাতিক:** জলবায়ু অর্থায়ন ও টেকসই উন্নয়ন লক্ষ্যমাত্রা (SDG) বাস্তবায়নে বৈশ্বিক সম্মেলন অনুষ্ঠিত।\n• **পরীক্ষা টিপস:** প্রতি সপ্তাহের বুলেটিনের ওপর সাপ্তাহিক সাম্প্রতিক সমাচার লাইভ পরীক্ষায় অংশ নিন।",
    categoryTag: "Weekly Bulletin",
    subjectId: null,
    subjectName: "Bangladesh Affairs",
    linkedQuestionId: null,
    linkedExamId: null,
    effectiveDateMs: Date.UTC(2026, 11, 29),
    verifiedAtMs: Date.UTC(2026, 11, 29),
    isPinned: true,
    createdAtMs: Date.UTC(2026, 11, 29),
  },
  {
    id: "kn_encyc_janapad",
    kind: "ENCYCLOPEDIA",
    title: "তথ্যকল্পদ্রুম: প্রাচীন বাংলার জনপদসমূহের পূর্ণাঙ্গ তুলনামূলক ছক",
    summary:
      "পুণ্ড্র, বরেন্দ্র, সমতট, হরিকেল, বঙ্গ ও গৌড়—প্রতিটি জনপদের অবস্থান, রাজধানী ও প্রত্নতাত্ত্বিক নিদর্শন।",
    content:
      "• **পুণ্ড্র:** বগুড়া, রংপুর, রাজশাহী ও দিনাজপুর। রাজধানী পুণ্ড্রনগর (মহাস্থানগড়)। সবচেয়ে প্রাচীন জনপদ।\n• **সমতট:** বৃহত্তর কুমিল্লা ও নোয়াখালী (দক্ষিণ-পূর্বাঞ্চল)। রাজধানী বড় কামতা। শালবন বিহার ও ময়নামতি এ অঞ্চলের নিদর্শন।\n• **গৌড়:** মালদহ, মুর্শিদাবাদ, বীরভূম ও চাঁপাইনবাবগঞ্জ। স্বাধীন গৌড় রাজ্যের প্রতিষ্ঠাতা শশাঙ্ক।\n• **হরিকেল:** সিলেট ও চট্টগ্রাম অঞ্চল।",
    categoryTag: "Ancient Bengal",
    subjectId: null,
    subjectName: "Bangladesh Affairs",
    linkedQuestionId: null,
    linkedExamId: null,
    effectiveDateMs: null,
    verifiedAtMs: Date.UTC(2026, 11, 20),
    isPinned: false,
    createdAtMs: Date.UTC(2026, 11, 20),
  },
  {
    id: "kn_corr_sample",
    kind: "CORRECTION",
    title: "সংশোধনী পোস্ট: সংবিধানের ১৫তম সংশোধনী ও অনুচ্ছেদ ৭ক/৭খ ব্যাখ্যা হালনাগাদ",
    summary:
      "শিক্ষার্থীদের রিপোর্টের ভিত্তিতে অনুচ্ছেদ ৭ক এবং ৭খ-এর তুলনামূলক ব্যাখ্যায় অতিরিক্ত রেফারেন্স যুক্ত করা হয়েছে।",
    content:
      "প্রিয় পরীক্ষার্থীবৃন্দ, আমাদের অ্যাকাডেমিক রিভিউ টিম আপনাদের রিপোর্টের ভিত্তিতে বাংলাদেশের সংবিধানের অনুচ্ছেদ ৭ক ও ৭খ সংক্রান্ত প্রশ্নের ব্যাখ্যাটি আরও স্পষ্ট ও প্রামাণ্য রেফারেন্সসহ আপডেট করেছে। কোনো প্রশ্নে বিভ্রান্তি দেখলে প্রশ্ন কার্ডের Report বাটন ব্যবহার করে জানাতে পারেন।",
    categoryTag: "Verified Errata",
    subjectId: null,
    subjectName: "Bangladesh Affairs",
    linkedQuestionId: null,
    linkedExamId: null,
    effectiveDateMs: Date.UTC(2026, 11, 27),
    verifiedAtMs: Date.UTC(2026, 11, 27),
    isPinned: false,
    createdAtMs: Date.UTC(2026, 11, 27),
  },
]

interface MemoryEcosystemStore {
  resources: StudyResourceDto[]
  knowledge: KnowledgeEntryDto[]
  readStates: Map<string, Map<string, number>> // `${userId}:${entityType}` -> Map<entityId, checkedAtMs>
}

const globalForEco = globalThis as unknown as {
  __vittimulEcoMem?: MemoryEcosystemStore
}

function getMemoryEcoStore(): MemoryEcosystemStore {
  if (!globalForEco.__vittimulEcoMem) {
    globalForEco.__vittimulEcoMem = {
      resources: DEFAULT_STUDY_RESOURCES.map((r) => ({ ...r })),
      knowledge: DEFAULT_KNOWLEDGE_ENTRIES.map((k) => ({ ...k })),
      readStates: new Map(),
    }
  }
  return globalForEco.__vittimulEcoMem
}

export function resetEcosystemMemoryStore(): void {
  globalForEco.__vittimulEcoMem = undefined
}

// ---------------------------------------------------------------------------
// 1. Per-Question Crowd Analytics Helper
// ---------------------------------------------------------------------------

export function buildQuestionCrowdStats(input?: {
  totalAttempts?: number | null
  totalCorrect?: number | null
  totalSkipped?: number | null
  optionCounts?: unknown
  correctOptionKey?: OptionKey
}): QuestionCrowdStats {
  const attempts = Math.max(0, Number(input?.totalAttempts ?? 0))
  const correct = Math.min(attempts, Math.max(0, Number(input?.totalCorrect ?? 0)))
  const skipped = Math.max(0, Number(input?.totalSkipped ?? 0))
  const wrong = Math.max(0, attempts - correct)
  const totalRespondents = attempts + skipped

  const rawOptionCounts =
    input?.optionCounts &&
    typeof input.optionCounts === "object" &&
    !Array.isArray(input.optionCounts)
      ? (input.optionCounts as Record<string, unknown>)
      : null

  const optionCounts: Record<OptionKey, number> = {
    A: Math.max(0, Number(rawOptionCounts?.A ?? 0)),
    B: Math.max(0, Number(rawOptionCounts?.B ?? 0)),
    C: Math.max(0, Number(rawOptionCounts?.C ?? 0)),
    D: Math.max(0, Number(rawOptionCounts?.D ?? 0)),
  }

  // If historical attempts exist before per-option tracking, distribute cleanly for visual clarity
  const sumOpts = optionCounts.A + optionCounts.B + optionCounts.C + optionCounts.D
  if (sumOpts === 0 && attempts > 0) {
    const cKey: OptionKey = input?.correctOptionKey ?? "A"
    optionCounts[cKey] = correct
    const wrongKeys = (["A", "B", "C", "D"] as OptionKey[]).filter(
      (k) => k !== cKey
    )
    if (wrong > 0) {
      const share1 = Math.round(wrong * 0.48)
      const share2 = Math.round(wrong * 0.32)
      const share3 = Math.max(0, wrong - share1 - share2)
      optionCounts[wrongKeys[0]!] = share1
      optionCounts[wrongKeys[1]!] = share2
      optionCounts[wrongKeys[2]!] = share3
    }
  }

  const pct = (part: number) =>
    totalRespondents > 0
      ? Number(((part / totalRespondents) * 100).toFixed(2))
      : 0

  return {
    totalRespondents,
    totalCorrect: correct,
    totalWrong: wrong,
    totalSkipped: skipped,
    correctPct: pct(correct),
    wrongPct: pct(wrong),
    skippedPct: pct(skipped),
    optionCounts,
  }
}

function getSealedLiveQuestionIdsMem(nowMs: number = Date.now()): Set<string> {
  const state = getPlatformState()
  const reserved = new Set<string>()
  for (const exam of state.exams) {
    const sealed =
      exam.type === "LIVE_MODEL_TEST" &&
      (exam.status === "SCHEDULED" ||
        ((exam.status === "PUBLISHED" || exam.status === "LIVE") &&
          typeof exam.endsAtMs === "number" &&
          exam.endsAtMs > nowMs))
    if (sealed) {
      for (const qid of exam.questionIds) reserved.add(qid)
    }
  }
  return reserved
}

export async function getQuestionCrowdStats(
  questionId: string
): Promise<QuestionCrowdStats | null> {
  if (isMemoryTestMode()) {
    const state = getPlatformState()
    if (getSealedLiveQuestionIdsMem().has(questionId)) return null
    const q = state.questions.find((item) => item.id === questionId)
    if (!q) return null
    const correctKey =
      (q.options.find((o) => o.isCorrect)?.optionKey as OptionKey | undefined) ??
      "A"
    return buildQuestionCrowdStats({
      totalAttempts: q.stats.totalAttempts,
      totalCorrect: q.stats.totalCorrect,
      totalSkipped: q.stats.totalSkipped ?? Math.round(q.stats.totalAttempts * 0.14),
      optionCounts: q.stats.optionCounts,
      correctOptionKey: correctKey,
    })
  }

  const row = await prisma.question.findFirst({
    where: {
      id: questionId,
      deletedAt: null,
      AND: [excludeReservedLiveExamQuestionsWhere()],
    },
    select: {
      stats: true,
      options: {
        where: { isCorrect: true },
        select: { optionKey: true },
        take: 1,
      },
    },
  })
  if (!row) return null
  const correctKey = (row.options[0]?.optionKey ?? "A") as OptionKey
  return buildQuestionCrowdStats({
    totalAttempts: row.stats?.totalAttempts ?? 0,
    totalCorrect: row.stats?.totalCorrect ?? 0,
    totalSkipped: row.stats?.totalSkipped ?? 0,
    optionCounts: row.stats?.optionCounts,
    correctOptionKey: correctKey,
  })
}

// ---------------------------------------------------------------------------
// 2. Subject-Wise Mark Sheet Computation
// ---------------------------------------------------------------------------

export function buildSubjectMarkSheet(
  items: Array<{
    subjectId: string
    subjectName: string
    isCorrect: boolean | null
    awardedMarksCenti: number
  }>
): SubjectMarkSheetRow[] {
  const bySubject = new Map<string, SubjectMarkSheetRow>()
  for (const item of items) {
    const key = item.subjectId || "general"
    const curr = bySubject.get(key) ?? {
      subjectId: key,
      subjectName: item.subjectName || "General",
      totalQuestions: 0,
      correct: 0,
      wrong: 0,
      skipped: 0,
      marksCenti: 0,
      accuracyPct: 0,
    }
    curr.totalQuestions += 1
    if (item.isCorrect === true) curr.correct += 1
    else if (item.isCorrect === false) curr.wrong += 1
    else curr.skipped += 1
    curr.marksCenti += item.awardedMarksCenti
    bySubject.set(key, curr)
  }

  return Array.from(bySubject.values())
    .map((row) => {
      const answered = row.correct + row.wrong
      return {
        ...row,
        accuracyPct:
          answered > 0 ? Math.round((row.correct / answered) * 100) : 0,
      }
    })
    .sort((a, b) => b.totalQuestions - a.totalQuestions)
}

// ---------------------------------------------------------------------------
// 3. Routine Calendar & Today's Activities
// ---------------------------------------------------------------------------

export async function getRoutineAndTodayAgenda(
  userId: string | null,
  filters?: {
    dateIso?: string | null
    categories?: string[]
    subjects?: string[]
    q?: string | null
    view?: "TODAY" | "UPCOMING" | "ALL"
  }
): Promise<{
  todayAgenda: TodayAgendaSummary
  items: RoutineExamItem[]
  availableDates: string[]
}> {
  const nowMs = Date.now()
  const todayIso = getDhakaDayKey(nowMs)
  const qLower = (filters?.q ?? "").trim().toLowerCase()
  const catFilterSet = new Set(
    (filters?.categories ?? [])
      .map((c) => c.trim().toUpperCase())
      .filter((c) => c && c !== "ALL")
  )
  const subFilterSet = new Set(
    (filters?.subjects ?? [])
      .map((s) => s.trim())
      .filter((s) => s && s !== "ALL")
  )

  let rawItems: RoutineExamItem[] = []

  if (isMemoryTestMode()) {
    const state = getPlatformState()
    const hub = getHubState()
    const subById = new Map(state.subjects.map((s) => [s.id, s.name]))
    const catByCode = new Map(hub.categories.map((c) => [c.code.toUpperCase(), c]))
    const userAttempts = userId
      ? state.attempts.filter((a) => a.userId === userId)
      : []

    rawItems = state.exams
      .filter(
        (e) =>
          (e.status === "PUBLISHED" ||
            e.status === "LIVE" ||
            e.status === "SCHEDULED") &&
          e.visibility === "PUBLIC" &&
          (e.type === "LIVE_MODEL_TEST" || typeof e.startsAtMs === "number")
      )
      .map((e) => {
        const startsAtMs = e.startsAtMs ?? nowMs
        const endsAtMs = e.endsAtMs ?? null
        const dateIso = getDhakaDayKey(startsAtMs)
        const isUpcoming = typeof e.startsAtMs === "number" && e.startsAtMs > nowMs
        const isCompleted = typeof endsAtMs === "number" && endsAtMs <= nowMs
        const scheduleStatus: RoutineExamItem["scheduleStatus"] = isUpcoming
          ? "UPCOMING"
          : isCompleted
            ? "COMPLETED"
            : "LIVE"
        const cat =
          hub.categories.find((c) => c.id === e.categoryId) ??
          catByCode.get((e.categoryCode ?? e.targetTrack).toUpperCase())
        const qCount = e.questionCount ?? e.questionIds.length
        const uAtts = userAttempts.filter((a) => a.examId === e.id)

        return {
          id: e.id,
          title: e.title,
          type: e.type,
          status: e.status,
          scheduleStatus,
          dateIso,
          startsAtMs: e.startsAtMs ?? null,
          endsAtMs,
          durationMin: e.durationMin,
          totalMarks: Math.round((qCount * e.marksPerCorrectCenti) / 100),
          questionCount: qCount,
          marksPerCorrectCenti: e.marksPerCorrectCenti,
          negativeMarkCenti: e.negativeMarkCenti,
          categoryId: cat?.id ?? e.categoryId ?? null,
          categoryCode: cat?.code ?? e.categoryCode ?? e.targetTrack,
          categoryName: cat?.name ?? e.categoryName ?? e.targetTrack,
          subjectId: e.subjectId ?? null,
          subjectName: e.subjectId ? (subById.get(e.subjectId) ?? null) : null,
          syllabusSummary:
            e.syllabusSummary ??
            `পূর্ণাঙ্গ সিলেবাস ভিত্তিক ${qCount} টি প্রশ্নের মডেল টেস্ট।`,
          seasonTag: e.seasonTag ?? null,
          supportsOmr: e.supportsOmr ?? true,
          omrExtraMin: e.omrExtraMin ?? 15,
          studyMaterialCount:
            (e.studyResourceCount ?? 1) + (e.videoLessonId ? 1 : 0),
          hasVideo: Boolean(e.videoLessonId),
          userAttempted: uAtts.some((a) => a.status !== "IN_PROGRESS"),
          userInProgress: uAtts.some((a) => a.status === "IN_PROGRESS"),
        }
      })
  } else {
    const dbExams = await prisma.exam.findMany({
      where: {
        deletedAt: null,
        visibility: "PUBLIC",
        status: { in: ["PUBLISHED", "LIVE", "SCHEDULED"] },
        questionBankPapers: { none: {} },
        OR: [{ type: "LIVE_MODEL_TEST" }, { startsAt: { not: null } }],
      },
      include: {
        categoryRef: { select: { id: true, code: true, name: true } },
        subjectRef: { select: { id: true, name: true } },
        _count: {
          select: {
            draftQuestions: true,
            studyResources: true,
          },
        },
      },
      orderBy: [{ startsAt: "asc" }, { createdAt: "desc" }],
    })

    const routineExamIds = dbExams.map((e) => e.id)
    const userAttempts =
      userId && routineExamIds.length > 0
        ? await prisma.examAttempt.findMany({
            where: { userId, examId: { in: routineExamIds } },
            select: { examId: true, status: true },
          })
        : []

    const attemptedIds = new Set<string>()
    const inProgressIds = new Set<string>()
    for (const a of userAttempts) {
      if (a.status === "IN_PROGRESS") inProgressIds.add(a.examId)
      else attemptedIds.add(a.examId)
    }

    rawItems = dbExams.map((e) => {
      const startsAtMs = e.startsAt ? e.startsAt.getTime() : null
      const endsAtMs = e.endsAt ? e.endsAt.getTime() : null
      const anchorMs = startsAtMs ?? nowMs
      const dateIso = getDhakaDayKey(anchorMs)
      const isUpcoming = startsAtMs !== null && startsAtMs > nowMs
      const isCompleted = endsAtMs !== null && endsAtMs <= nowMs
      const scheduleStatus: RoutineExamItem["scheduleStatus"] = isUpcoming
        ? "UPCOMING"
        : isCompleted
          ? "COMPLETED"
          : "LIVE"
      const qCount = Math.max(e.questionCount, e._count.draftQuestions)

      return {
        id: e.id,
        title: e.title,
        type: e.type,
        status: e.status,
        scheduleStatus,
        dateIso,
        startsAtMs,
        endsAtMs,
        durationMin: e.durationMin,
        totalMarks: Math.round((qCount * e.marksPerCorrectCenti) / 100),
        questionCount: qCount,
        marksPerCorrectCenti: e.marksPerCorrectCenti,
        negativeMarkCenti: e.negativeMarkCenti,
        categoryId: e.categoryRef?.id ?? e.categoryId ?? null,
        categoryCode: e.categoryRef?.code ?? e.targetTrack,
        categoryName: e.categoryRef?.name ?? e.targetTrack,
        subjectId: e.subjectRef?.id ?? e.subjectId ?? null,
        subjectName: e.subjectRef?.name ?? null,
        syllabusSummary: e.syllabusSummary ?? null,
        seasonTag: e.seasonTag ?? null,
        supportsOmr: e.supportsOmr,
        omrExtraMin: e.omrExtraMin,
        studyMaterialCount:
          e._count.studyResources + (e.videoLessonId ? 1 : 0),
        hasVideo: Boolean(e.videoLessonId),
        userAttempted: attemptedIds.has(e.id),
        userInProgress: inProgressIds.has(e.id),
      }
    })
  }

  // Compute Today's Agenda before narrow date filtering so header counters stay accurate
  const todayExams = rawItems.filter(
    (item) =>
      item.scheduleStatus === "LIVE" ||
      (item.scheduleStatus === "UPCOMING" && item.dateIso === todayIso)
  )
  const todayAgenda: TodayAgendaSummary = {
    dateIso: todayIso,
    totalLiveExams: todayExams.length,
    remainingLiveExams: todayExams.filter((i) => !i.userAttempted).length,
    totalMarks: todayExams.reduce((sum, i) => sum + i.totalMarks, 0),
    totalDurationMin: todayExams.reduce((sum, i) => sum + i.durationMin, 0),
    totalVideoClasses: todayExams.filter((i) => i.hasVideo).length,
  }

  const availableDates = Array.from(new Set(rawItems.map((i) => i.dateIso))).sort()

  const filtered = rawItems.filter((item) => {
    if (filters?.view === "TODAY") {
      if (item.scheduleStatus !== "LIVE" && item.dateIso !== todayIso) {
        return false
      }
    } else if (filters?.view === "UPCOMING") {
      if (item.scheduleStatus !== "UPCOMING") return false
    }
    if (filters?.dateIso && item.dateIso !== filters.dateIso) {
      return false
    }
    if (catFilterSet.size > 0) {
      const codeMatch = catFilterSet.has(item.categoryCode.toUpperCase())
      const idMatch = item.categoryId ? catFilterSet.has(item.categoryId.toUpperCase()) : false
      if (!codeMatch && !idMatch) return false
    }
    if (subFilterSet.size > 0) {
      if (!item.subjectId || !subFilterSet.has(item.subjectId)) return false
    }
    if (qLower) {
      const hay = [
        item.title,
        item.categoryName,
        item.subjectName ?? "",
        item.syllabusSummary ?? "",
        item.seasonTag ?? "",
      ]
        .join(" ")
        .toLowerCase()
      if (!hay.includes(qLower)) return false
    }
    return true
  })

  filtered.sort((a, b) => {
    const rank = (s: RoutineExamItem["scheduleStatus"]) =>
      s === "LIVE" ? 0 : s === "UPCOMING" ? 1 : 2
    return (
      rank(a.scheduleStatus) - rank(b.scheduleStatus) ||
      (a.startsAtMs ?? 0) - (b.startsAtMs ?? 0) || a.id.localeCompare(b.id)
    )
  })

  return { todayAgenda, items: filtered, availableDates }
}

// ---------------------------------------------------------------------------
// 4. Global Smart Search (⌘K)
// ---------------------------------------------------------------------------

export async function smartGlobalSearch(
  userId: string,
  rawQuery: string,
  scope: "ALL" | "QUESTIONS" | "EXAMS" | "RESOURCES" | "KNOWLEDGE" = "ALL"
): Promise<GlobalSearchResponse> {
  const query = rawQuery.trim()
  if (query.length < 2) {
    return {
      query,
      questions: [],
      exams: [],
      resources: [],
      knowledge: [],
    }
  }

  let solutionsLocked = false
  if (!isMemoryTestMode()) {
    const lock = await getActiveExamLockState(userId, Date.now())
    solutionsLocked = lock.hasActiveRankedOrLive
  }

  const needle = query.toLowerCase()
  const wantQuestions = !solutionsLocked && (scope === "ALL" || scope === "QUESTIONS")
  const wantExams = scope === "ALL" || scope === "EXAMS"
  const wantResources = scope === "ALL" || scope === "RESOURCES"
  const wantKnowledge = scope === "ALL" || scope === "KNOWLEDGE"

  const [resourcesAll, knowledgeAll] = await Promise.all([
    wantResources ? listStudyResources({ q: query }) : Promise.resolve([]),
    wantKnowledge ? listKnowledgeEntries({ q: query }) : Promise.resolve([]),
  ])

  if (isMemoryTestMode()) {
    const state = getPlatformState()
    const reservedLiveIds = getSealedLiveQuestionIdsMem()
    const subById = new Map(state.subjects.map((s) => [s.id, s.name]))
    const topicById = new Map(state.topics.map((t) => [t.id, t]))

    const questions = wantQuestions
      ? state.questions
          .filter((q) => {
            if (q.status !== "PUBLISHED" || reservedLiveIds.has(q.id)) {
              return false
            }
            const hay = [
              q.statement,
              q.explanation,
              ...q.options.map((o) => o.label),
              ...q.examSourceNames,
            ]
              .join(" ")
              .toLowerCase()
            return hay.includes(needle)
          })
          .slice(0, 15)
          .map((q) => {
            const topic = topicById.get(q.topicId)
            const correctKey =
              (q.options.find((o) => o.isCorrect)?.optionKey as OptionKey | undefined) ??
              "A"
            return {
              id: q.id,
              statement: q.statement,
              explanation: q.explanation,
              subjectName: topic ? (subById.get(topic.subjectId) ?? "General") : "General",
              topicName: topic?.name ?? "General",
              examSourceNames: q.examSourceNames,
              options: q.options.map((o) => ({
                optionKey: o.optionKey,
                label: o.label,
                isCorrect: o.isCorrect,
              })),
              crowdStats: buildQuestionCrowdStats({
                totalAttempts: q.stats.totalAttempts,
                totalCorrect: q.stats.totalCorrect,
                totalSkipped: q.stats.totalSkipped,
                optionCounts: q.stats.optionCounts,
                correctOptionKey: correctKey,
              }),
            }
          })
      : []

    const exams = wantExams
      ? state.exams
          .filter(
            (e) =>
              e.visibility === "PUBLIC" &&
              (e.title.toLowerCase().includes(needle) ||
                (e.syllabusSummary ?? "").toLowerCase().includes(needle))
          )
          .slice(0, 8)
          .map((e) => ({
            id: e.id,
            title: e.title,
            type: e.type,
            status: e.status,
            categoryName: e.categoryName ?? e.targetTrack,
            durationMin: e.durationMin,
            questionCount: e.questionCount ?? e.questionIds.length,
          }))
      : []

    return {
      query,
      solutionsLocked,
      questions,
      exams,
      resources: resourcesAll.slice(0, 8),
      knowledge: knowledgeAll.slice(0, 8),
    }
  }

  const [dbQuestions, dbExams] = await Promise.all([
    wantQuestions
      ? prisma.question.findMany({
          where: {
            status: "PUBLISHED",
            deletedAt: null,
            AND: [excludeReservedLiveExamQuestionsWhere()],
            OR: [
              { statement: { contains: query } },
              { explanation: { contains: query } },
              { options: { some: { label: { contains: query } } } },
              {
                examSources: {
                  some: { examSource: { name: { contains: query } } },
                },
              },
            ],
          },
          include: {
            topic: { include: { subject: { select: { name: true } } } },
            options: { orderBy: { order: "asc" } },
            examSources: { include: { examSource: { select: { name: true } } } },
            stats: true,
          },
          take: 15,
          orderBy: { createdAt: "desc" },
        })
      : Promise.resolve([]),
    wantExams
      ? prisma.exam.findMany({
          where: {
            deletedAt: null,
            visibility: "PUBLIC",
            status: { in: ["PUBLISHED", "LIVE", "SCHEDULED", "ARCHIVED"] },
            OR: [
              { title: { contains: query } },
              { syllabusSummary: { contains: query } },
            ],
          },
          include: {
            categoryRef: { select: { name: true } },
            _count: { select: { draftQuestions: true } },
          },
          take: 8,
          orderBy: { createdAt: "desc" },
        })
      : Promise.resolve([]),
  ])

  return {
    query,
    solutionsLocked,
    questions: dbQuestions.map((q) => {
      const correctKey = (q.options.find((o) => o.isCorrect)?.optionKey ??
        "A") as OptionKey
      return {
        id: q.id,
        statement: q.statement,
        explanation: q.explanation ?? "",
        subjectName: q.topic.subject.name,
        topicName: q.topic.name,
        examSourceNames: q.examSources.map((s) => s.examSource.name),
        options: q.options.map((o) => ({
          optionKey: o.optionKey as OptionKey,
          label: o.label,
          isCorrect: o.isCorrect,
        })),
        crowdStats: buildQuestionCrowdStats({
          totalAttempts: q.stats?.totalAttempts ?? 0,
          totalCorrect: q.stats?.totalCorrect ?? 0,
          totalSkipped: q.stats?.totalSkipped ?? 0,
          optionCounts: q.stats?.optionCounts,
          correctOptionKey: correctKey,
        }),
      }
    }),
    exams: dbExams.map((e) => ({
      id: e.id,
      title: e.title,
      type: e.type,
      status: e.status,
      categoryName: e.categoryRef?.name ?? e.targetTrack,
      durationMin: e.durationMin,
      questionCount: Math.max(e.questionCount, e._count.draftQuestions),
    })),
    resources: resourcesAll.slice(0, 8),
    knowledge: knowledgeAll.slice(0, 8),
  }
}

// ---------------------------------------------------------------------------
// 5. Central Wrong, Unanswered & Correct Bank
// ---------------------------------------------------------------------------

export async function getWrongAndUnanswered(
  userId: string,
  filters?: {
    outcome?: "WRONG" | "UNANSWERED" | "CORRECT" | "ALL"
    scope?: "ALL" | "LIVE"
    subjectId?: string | null
    category?: string | null
    q?: string | null
    limit?: number
  }
): Promise<{
  items: WrongUnansweredItem[]
  counts: { wrong: number; unanswered: number; correct: number }
  subjects: Array<{ id: string; name: string }>
  solutionsLocked: boolean
}> {
  const outcome = filters?.outcome ?? "WRONG"
  const scope = filters?.scope ?? "ALL"
  const subjectId = filters?.subjectId && filters.subjectId !== "ALL" ? filters.subjectId : null
  const category = filters?.category && filters.category !== "ALL" ? filters.category.trim().toUpperCase() : null
  const qLower = (filters?.q ?? "").trim().toLowerCase()
  const limit = Math.max(1, Math.min(100, filters?.limit ?? 50))

  if (!isMemoryTestMode()) {
    const lock = await getActiveExamLockState(userId, Date.now())
    if (lock.hasActiveRankedOrLive) {
      return {
        items: [],
        counts: { wrong: 0, unanswered: 0, correct: 0 },
        subjects: [],
        solutionsLocked: true,
      }
    }
  }

  const allItems: WrongUnansweredItem[] = []
  const seenKey = new Set<string>()
  const subjectMap = new Map<string, string>()

  if (isMemoryTestMode()) {
    const state = getPlatformState()
    const subById = new Map(state.subjects.map((s) => [s.id, s.name]))
    const topicById = new Map(state.topics.map((t) => [t.id, t]))
    const qById = new Map(state.questions.map((q) => [q.id, q]))
    const examById = new Map(state.exams.map((e) => [e.id, e]))

    const attempts = state.attempts
      .filter((a) => a.userId === userId && a.status !== "IN_PROGRESS")
      .sort((a, b) => (b.submittedAtMs ?? 0) - (a.submittedAtMs ?? 0))

    for (const att of attempts) {
      const exam = examById.get(att.examId)
      if (!exam) continue
      if (
        isLiveExamResultSealed({
          type: exam.type,
          status: exam.status,
          endsAtMs: exam.endsAtMs ?? null,
        })
      ) {
        continue
      }
      if (scope === "LIVE" && exam.type !== "LIVE_MODEL_TEST") continue
      if (
        category &&
        (exam.categoryCode ?? exam.targetTrack).toUpperCase() !== category
      ) {
        continue
      }

      for (const gq of att.gradedQuestions) {
        const q = qById.get(gq.questionId)
        if (!q) continue
        const topic = topicById.get(q.topicId)
        const subId = topic?.subjectId ?? "general"
        const subName = subById.get(subId) ?? "General"
        subjectMap.set(subId, subName)

        const itemOutcome: WrongUnansweredItem["outcome"] =
          gq.isCorrect === true
            ? "CORRECT"
            : gq.isCorrect === false
              ? "WRONG"
              : "UNANSWERED"

        const dedupe = `${gq.questionId}:${itemOutcome}`
        if (seenKey.has(dedupe)) continue
        seenKey.add(dedupe)

        allItems.push({
          questionId: q.id,
          outcome: itemOutcome,
          statement: q.statement,
          explanation: q.explanation,
          options: q.options.map((o) => ({
            optionKey: o.optionKey,
            label: o.label,
            isCorrect: o.isCorrect,
          })),
          selectedOptionKey: gq.selectedOptionKey,
          correctOptionKey: gq.correctOptionKey,
          subjectId: subId,
          subjectName: subName,
          topicId: q.topicId,
          topicName: topic?.name ?? "General",
          examId: exam.id,
          examTitle: exam.title,
          examType: exam.type,
          examSourceNames: q.examSourceNames,
          attemptedAtMs: att.submittedAtMs ?? att.startedAtMs,
          crowdStats: buildQuestionCrowdStats({
            totalAttempts: q.stats.totalAttempts,
            totalCorrect: q.stats.totalCorrect,
            totalSkipped: q.stats.totalSkipped,
            optionCounts: q.stats.optionCounts,
            correctOptionKey: gq.correctOptionKey,
          }),
        })
      }
    }
  } else {
    const examWhere: Prisma.ExamWhereInput = {
      ...(scope === "LIVE" ? { type: "LIVE_MODEL_TEST" } : {}),
      ...(category
        ? {
            OR: [
              { categoryRef: { code: category } },
              ...(isTargetTrack(category) ? [{ targetTrack: category }] : []),
            ],
          }
        : {}),
    }
    const dbAttempts = await prisma.examAttempt.findMany({
      where: {
        userId,
        status: { in: ["SUBMITTED", "AUTO_SUBMITTED"] },
        ...(Object.keys(examWhere).length > 0 ? { exam: examWhere } : {}),
      },
      orderBy: { submittedAt: "desc" },
      take: 30,
      include: {
        exam: {
          select: {
            id: true,
            title: true,
            type: true,
            status: true,
            endsAt: true,
            targetTrack: true,
            categoryRef: { select: { code: true } },
          },
        },
        questions: {
          include: {
            revisionQuestion: {
              include: {
                questionRevision: {
                  include: {
                    question: {
                      include: {
                        topic: { include: { subject: true } },
                        options: { orderBy: { order: "asc" } },
                        examSources: { include: { examSource: true } },
                        stats: true,
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    })

    for (const att of dbAttempts) {
      if (
        isLiveExamResultSealed({
          type: att.exam.type,
          status: att.exam.status,
          endsAtMs: att.exam.endsAt ? att.exam.endsAt.getTime() : null,
        })
      ) {
        continue
      }
      const catCode = (att.exam.categoryRef?.code ?? att.exam.targetTrack).toUpperCase()
      if (category && catCode !== category) continue

      for (const aq of att.questions) {
        const q = aq.revisionQuestion.questionRevision.question
        if (!q || q.deletedAt) continue
        const subId = q.topic.subject.id
        const subName = q.topic.subject.name
        subjectMap.set(subId, subName)

        const itemOutcome: WrongUnansweredItem["outcome"] =
          aq.isCorrect === true
            ? "CORRECT"
            : aq.isCorrect === false
              ? "WRONG"
              : "UNANSWERED"

        const dedupe = `${q.id}:${itemOutcome}`
        if (seenKey.has(dedupe)) continue
        seenKey.add(dedupe)

        const correctKey = (q.options.find((o) => o.isCorrect)?.optionKey ??
          "A") as OptionKey

        allItems.push({
          questionId: q.id,
          outcome: itemOutcome,
          statement: q.statement,
          explanation: q.explanation ?? "",
          options: q.options.map((o) => ({
            optionKey: o.optionKey as OptionKey,
            label: o.label,
            isCorrect: o.isCorrect,
          })),
          selectedOptionKey: aq.selectedOptionKey as OptionKey | null,
          correctOptionKey: correctKey,
          subjectId: subId,
          subjectName: subName,
          topicId: q.topicId,
          topicName: q.topic.name,
          examId: att.exam.id,
          examTitle: att.exam.title,
          examType: att.exam.type,
          examSourceNames: q.examSources.map((s) => s.examSource.name),
          attemptedAtMs: (att.submittedAt ?? att.startedAt).getTime(),
          crowdStats: buildQuestionCrowdStats({
            totalAttempts: q.stats?.totalAttempts ?? 0,
            totalCorrect: q.stats?.totalCorrect ?? 0,
            totalSkipped: q.stats?.totalSkipped ?? 0,
            optionCounts: q.stats?.optionCounts,
            correctOptionKey: correctKey,
          }),
        })
      }
    }
  }

  const scopedBySubject = allItems.filter((item) => {
    if (subjectId && item.subjectId !== subjectId) return false
    if (qLower) {
      const hay = `${item.statement} ${item.explanation} ${item.examTitle} ${item.topicName}`.toLowerCase()
      if (!hay.includes(qLower)) return false
    }
    return true
  })

  const counts = {
    wrong: scopedBySubject.filter((i) => i.outcome === "WRONG").length,
    unanswered: scopedBySubject.filter((i) => i.outcome === "UNANSWERED").length,
    correct: scopedBySubject.filter((i) => i.outcome === "CORRECT").length,
  }

  const filtered = scopedBySubject
    .filter((i) => outcome === "ALL" || i.outcome === outcome)
    .slice(0, limit)

  return {
    items: filtered,
    counts,
    subjects: Array.from(subjectMap.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name)),
    solutionsLocked: false,
  }
}

export async function createMistakeRetestExam(
  userId: string,
  options?: {
    scope?: "ALL" | "LIVE"
    subjectId?: string | null
    maxQuestions?: number
  }
): Promise<Exam | null> {
  const { items } = await getWrongAndUnanswered(userId, {
    outcome: "ALL",
    scope: options?.scope ?? "ALL",
    subjectId: options?.subjectId,
    limit: 60,
  })
  const mistakeItems = items.filter(
    (i) => i.outcome === "WRONG" || i.outcome === "UNANSWERED"
  )
  const preferredQuestionIds = mistakeItems.map((i) => i.questionId)
  const count = Math.max(
    1,
    Math.min(options?.maxQuestions ?? 20, preferredQuestionIds.length || 10)
  )
  return hubDb.exams.createCustom(userId, {
    mode: "FIX_IT_CUSTOM",
    maxQuestions: count,
    subjectId:
      options?.subjectId && options.subjectId !== "ALL"
        ? options.subjectId
        : undefined,
    preferredQuestionIds: preferredQuestionIds.slice(0, count),
    title: `Wrong & Unanswered Retest (${count} Qs)`,
  })
}

// ---------------------------------------------------------------------------
// 6. Central My Results & Mark Sheets History
// ---------------------------------------------------------------------------

export async function getCentralResults(
  userId: string,
  filters?: { category?: string | null; q?: string | null }
): Promise<CentralResultItem[]> {
  const category =
    filters?.category && filters.category !== "ALL"
      ? filters.category.trim().toUpperCase()
      : null
  const qLower = (filters?.q ?? "").trim().toLowerCase()

  if (isMemoryTestMode()) {
    const state = getPlatformState()
    const subById = new Map(state.subjects.map((s) => [s.id, s.name]))
    const topicById = new Map(state.topics.map((t) => [t.id, t]))
    const qById = new Map(state.questions.map((q) => [q.id, q]))
    const examById = new Map(state.exams.map((e) => [e.id, e]))

    return state.attempts
      .filter((a) => a.userId === userId && a.status !== "IN_PROGRESS")
      .map((a): CentralResultItem | null => {
        const exam = examById.get(a.examId)
        if (!exam) return null
        if (
          isLiveExamResultSealed({
            type: exam.type,
            status: exam.status,
            endsAtMs: exam.endsAtMs ?? null,
          })
        ) {
          return null
        }
        const catCode = (exam.categoryCode ?? exam.targetTrack).toUpperCase()
        if (category && catCode !== category) return null
        if (qLower && !exam.title.toLowerCase().includes(qLower)) return null

        const totalQuestions = a.totalCorrect + a.totalWrong + a.totalSkipped
        const answered = a.totalCorrect + a.totalWrong
        const accuracyPct =
          answered > 0 ? Math.round((a.totalCorrect / answered) * 100) : 0
        const maxPossibleCenti = totalQuestions * a.marksPerCorrectCenti
        const cutoffMarkCenti =
          exam.cutoffMarkCenti ?? Math.round(maxPossibleCenti * 0.6)

        const sheet = buildSubjectMarkSheet(
          a.gradedQuestions.map((gq) => {
            const q = qById.get(gq.questionId)
            const topic = q ? topicById.get(q.topicId) : undefined
            const sid = topic?.subjectId ?? "general"
            return {
              subjectId: sid,
              subjectName: subById.get(sid) ?? "General",
              isCorrect: gq.isCorrect,
              awardedMarksCenti: gq.awardedMarksCenti,
            }
          })
        )

        const peers = state.attempts.filter(
          (p) => p.examId === exam.id && p.status !== "IN_PROGRESS" && p.isRanked !== false
        )
        const ahead = peers.filter(
          (p) =>
            p.finalScoreCenti > a.finalScoreCenti ||
            (p.finalScoreCenti === a.finalScoreCenti && p.durationSec < a.durationSec)
        ).length

        return {
          attemptId: a.id,
          examId: exam.id,
          examTitle: exam.title,
          examType: exam.type,
          categoryName: exam.categoryName ?? exam.targetTrack,
          submittedAtMs: a.submittedAtMs ?? a.startedAtMs,
          durationSec: a.durationSec,
          totalQuestions,
          totalCorrect: a.totalCorrect,
          totalWrong: a.totalWrong,
          totalSkipped: a.totalSkipped,
          finalScoreCenti: a.finalScoreCenti,
          accuracyPct,
          cutoffMarkCenti,
          passed: a.finalScoreCenti >= cutoffMarkCenti,
          rank: peers.length > 0 ? ahead + 1 : 1,
          totalParticipants: Math.max(1, peers.length),
          isHypothetical: Boolean(a.isArchivePractice || !a.isRanked),
          isArchivePractice: Boolean(a.isArchivePractice),
          examMode: (a.examMode ?? "IN_APP") as ExamModeType,
          subjectPreview: sheet.slice(0, 4).map((s) => ({
            subjectName: s.subjectName,
            marksCenti: s.marksCenti,
            correct: s.correct,
            wrong: s.wrong,
          })),
        } satisfies CentralResultItem
      })
      .filter((x): x is CentralResultItem => x !== null)
      .sort((a, b) => b.submittedAtMs - a.submittedAtMs)
  }

  const resultExamWhere: Prisma.ExamWhereInput = {
    ...(category
      ? {
          OR: [
            { categoryRef: { code: category } },
            ...(isTargetTrack(category) ? [{ targetTrack: category }] : []),
          ],
        }
      : {}),
    ...(qLower ? { title: { contains: qLower } } : {}),
  }

  const dbAttempts = await prisma.examAttempt.findMany({
    where: {
      userId,
      status: { in: ["SUBMITTED", "AUTO_SUBMITTED"] },
      ...(Object.keys(resultExamWhere).length > 0
        ? { exam: resultExamWhere }
        : {}),
    },
    orderBy: [{ submittedAt: "desc" }, { id: "desc" }],
    include: {
      exam: {
        select: {
          id: true,
          title: true,
          type: true,
          status: true,
          endsAt: true,
          targetTrack: true,
          marksPerCorrectCenti: true,
          cutoffMarkCenti: true,
          rankedAttempts: true,
          totalAttempts: true,
          categoryRef: { select: { code: true, name: true } },
        },
      },
      questions: {
        select: {
          isCorrect: true,
          awardedMarksCenti: true,
          revisionQuestion: {
            select: {
              questionRevision: {
                select: {
                  question: {
                    select: {
                      topic: {
                        select: {
                          subject: { select: { id: true, name: true } },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
  })

  const visibleAttempts = dbAttempts.filter((a) => {
    if (
      isLiveExamResultSealed({
        type: a.exam.type,
        status: a.exam.status,
        endsAtMs: a.exam.endsAt ? a.exam.endsAt.getTime() : null,
      })
    ) {
      return false
    }
    const catCode = (a.exam.categoryRef?.code ?? a.exam.targetTrack).toUpperCase()
    if (category && catCode !== category) return false
    if (qLower && !a.exam.title.toLowerCase().includes(qLower)) return false
    return true
  })

  const aheadCounts = await Promise.all(
    visibleAttempts.map((a) =>
      a.exam.rankedAttempts > 0
        ? prisma.examAttempt.count({
            where: {
              examId: a.exam.id,
              status: { in: ["SUBMITTED", "AUTO_SUBMITTED"] },
              isRanked: true,
              OR: [
                { finalScoreCenti: { gt: a.finalScoreCenti } },
                {
                  finalScoreCenti: a.finalScoreCenti,
                  durationSec: { lt: a.durationSec },
                },
              ],
            },
          })
        : Promise.resolve(0)
    )
  )

  return visibleAttempts.map((a, idx) => {
    const totalQuestions = a.totalCorrect + a.totalWrong + a.totalSkipped
    const answered = a.totalCorrect + a.totalWrong
    const accuracyPct =
      answered > 0 ? Math.round((a.totalCorrect / answered) * 100) : 0
    const maxPossibleCenti = totalQuestions * a.exam.marksPerCorrectCenti
    const cutoffMarkCenti =
      a.exam.cutoffMarkCenti ??
      (maxPossibleCenti > 0 ? Math.round(maxPossibleCenti * 0.6) : null)

    const sheet = buildSubjectMarkSheet(
      a.questions.map((aq) => {
        const sub = aq.revisionQuestion.questionRevision.question?.topic.subject
        return {
          subjectId: sub?.id ?? "general",
          subjectName: sub?.name ?? "General",
          isCorrect: aq.isCorrect,
          awardedMarksCenti: aq.awardedMarksCenti,
        }
      })
    )

    const participants = Math.max(1, a.exam.rankedAttempts || a.exam.totalAttempts)
    const aheadCount = aheadCounts[idx] ?? 0
    return {
      attemptId: a.id,
      examId: a.exam.id,
      examTitle: a.exam.title,
      examType: a.exam.type,
      categoryName: a.exam.categoryRef?.name ?? a.exam.targetTrack,
      submittedAtMs: (a.submittedAt ?? a.startedAt).getTime(),
      durationSec: a.durationSec,
      totalQuestions,
      totalCorrect: a.totalCorrect,
      totalWrong: a.totalWrong,
      totalSkipped: a.totalSkipped,
      finalScoreCenti: a.finalScoreCenti,
      accuracyPct,
      cutoffMarkCenti,
      passed:
        cutoffMarkCenti !== null ? a.finalScoreCenti >= cutoffMarkCenti : null,
      rank: a.exam.rankedAttempts > 0 ? aheadCount + 1 : 1,
      totalParticipants: participants,
      isHypothetical: a.isArchivePractice || !a.isRanked,
      isArchivePractice: a.isArchivePractice,
      examMode: (a.examMode === "OMR" ? "OMR" : "IN_APP") as ExamModeType,
      subjectPreview: sheet.slice(0, 4).map((s) => ({
        subjectName: s.subjectName,
        marksCenti: s.marksCenti,
        correct: s.correct,
        wrong: s.wrong,
      })),
    }
  })
}

// ---------------------------------------------------------------------------
// 7. Study Resources (PDF Lecture Sheets, Syllabus, Printable OMR, Notes)
// ---------------------------------------------------------------------------

export async function listStudyResources(filters?: {
  kind?: StudyResourceKind | "ALL"
  category?: string | null
  subjectId?: string | null
  examId?: string | null
  q?: string | null
}): Promise<StudyResourceDto[]> {
  const kind = filters?.kind && filters.kind !== "ALL" ? filters.kind : null
  const category =
    filters?.category && filters.category !== "ALL"
      ? filters.category.trim().toUpperCase()
      : null
  const subjectId =
    filters?.subjectId && filters.subjectId !== "ALL" ? filters.subjectId : null
  const examId = filters?.examId && filters.examId !== "ALL" ? filters.examId : null
  const qLower = (filters?.q ?? "").trim().toLowerCase()

  let rows: Array<StudyResourceDto & { _categoryCode?: string | null }> = []

  if (isMemoryTestMode()) {
    rows = getMemoryEcoStore().resources
  } else {
    try {
      const totalDbCount = await prisma.studyResource.count()
      if (totalDbCount === 0) {
        rows = DEFAULT_STUDY_RESOURCES
      } else {
        const where: Prisma.StudyResourceWhereInput = {
          ...(kind ? { kind } : {}),
          ...(subjectId ? { OR: [{ subjectId }, { subjectId: null }] } : {}),
          ...(examId
            ? {
                OR: [{ examId }, { examId: null }, { kind: "OMR_SHEET" }],
              }
            : {}),
          ...(category
            ? {
                OR: [
                  { categoryId: null },
                  { category: { code: category } },
                  { category: { name: { contains: category } } },
                ],
              }
            : {}),
        }
        const dbRows = await prisma.studyResource.findMany({
          where,
          include: {
            category: { select: { name: true, code: true } },
            subject: { select: { name: true } },
            topic: { select: { name: true } },
            exam: { select: { title: true } },
          },
          orderBy: [{ order: "asc" }, { createdAt: "desc" }],
          take: 100,
        })
        rows = dbRows.map((r) => ({
          id: r.id,
          title: r.title,
          description: r.description,
          kind: r.kind,
          fileUrl: r.fileUrl,
          contentMd: r.contentMd,
          pageCount: r.pageCount,
          isFree: r.isFree,
          categoryId: r.categoryId,
          categoryName: r.category?.name ?? "All Categories",
          _categoryCode: r.category?.code ?? null,
          subjectId: r.subjectId,
          subjectName: r.subject?.name ?? null,
          topicId: r.topicId,
          topicName: r.topic?.name ?? null,
          examId: r.examId,
          examTitle: r.exam?.title ?? null,
          order: r.order,
          createdAtMs: r.createdAt.getTime(),
        }))
      }
    } catch {
      rows = DEFAULT_STUDY_RESOURCES
    }
  }

  return rows
    .filter((r) => {
      if (kind && r.kind !== kind) return false
      if (examId && r.examId && r.examId !== examId && r.kind !== "OMR_SHEET") {
        return false
      }
      if (subjectId && r.subjectId && r.subjectId !== subjectId) return false
      if (
        category &&
        r.categoryName &&
        r.categoryName !== "All Categories" &&
        r._categoryCode?.toUpperCase() !== category &&
        !r.categoryName.toUpperCase().includes(category)
      ) {
        return false
      }
      if (qLower) {
        const hay = `${r.title} ${r.description ?? ""} ${r.subjectName ?? ""} ${r.categoryName ?? ""}`.toLowerCase()
        if (!hay.includes(qLower)) return false
      }
      return true
    })
    .map((row) => {
      const rest: StudyResourceDto = {
        id: row.id,
        title: row.title,
        description: row.description,
        kind: row.kind,
        fileUrl: row.fileUrl,
        contentMd: row.contentMd,
        pageCount: row.pageCount,
        isFree: row.isFree,
        categoryId: row.categoryId,
        categoryName: row.categoryName,
        subjectId: row.subjectId,
        subjectName: row.subjectName,
        topicId: row.topicId,
        topicName: row.topicName,
        examId: row.examId,
        examTitle: row.examTitle,
        order: row.order,
        createdAtMs: row.createdAtMs,
      }
      return rest
    })
}

export async function createStudyResource(input: {
  title: string
  description?: string | null
  kind: StudyResourceKind
  fileUrl?: string | null
  contentMd?: string | null
  pageCount?: number
  isFree?: boolean
  categoryId?: string | null
  subjectId?: string | null
  topicId?: string | null
  examId?: string | null
}): Promise<StudyResourceDto> {
  if (isMemoryTestMode()) {
    const store = getMemoryEcoStore()
    const created: StudyResourceDto = {
      id: `res_${randomUUID().slice(0, 10)}`,
      title: input.title,
      description: input.description ?? null,
      kind: input.kind,
      fileUrl: input.fileUrl ?? null,
      contentMd: input.contentMd ?? null,
      pageCount: input.pageCount ?? 1,
      isFree: input.isFree ?? true,
      categoryId: input.categoryId ?? null,
      categoryName: "All Categories",
      subjectId: input.subjectId ?? null,
      subjectName: null,
      topicId: input.topicId ?? null,
      topicName: null,
      examId: input.examId ?? null,
      examTitle: null,
      order: store.resources.length + 1,
      createdAtMs: Date.now(),
    }
    store.resources.unshift(created)
    return created
  }

  const row = await prisma.studyResource.create({
    data: {
      title: input.title,
      description: input.description ?? null,
      kind: input.kind,
      fileUrl: input.fileUrl ?? null,
      contentMd: input.contentMd ?? null,
      pageCount: input.pageCount ?? 1,
      isFree: input.isFree ?? true,
      categoryId: input.categoryId ?? null,
      subjectId: input.subjectId ?? null,
      topicId: input.topicId ?? null,
      examId: input.examId ?? null,
    },
    include: {
      category: { select: { name: true } },
      subject: { select: { name: true } },
      topic: { select: { name: true } },
      exam: { select: { title: true } },
    },
  })

  return {
    id: row.id,
    title: row.title,
    description: row.description,
    kind: row.kind,
    fileUrl: row.fileUrl,
    contentMd: row.contentMd,
    pageCount: row.pageCount,
    isFree: row.isFree,
    categoryId: row.categoryId,
    categoryName: row.category?.name ?? "All Categories",
    subjectId: row.subjectId,
    subjectName: row.subject?.name ?? null,
    topicId: row.topicId,
    topicName: row.topic?.name ?? null,
    examId: row.examId,
    examTitle: row.exam?.title ?? null,
    order: row.order,
    createdAtMs: row.createdAt.getTime(),
  }
}

// ---------------------------------------------------------------------------
// 8. Knowledge Hub (Dynamic Info, Current Affairs, Encyclopedia, Corrections)
// ---------------------------------------------------------------------------

export async function listKnowledgeEntries(filters?: {
  kind?: KnowledgeEntryKind | "ALL"
  subjectId?: string | null
  q?: string | null
}): Promise<KnowledgeEntryDto[]> {
  const kind = filters?.kind && filters.kind !== "ALL" ? filters.kind : null
  const subjectId =
    filters?.subjectId && filters.subjectId !== "ALL" ? filters.subjectId : null
  const qLower = (filters?.q ?? "").trim().toLowerCase()

  let entries: KnowledgeEntryDto[] = []

  if (isMemoryTestMode()) {
    const store = getMemoryEcoStore()
    const state = getPlatformState()
    const resolvedReports: KnowledgeEntryDto[] = state.reports
      .filter((r) => r.status === "RESOLVED")
      .map((r) => ({
        id: `corr_rep_${r.id}`,
        kind: "CORRECTION",
        title: `সংশোধনী: ${r.reason.replace(/_/g, " ")}`,
        summary: r.details,
        content: r.resolutionNote || r.details,
        categoryTag: "Verified Errata",
        subjectId: null,
        subjectName: null,
        linkedQuestionId: r.questionId,
        linkedExamId: null,
        effectiveDateMs: r.resolvedAtMs ?? r.createdAtMs,
        verifiedAtMs: r.resolvedAtMs ?? r.createdAtMs,
        isPinned: false,
        createdAtMs: r.resolvedAtMs ?? r.createdAtMs,
      }))
    entries = [...store.knowledge, ...resolvedReports]
  } else {
    try {
      const knowledgeWhere: Prisma.KnowledgeEntryWhereInput = {
        ...(kind ? { kind } : {}),
        ...(subjectId ? { OR: [{ subjectId }, { subjectId: null }] } : {}),
      }
      const [totalKnowledgeCount, dbEntries, resolvedReports] =
        await Promise.all([
          prisma.knowledgeEntry.count(),
          prisma.knowledgeEntry.findMany({
            where: knowledgeWhere,
            include: { subject: { select: { name: true } } },
            orderBy: [{ isPinned: "desc" }, { createdAt: "desc" }],
            take: 100,
          }),
          !kind || kind === "CORRECTION"
            ? prisma.questionReport.findMany({
                where: { status: "RESOLVED" },
                include: {
                  question: {
                    select: {
                      statement: true,
                      topic: {
                        select: {
                          subjectId: true,
                          subject: { select: { name: true } },
                        },
                      },
                    },
                  },
                },
                orderBy: { resolvedAt: "desc" },
                take: 25,
              })
            : Promise.resolve([]),
        ])

      const mappedEntries: KnowledgeEntryDto[] =
        totalKnowledgeCount > 0
          ? dbEntries.map((e) => ({
              id: e.id,
              kind: e.kind,
              title: e.title,
              summary: e.summary,
              content: e.content,
              categoryTag: e.categoryTag,
              subjectId: e.subjectId,
              subjectName: e.subject?.name ?? null,
              linkedQuestionId: e.linkedQuestionId,
              linkedExamId: e.linkedExamId,
              effectiveDateMs: e.effectiveDate ? e.effectiveDate.getTime() : null,
              verifiedAtMs: e.verifiedAt ? e.verifiedAt.getTime() : null,
              isPinned: e.isPinned,
              createdAtMs: e.createdAt.getTime(),
            }))
          : DEFAULT_KNOWLEDGE_ENTRIES

      const reportCorrections: KnowledgeEntryDto[] = resolvedReports.map((r) => ({
        id: `corr_rep_${r.id}`,
        kind: "CORRECTION",
        title: `সংশোধনী: ${r.question.statement.slice(0, 90)}`,
        summary: r.details ?? "প্রশ্ন বা ব্যাখ্যা হালনাগাদ করা হয়েছে।",
        content: r.resolutionNote || r.details || "ব্যাখ্যা সংশোধন করা হয়েছে।",
        categoryTag: "Verified Errata",
        subjectId: r.question.topic.subjectId,
        subjectName: r.question.topic.subject.name,
        linkedQuestionId: r.questionId,
        linkedExamId: null,
        effectiveDateMs: (r.resolvedAt ?? r.createdAt).getTime(),
        verifiedAtMs: (r.resolvedAt ?? r.createdAt).getTime(),
        isPinned: false,
        createdAtMs: (r.resolvedAt ?? r.createdAt).getTime(),
      }))

      entries = [...mappedEntries, ...reportCorrections]
    } catch {
      entries = DEFAULT_KNOWLEDGE_ENTRIES
    }
  }

  return entries
    .filter((e) => {
      if (kind && e.kind !== kind) return false
      if (subjectId && e.subjectId && e.subjectId !== subjectId) return false
      if (qLower) {
        const hay = `${e.title} ${e.summary ?? ""} ${e.content} ${e.categoryTag ?? ""}`.toLowerCase()
        if (!hay.includes(qLower)) return false
      }
      return true
    })
    .sort((a, b) => Number(b.isPinned) - Number(a.isPinned) || b.createdAtMs - a.createdAtMs)
}

export async function createKnowledgeEntry(input: {
  kind: KnowledgeEntryKind
  title: string
  summary?: string | null
  content: string
  categoryTag?: string | null
  subjectId?: string | null
  linkedQuestionId?: string | null
  linkedExamId?: string | null
  isPinned?: boolean
}): Promise<KnowledgeEntryDto> {
  if (isMemoryTestMode()) {
    const store = getMemoryEcoStore()
    const created: KnowledgeEntryDto = {
      id: `kn_${randomUUID().slice(0, 10)}`,
      kind: input.kind,
      title: input.title,
      summary: input.summary ?? null,
      content: input.content,
      categoryTag: input.categoryTag ?? null,
      subjectId: input.subjectId ?? null,
      subjectName: null,
      linkedQuestionId: input.linkedQuestionId ?? null,
      linkedExamId: input.linkedExamId ?? null,
      effectiveDateMs: Date.now(),
      verifiedAtMs: Date.now(),
      isPinned: Boolean(input.isPinned),
      createdAtMs: Date.now(),
    }
    store.knowledge.unshift(created)
    return created
  }

  const row = await prisma.knowledgeEntry.create({
    data: {
      kind: input.kind,
      title: input.title,
      summary: input.summary ?? null,
      content: input.content,
      categoryTag: input.categoryTag ?? null,
      subjectId: input.subjectId ?? null,
      linkedQuestionId: input.linkedQuestionId ?? null,
      linkedExamId: input.linkedExamId ?? null,
      effectiveDate: new Date(),
      verifiedAt: new Date(),
      isPinned: Boolean(input.isPinned),
    },
    include: { subject: { select: { name: true } } },
  })

  return {
    id: row.id,
    kind: row.kind,
    title: row.title,
    summary: row.summary,
    content: row.content,
    categoryTag: row.categoryTag,
    subjectId: row.subjectId,
    subjectName: row.subject?.name ?? null,
    linkedQuestionId: row.linkedQuestionId,
    linkedExamId: row.linkedExamId,
    effectiveDateMs: row.effectiveDate ? row.effectiveDate.getTime() : null,
    verifiedAtMs: row.verifiedAt ? row.verifiedAt.getTime() : null,
    isPinned: row.isPinned,
    createdAtMs: row.createdAt.getTime(),
  }
}

// ---------------------------------------------------------------------------
// 9. Checked / Unchecked Paper & Archive Read States
// ---------------------------------------------------------------------------

export async function getReadStateIds(
  userId: string,
  entityType: "EXAM" | "PAPER"
): Promise<string[]> {
  if (isMemoryTestMode()) {
    const store = getMemoryEcoStore()
    const bucket = store.readStates.get(`${userId}:${entityType}`)
    return bucket ? Array.from(bucket.keys()) : []
  }

  try {
    const rows = await prisma.userPaperReadState.findMany({
      where: { userId, entityType },
      select: { entityId: true },
      take: 2000,
    })
    return rows.map((r) => r.entityId)
  } catch {
    return []
  }
}

export async function setReadState(
  userId: string,
  entityType: "EXAM" | "PAPER",
  entityId: string,
  checked: boolean
): Promise<{ checked: boolean; entityId: string }> {
  if (isMemoryTestMode()) {
    const store = getMemoryEcoStore()
    const key = `${userId}:${entityType}`
    let bucket = store.readStates.get(key)
    if (!bucket) {
      bucket = new Map()
      store.readStates.set(key, bucket)
    }
    if (checked) bucket.set(entityId, Date.now())
    else bucket.delete(entityId)
    return { checked, entityId }
  }

  if (checked) {
    try {
      await prisma.userPaperReadState.upsert({
        where: {
          userId_entityType_entityId: { userId, entityType, entityId },
        },
        create: { userId, entityType, entityId, checkedAt: new Date() },
        update: { checkedAt: new Date() },
      })
    } catch (err) {
      if ((err as { code?: string })?.code !== "P2002") throw err
    }
  } else {
    await prisma.userPaperReadState.deleteMany({
      where: { userId, entityType, entityId },
    })
  }
  return { checked, entityId }
}

// ---------------------------------------------------------------------------
// 10. Multi-Lens Question Bank (Topic Guru + Authority/Faculty + Revision)
// ---------------------------------------------------------------------------

function inferAuthorityFromSource(sourceName: string): string {
  const s = sourceName.toLowerCase()
  if (s.includes("bcs") || s.includes("বিসিএস") || s.includes("psc")) return "BPSC / BCS"
  if (s.includes("iba")) return "IBA (DU)"
  if (s.includes("bibm") || s.includes("bank") || s.includes("ব্যাংক")) {
    return "Bangladesh Bank & BIBM"
  }
  if (s.includes("ntrca") || s.includes("নিবন্ধন")) return "NTRCA"
  if (s.includes("primary") || s.includes("প্রাথমিক") || s.includes("প্রাইমারি")) {
    return "DPE (Primary)"
  }
  if (s.includes("buet") || s.includes("engineering")) return "BUET / Engineering"
  if (s.includes("arts") || s.includes("du") || s.includes("বিশ্ববিদ্যালয়")) {
    return "Dhaka University / Faculty"
  }
  return "Ministry & Grade 9–20"
}

export async function getQuestionBankLenses(filters?: {
  q?: string | null
}): Promise<{
  topics: Array<{
    topicId: string
    topicName: string
    subjectId: string
    subjectName: string
    questionCount: number
  }>
  authorities: Array<{
    authority: string
    sourceNames: string[]
    questionCount: number
  }>
}> {
  const qLower = (filters?.q ?? "").trim().toLowerCase()

  if (isMemoryTestMode()) {
    const state = getPlatformState()
    const subById = new Map(state.subjects.map((s) => [s.id, s.name]))
    const topicCounts = new Map<string, number>()
    const authMap = new Map<string, { sources: Set<string>; count: number }>()

    for (const q of state.questions) {
      if (q.status !== "PUBLISHED") continue
      topicCounts.set(q.topicId, (topicCounts.get(q.topicId) ?? 0) + 1)
      const srcs = q.examSourceNames.length > 0 ? q.examSourceNames : ["General Model Test"]
      for (const src of srcs) {
        const auth = inferAuthorityFromSource(src)
        const curr = authMap.get(auth) ?? { sources: new Set<string>(), count: 0 }
        curr.sources.add(src)
        curr.count += 1
        authMap.set(auth, curr)
      }
    }

    const topics = state.topics
      .map((t) => ({
        topicId: t.id,
        topicName: t.name,
        subjectId: t.subjectId,
        subjectName: subById.get(t.subjectId) ?? "General",
        questionCount: topicCounts.get(t.id) ?? 0,
      }))
      .filter(
        (t) =>
          !qLower ||
          t.topicName.toLowerCase().includes(qLower) ||
          t.subjectName.toLowerCase().includes(qLower)
      )

    const authorities = Array.from(authMap.entries())
      .map(([authority, info]) => ({
        authority,
        sourceNames: Array.from(info.sources).slice(0, 8),
        questionCount: info.count,
      }))
      .filter(
        (a) =>
          !qLower ||
          a.authority.toLowerCase().includes(qLower) ||
          a.sourceNames.some((s) => s.toLowerCase().includes(qLower))
      )
      .sort((a, b) => b.questionCount - a.questionCount)

    return { topics, authorities }
  }

  const [dbTopics, dbSources] = await Promise.all([
    prisma.topic.findMany({
      where: { deletedAt: null, subject: { deletedAt: null } },
      include: {
        subject: { select: { id: true, name: true } },
        _count: { select: { questions: { where: { status: "PUBLISHED", deletedAt: null } } } },
      },
      orderBy: [{ subject: { order: "asc" } }, { order: "asc" }],
      take: 120,
    }),
    prisma.examSource.findMany({
      include: { _count: { select: { questions: true } } },
      take: 120,
    }),
  ])

  const topics = dbTopics
    .map((t) => ({
      topicId: t.id,
      topicName: t.name,
      subjectId: t.subject.id,
      subjectName: t.subject.name,
      questionCount: t._count.questions,
    }))
    .filter(
      (t) =>
        !qLower ||
        t.topicName.toLowerCase().includes(qLower) ||
        t.subjectName.toLowerCase().includes(qLower)
    )

  const authMap = new Map<string, { sources: Set<string>; count: number }>()
  for (const src of dbSources) {
    const auth = src.authority?.trim() || inferAuthorityFromSource(src.name)
    const curr = authMap.get(auth) ?? { sources: new Set<string>(), count: 0 }
    curr.sources.add(src.name)
    curr.count += src._count.questions
    authMap.set(auth, curr)
  }

  const authorities = Array.from(authMap.entries())
    .map(([authority, info]) => ({
      authority,
      sourceNames: Array.from(info.sources).slice(0, 8),
      questionCount: info.count,
    }))
    .filter(
      (a) =>
        !qLower ||
        a.authority.toLowerCase().includes(qLower) ||
        a.sourceNames.some((s) => s.toLowerCase().includes(qLower))
    )
    .sort((a, b) => b.questionCount - a.questionCount)

  return { topics, authorities }
}

export async function getQuestionsByTopicOrAuthority(params: {
  topicId?: string | null
  authority?: string | null
  limit?: number
}): Promise<
  Array<{
    id: string
    statement: string
    explanation: string
    difficulty: number
    topicName: string
    subjectName: string
    examSourceNames: string[]
    options: Array<{ optionKey: OptionKey; label: string; isCorrect: boolean; order: number }>
    crowdStats: QuestionCrowdStats
  }>
> {
  const limit = Math.max(1, Math.min(80, params.limit ?? 40))

  if (isMemoryTestMode()) {
    const state = getPlatformState()
    const reservedLiveIds = getSealedLiveQuestionIdsMem()
    const subById = new Map(state.subjects.map((s) => [s.id, s.name]))
    const topicById = new Map(state.topics.map((t) => [t.id, t]))

    return state.questions
      .filter((q) => {
        if (q.status !== "PUBLISHED" || reservedLiveIds.has(q.id)) return false
        if (params.topicId && q.topicId !== params.topicId) return false
        if (params.authority) {
          const srcs = q.examSourceNames.length > 0 ? q.examSourceNames : ["General Model Test"]
          if (!srcs.some((s) => inferAuthorityFromSource(s) === params.authority)) {
            return false
          }
        }
        return true
      })
      .slice(0, limit)
      .map((q) => {
        const topic = topicById.get(q.topicId)
        const correctKey =
          (q.options.find((o) => o.isCorrect)?.optionKey as OptionKey | undefined) ?? "A"
        return {
          id: q.id,
          statement: q.statement,
          explanation: q.explanation,
          difficulty: q.difficulty,
          topicName: topic?.name ?? "General",
          subjectName: topic ? (subById.get(topic.subjectId) ?? "General") : "General",
          examSourceNames: q.examSourceNames,
          options: q.options.map((o) => ({
            optionKey: o.optionKey,
            label: o.label,
            isCorrect: o.isCorrect,
            order: o.order,
          })),
          crowdStats: buildQuestionCrowdStats({
            totalAttempts: q.stats.totalAttempts,
            totalCorrect: q.stats.totalCorrect,
            totalSkipped: q.stats.totalSkipped,
            optionCounts: q.stats.optionCounts,
            correctOptionKey: correctKey,
          }),
        }
      })
  }

  let matchingSourceIds: string[] | undefined
  if (params.authority) {
    const allSrc = await prisma.examSource.findMany({
      select: { id: true, name: true, authority: true },
      take: 500,
    })
    matchingSourceIds = allSrc
      .filter((s) => (s.authority?.trim() || inferAuthorityFromSource(s.name)) === params.authority)
      .map((s) => s.id)
    if (matchingSourceIds.length === 0) return []
  }

  const rows = await prisma.question.findMany({
    where: {
      status: "PUBLISHED",
      deletedAt: null,
      AND: [excludeReservedLiveExamQuestionsWhere()],
      ...(params.topicId ? { topicId: params.topicId } : {}),
      ...(matchingSourceIds
        ? { examSources: { some: { examSourceId: { in: matchingSourceIds } } } }
        : {}),
    },
    include: {
      topic: { include: { subject: { select: { name: true } } } },
      options: { orderBy: { order: "asc" } },
      examSources: { include: { examSource: { select: { name: true } } } },
      stats: true,
    },
    take: limit,
    orderBy: { createdAt: "desc" },
  })

  return rows.map((q) => {
    const correctKey = (q.options.find((o) => o.isCorrect)?.optionKey ?? "A") as OptionKey
    return {
      id: q.id,
      statement: q.statement,
      explanation: q.explanation ?? "",
      difficulty: q.difficulty,
      topicName: q.topic.name,
      subjectName: q.topic.subject.name,
      examSourceNames: q.examSources.map((s) => s.examSource.name),
      options: q.options.map((o) => ({
        optionKey: o.optionKey as OptionKey,
        label: o.label,
        isCorrect: o.isCorrect,
        order: o.order,
      })),
      crowdStats: buildQuestionCrowdStats({
        totalAttempts: q.stats?.totalAttempts ?? 0,
        totalCorrect: q.stats?.totalCorrect ?? 0,
        totalSkipped: q.stats?.totalSkipped ?? 0,
        optionCounts: q.stats?.optionCounts,
        correctOptionKey: correctKey,
      }),
    }
  })
}
