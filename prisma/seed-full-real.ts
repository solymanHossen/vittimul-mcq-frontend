import "./load-env"
import { prisma } from "../lib/server/prisma"
import { hashPassword } from "../lib/server/crypto"
import { computeContentHash } from "../lib/engine/curriculum"
import {
  BANGLA_EXTRA_SUBJECTS,
  BANGLA_EXTRA_TOPICS,
  BANGLA_REAL_QUESTIONS,
  type SeedQuestionInput,
} from "./seed-bangla-data"
import { EXTENDED_BANGLA_QUESTIONS } from "./seed-extended-data"
import { BHITTIMUL_AND_EXTRA_QUESTIONS } from "./seed-bhittimul-questions"
import { REAL_VIDEO_LESSONS } from "./seed-videos"
import {
  classifyExamSource,
  computeRealisticQuestionStats,
} from "./seed-engagement"
import {
  DEFAULT_PROMO_COUPONS,
  DEFAULT_SUBSCRIPTION_PLANS,
} from "../lib/server/plan-service"
import {
  ALL_SEED_TOPIC_IDS,
  EXTRA_SUBJECTS,
  EXTRA_TOPICS,
  FULL_CATEGORIES,
} from "./seed-real-bank/taxonomy"
import { BATCH_01_BANGLA } from "./seed-real-bank/batch-01-bangla"
import { BATCH_02_BANGLADESH } from "./seed-real-bank/batch-02-bangladesh"
import { BATCH_03_INTERNATIONAL } from "./seed-real-bank/batch-03-international"
import { BATCH_04_ENGLISH } from "./seed-real-bank/batch-04-english"
import { BATCH_05_SCIENCE_ICT } from "./seed-real-bank/batch-05-science-ict"
import { BATCH_06_BANKING_GRADE11 } from "./seed-real-bank/batch-06-banking-grade11"
import { BATCH_07_MATH_MENTAL } from "./seed-real-bank/batch-07-math-mental"
import {
  LIVE_AND_ROUTINE_EXAMS,
  QUESTION_BANK_BLUEPRINT,
} from "./seed-real-bank/catalog-blueprint"
import type { ExamType, Prisma, TargetTrack, UserRole } from "../lib/generated/prisma/client"

function chunk<T>(arr: T[], size: number): T[][] {
  const out: T[][] = []
  for (let i = 0; i < arr.length; i += size) {
    out.push(arr.slice(i, i + size))
  }
  return out
}

function normStatement(s: string): string {
  return s.replace(/\s+/g, " ").trim().toLowerCase()
}

function shortId(prefix: string, idx: number, pad = 4): string {
  return `${prefix}${String(idx).padStart(pad, "0")}`
}

function seededRand(seed: number): () => number {
  let s = seed >>> 0
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0
    return s / 0x100000000
  }
}

function classifyTrackAndYear(name: string): {
  track: TargetTrack
  year: number | null
} {
  const base = classifyExamSource(name)
  if (
    name.includes("১১তম") ||
    name.includes("অডিটর") ||
    name.includes("খাদ্য পরিদর্শক") ||
    name.includes("সাব-ইন্সপেক্টর") ||
    name.includes("উপ-সহকারী প্রকৌশলী") ||
    name.toLowerCase().includes("grade 11")
  ) {
    return { track: "GENERAL", year: base.year }
  }
  return base
}

async function wipeLocalDatabase() {
  const dbUrl = process.env.DATABASE_URL ?? ""
  if (!dbUrl) {
    throw new Error("DATABASE_URL is not set.")
  }
  const parsed = new URL(dbUrl)
  const isLocalHost =
    parsed.hostname === "127.0.0.1" ||
    parsed.hostname === "localhost" ||
    parsed.hostname === "::1"

  if (!isLocalHost && process.env.ALLOW_REMOTE_WIPE !== "true") {
    throw new Error(
      `Refusing to wipe non-local host "${parsed.hostname}". Set ALLOW_REMOTE_WIPE=true only if intentional.`
    )
  }

  console.log(
    `Wiping all data tables in ${parsed.hostname}:${parsed.port || 3306}${parsed.pathname} (keeping _prisma_migrations)...`
  )

  const tableRows = await prisma.$queryRawUnsafe<Array<Record<string, string>>>(
    "SHOW TABLES"
  )
  const tables = tableRows
    .map((r) => Object.values(r)[0] ?? "")
    .filter((t) => t && t !== "_prisma_migrations")

  await prisma.$executeRawUnsafe("SET FOREIGN_KEY_CHECKS = 0")
  try {
    for (const table of tables) {
      await prisma.$executeRawUnsafe(`TRUNCATE TABLE \`${table}\``)
    }
  } finally {
    await prisma.$executeRawUnsafe("SET FOREIGN_KEY_CHECKS = 1")
  }
  console.log(`Truncated ${tables.length} tables cleanly.`)
}

const USER_SEEDS: Array<{
  id: string
  email: string
  phone: string
  name: string
  role: UserRole
  targetTrack: TargetTrack
  categoryCode: string
  contributorPoints: number
  streakDays: number
  studentCode: string
  dailyGoalMin: number
  hasPassword?: boolean
}> = [
  { id: "usr_student", email: "student@vittimul.com", phone: "+8801700000001", name: "Solyman Aspirant", role: "STUDENT", targetTrack: "BCS", categoryCode: "BCS", contributorPoints: 340, streakDays: 14, studentCode: "VTM-1001", dailyGoalMin: 45 },
  { id: "usr_admin", email: "admin@vittimul.com", phone: "+8801700000002", name: "System Administrator", role: "ADMIN", targetTrack: "BCS", categoryCode: "BCS", contributorPoints: 820, streakDays: 28, studentCode: "VTM-0002", dailyGoalMin: 60 },
  { id: "usr_teacher", email: "teacher@vittimul.com", phone: "+8801700000003", name: "Prof. Rafiqul Islam", role: "TEACHER", targetTrack: "BCS", categoryCode: "BCS", contributorPoints: 950, streakDays: 35, studentCode: "VTM-0003", dailyGoalMin: 60 },
  { id: "usr_mod", email: "moderator@vittimul.com", phone: "+8801700000004", name: "Nusrat Jahan (Moderator)", role: "MODERATOR", targetTrack: "BANK", categoryCode: "BANK", contributorPoints: 610, streakDays: 21, studentCode: "VTM-0004", dailyGoalMin: 45 },
  { id: "usr_super", email: "superadmin@vittimul.com", phone: "+8801700000005", name: "Super Administrator", role: "SUPER_ADMIN", targetTrack: "BCS", categoryCode: "BCS", contributorPoints: 1200, streakDays: 42, studentCode: "VTM-0001", dailyGoalMin: 60 },
  { id: "usr_p01", email: "baizid@vittimul.com", phone: "+8801700000101", name: "Baizid Hossen", role: "STUDENT", targetTrack: "BCS", categoryCode: "BCS", contributorPoints: 1420, streakDays: 32, studentCode: "VTM-1011", dailyGoalMin: 60 },
  { id: "usr_p02", email: "sourav@vittimul.com", phone: "+8801700000102", name: "Sourav Sarkar", role: "STUDENT", targetTrack: "BANK", categoryCode: "BANK", contributorPoints: 1180, streakDays: 24, studentCode: "VTM-1012", dailyGoalMin: 50 },
  { id: "usr_p03", email: "safi@vittimul.com", phone: "+8801700000103", name: "Safi Rahman", role: "STUDENT", targetTrack: "GENERAL", categoryCode: "GRADE_11_20", contributorPoints: 990, streakDays: 19, studentCode: "VTM-1013", dailyGoalMin: 45 },
  { id: "usr_p04", email: "habiba@vittimul.com", phone: "+8801700000104", name: "Umme Habiba", role: "STUDENT", targetTrack: "BCS", categoryCode: "BCS", contributorPoints: 860, streakDays: 16, studentCode: "VTM-1014", dailyGoalMin: 40 },
  { id: "usr_p05", email: "mahbub@vittimul.com", phone: "+8801700000105", name: "Mahbub Hasan", role: "STUDENT", targetTrack: "NTRCA", categoryCode: "NTRCA", contributorPoints: 740, streakDays: 15, studentCode: "VTM-1015", dailyGoalMin: 40 },
  { id: "usr_p06", email: "sohag@vittimul.com", phone: "+8801700000106", name: "Injamul Haq Sohag", role: "STUDENT", targetTrack: "BANK", categoryCode: "BANK", contributorPoints: 685, streakDays: 13, studentCode: "VTM-1016", dailyGoalMin: 35 },
  { id: "usr_p07", email: "badhon@vittimul.com", phone: "+8801700000107", name: "Riazul Karim Badhon", role: "STUDENT", targetTrack: "PRIMARY", categoryCode: "PRIMARY", contributorPoints: 620, streakDays: 11, studentCode: "VTM-1017", dailyGoalMin: 30 },
  { id: "usr_p08", email: "asif@vittimul.com", phone: "+8801700000108", name: "Asif Ahsan", role: "STUDENT", targetTrack: "GENERAL", categoryCode: "MEDICAL", contributorPoints: 575, streakDays: 10, studentCode: "VTM-1018", dailyGoalMin: 45 },
  { id: "usr_p09", email: "farhana@vittimul.com", phone: "+8801700000109", name: "Farhana Akter", role: "STUDENT", targetTrack: "NTRCA", categoryCode: "NTRCA", contributorPoints: 520, streakDays: 9, studentCode: "VTM-1019", dailyGoalMin: 30 },
  { id: "usr_p10", email: "tanvir@vittimul.com", phone: "+8801700000110", name: "Tanvir Ahmed", role: "STUDENT", targetTrack: "GENERAL", categoryCode: "GRADE_11_20", contributorPoints: 470, streakDays: 8, studentCode: "VTM-1020", dailyGoalMin: 35 },
  { id: "usr_p11", email: "mehedi@vittimul.com", phone: "+8801700000111", name: "Mehedi Hasan", role: "STUDENT", targetTrack: "GENERAL", categoryCode: "ADMISSION", contributorPoints: 430, streakDays: 7, studentCode: "VTM-1021", dailyGoalMin: 40 },
  { id: "usr_p12", email: "mim@vittimul.com", phone: "+8801700000112", name: "Sadia Islam Mim", role: "STUDENT", targetTrack: "PRIMARY", categoryCode: "PRIMARY", contributorPoints: 390, streakDays: 6, studentCode: "VTM-1022", dailyGoalMin: 30 },
  { id: "usr_mobile", email: "mobile_8801811223344@mobile.vittimul.local", phone: "+8801811223344", name: "Nusrat (Mobile OTP)", role: "STUDENT", targetTrack: "BCS", categoryCode: "BCS", contributorPoints: 210, streakDays: 5, studentCode: "VTM-1023", dailyGoalMin: 30, hasPassword: false },
]

function validateAndDedupeQuestions(rawBatches: SeedQuestionInput[]): SeedQuestionInput[] {
  const seenStmt = new Set<string>()
  const seenIds = new Set<string>()
  const clean: SeedQuestionInput[] = []
  let skippedDup = 0
  let skippedInvalid = 0

  for (const q of rawBatches) {
    const stmtKey = normStatement(q.statement)
    if (!stmtKey || seenStmt.has(stmtKey)) {
      skippedDup++
      continue
    }
    if (!ALL_SEED_TOPIC_IDS.has(q.topicId)) {
      skippedInvalid++
      continue
    }
    if (!Array.isArray(q.options) || q.options.length !== 4) {
      skippedInvalid++
      continue
    }
    const labels = new Set(q.options.map((o) => o.label.trim().toLowerCase()))
    const correctCount = q.options.filter((o) => o.isCorrect).length
    if (labels.size !== 4 || correctCount !== 1) {
      skippedInvalid++
      continue
    }
    const finalId =
      q.id.length <= 28 && !seenIds.has(q.id)
        ? q.id
        : shortId("q_", clean.length + 1, 5)
    seenStmt.add(stmtKey)
    seenIds.add(finalId)
    clean.push({
      ...q,
      id: finalId,
      statement: q.statement.trim(),
      explanation: (q.explanation || "").trim(),
      difficulty: Math.min(3, Math.max(1, q.difficulty || 2)),
    })
  }

  console.log(
    `Validated question bank: ${clean.length} unique verified MCQs (skipped ${skippedDup} duplicates, ${skippedInvalid} invalid).`
  )
  return clean
}

async function main() {
  const startMs = Date.now()
  await wipeLocalDatabase()

  // 1. Categories (11 categories incl. BCS, Bank, NTRCA, ১১তম গ্রেড ও ১১–২০তম গ্রেড, Primary, Non-Cadre, Admission, Medical, Engineering, HSC, General)
  await prisma.examCategory.createMany({
    data: FULL_CATEGORIES.map((c) => ({
      id: c.id,
      code: c.code,
      name: c.name,
      slug: c.slug,
      brandColor: c.brandColor,
      brandIcon: c.brandIcon,
      description: c.description,
      order: c.order,
      isActive: c.isActive,
    })),
  })
  const catIdByCode = new Map(FULL_CATEGORIES.map((c) => [c.code, c.id]))

  // 2. Users (18 accounts: Staff + Demo Aspirant + 12 Peers + Mobile OTP)
  const [studentHash, adminHash, teacherHash, modHash, superHash, peerHash] =
    await Promise.all([
      hashPassword(process.env.SEED_STUDENT_PASSWORD || "Student123!"),
      hashPassword(process.env.SEED_ADMIN_PASSWORD || "Admin123!"),
      hashPassword(process.env.SEED_TEACHER_PASSWORD || "Teacher123!"),
      hashPassword(process.env.SEED_MODERATOR_PASSWORD || "Moderator123!"),
      hashPassword(process.env.SEED_SUPERADMIN_PASSWORD || "SuperAdmin123!"),
      hashPassword(process.env.SEED_PEER_PASSWORD || "PeerPass123!"),
    ])

  const hashFor = (role: UserRole, email: string) => {
    if (email === "student@vittimul.com") return studentHash
    if (role === "SUPER_ADMIN") return superHash
    if (role === "ADMIN") return adminHash
    if (role === "TEACHER") return teacherHash
    if (role === "MODERATOR") return modHash
    return peerHash
  }

  await prisma.user.createMany({
    data: USER_SEEDS.map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      phone: u.phone,
      passwordHash: hashFor(u.role, u.email),
      role: u.role,
      targetTrack: u.targetTrack,
      categoryId: catIdByCode.get(u.categoryCode) ?? null,
      studentCode: u.studentCode,
      referralCode: `REF${u.studentCode.replace("VTM-", "")}`,
      dailyGoalMin: u.dailyGoalMin,
      contributorPoints: u.contributorPoints,
      streakDays: u.streakDays,
      isActive: true,
      emailVerified: true,
      emailVerifiedAt: new Date(),
      phoneVerifiedAt: new Date(),
      hasPassword: u.hasPassword ?? true,
      onboardingCompleted: true,
      profileCompletedAt: new Date(),
      lastActiveAt: new Date(),
    })),
  })

  // 3. Subjects (14) & Topics (45) & Prerequisites
  const allSubjects = [...BANGLA_EXTRA_SUBJECTS, ...EXTRA_SUBJECTS]
  const allTopics = [...BANGLA_EXTRA_TOPICS, ...EXTRA_TOPICS]
  const topicToSubject = new Map(allTopics.map((t) => [t.id, t.subjectId]))

  await prisma.subject.createMany({
    data: allSubjects.map((s) => ({
      id: s.id,
      name: s.name,
      slug: s.slug,
      order: s.order,
    })),
  })
  await prisma.topic.createMany({
    data: allTopics.map((t) => ({
      id: t.id,
      subjectId: t.subjectId,
      name: t.name,
      slug: t.slug,
      description: t.description,
      order: t.order,
    })),
  })
  const prereqPairs: Array<[string, string]> = [
    ["top_bn_gram", "top_bn_phon"],
    ["top_bn_lit", "top_bn_med"],
    ["top_en_voice", "top_en_gram"],
    ["top_math_work", "top_math_pct"],
    ["top_bank_fin", "top_bank_mon"],
    ["top_ict_net", "top_ict_hw"],
    ["top_phys_wave", "top_phys_mech"],
    ["top_chem_org", "top_chem_bond"],
    ["top_bio_human", "top_bio_cell"],
    ["top_ped_acc", "top_math_pct"],
  ]
  await prisma.topicPrerequisite.createMany({
    data: prereqPairs.map(([topicId, prerequisiteId]) => ({
      topicId,
      prerequisiteId,
    })),
  })

  // 4. Real Video Lessons (25 verified YouTube lessons incl. @Bhittimul)
  const validVideoIds = new Set(REAL_VIDEO_LESSONS.map((v) => v.id))
  await prisma.videoLesson.createMany({
    data: REAL_VIDEO_LESSONS.map((v) => ({
      id: v.id,
      youtubeVideoId: v.youtubeVideoId,
      title: v.title,
      durationSec: v.durationSec,
      topicId: v.topicId,
      publishedAt: new Date(v.publishedAt),
    })),
  })

  // 5. Confusion Groups (10 high-yield comparison groups)
  const confusionGroups = [
    { id: "cg_const_7", title: "সংবিধানের অনুচ্ছেদ ৭, ৭ক ও ৭খ", comparisonNote: "৭ = সংবিধানের প্রাধান্য; ৭ক = বাতিল/স্থগিতকরণ অপরাধ; ৭খ = মৌলিক বিধান সংশোধন অযোগ্য।" },
    { id: "cg_const_eq", title: "অনুচ্ছেদ ২৭ বনাম ২৮ (সমতা ও বৈষম্য)", comparisonNote: "২৭ = আইনের দৃষ্টিতে সমতা; ২৮ = ধর্ম-গোষ্ঠী-বর্ণ-নারী-পুরুষভেদে বৈষম্য নিষেধ।" },
    { id: "cg_lib_dates", title: "মুজিবনগর সরকার: গঠন বনাম শপথ", comparisonNote: "গঠিত ১০ এপ্রিল ১৯৭১; শপথ গ্রহণ ১৭ এপ্রিল ১৯৭১ (মেহেরপুর বৈদ্যনাথতলা)।" },
    { id: "cg_bn_drama", title: "নবান্ন, কবর, নীলদর্পণ ও বহিপীর", comparisonNote: "নবান্ন = বিজন ভট্টাচার্য; কবর = মুনীর চৌধুরী; নীলদর্পণ = দীনবন্ধু মিত্র; বহিপীর = সৈয়দ ওয়ালীউল্লাহ।" },
    { id: "cg_bank_rate", title: "CRR, SLR ও Repo Rate", comparisonNote: "CRR = নগদ জমা অনুপাত; SLR = সংবিধিবদ্ধ তারল্য অনুপাত; Repo = কেন্দ্রীয় ব্যাংক থেকে স্বল্পমেয়াদি ধারের সুদহার।" },
    { id: "cg_math_si_ci", title: "সরল মুনাফা বনাম চক্রবৃদ্ধি মুনাফা", comparisonNote: "সরল: I = Pnr/100; চক্রবৃদ্ধি: A = P(1+r/100)^n, মুনাফা = A − P।" },
    { id: "cg_bio_cell", title: "মাইটোকন্ড্রিয়া বনাম রাইবোজোম", comparisonNote: "মাইটোকন্ড্রিয়া = শক্তিঘর (ATP); রাইবোজোম = প্রোটিন ফ্যাক্টরি।" },
    { id: "cg_ict_mem", title: "RAM বনাম ROM বনাম Cache", comparisonNote: "RAM = অস্থায়ী প্রধান মেমোরি; ROM = স্থায়ী; Cache = CPU ও RAM এর মাঝে অতি দ্রুত বাফার।" },
    { id: "cg_en_prep", title: "Die of / from / for / by", comparisonNote: "রোগে মারা গেলে of; কারণে/অভাবে from; দেশের জন্য for; দুর্ঘটনায় by।" },
    { id: "cg_grade11_doc", title: "প্রজ্ঞাপন, পরিপত্র ও আধা-সরকারি পত্র", comparisonNote: "প্রজ্ঞাপন = গেজেটে প্রকাশিত সরকারি আদেশ; পরিপত্র = নির্দেশনামূলক সাধারণ পত্র; DO = কর্মকর্তার ব্যক্তিগত গুরুত্বের চিঠি।" },
  ]
  await prisma.confusionGroup.createMany({ data: confusionGroups })

  // 6. Validate & Bulk Insert ALL Unique Questions + Options + Stats + Sources + Revisions
  const rawQuestions: SeedQuestionInput[] = [
    ...BANGLA_REAL_QUESTIONS,
    ...EXTENDED_BANGLA_QUESTIONS,
    ...BHITTIMUL_AND_EXTRA_QUESTIONS,
    ...BATCH_01_BANGLA,
    ...BATCH_02_BANGLADESH,
    ...BATCH_03_INTERNATIONAL,
    ...BATCH_04_ENGLISH,
    ...BATCH_05_SCIENCE_ICT,
    ...BATCH_06_BANKING_GRADE11,
    ...BATCH_07_MATH_MENTAL,
  ]
  const questions = validateAndDedupeQuestions(rawQuestions)

  // Ensure unique ExamSource rows first
  const allSourceNames = new Set<string>()
  for (const q of questions) {
    for (const s of q.examSourceNames ?? []) {
      const trimmed = s.trim()
      if (trimmed) allSourceNames.add(trimmed)
    }
  }
  const sourceList = [...allSourceNames].map((name, idx) => {
    const c = classifyTrackAndYear(name)
    return {
      id: shortId("src_", idx + 1, 4),
      name: name.slice(0, 120),
      track: c.track,
      year: c.year,
      authority:
        c.track === "BCS"
          ? "BPSC"
          : c.track === "BANK"
            ? "Bangladesh Bank / BS"
            : c.track === "NTRCA"
              ? "NTRCA"
              : c.track === "PRIMARY"
                ? "DPE"
                : "Govt / University",
    }
  })
  const sourceIdByName = new Map(sourceList.map((s) => [s.name, s.id]))
  for (const part of chunk(sourceList, 100)) {
    await prisma.examSource.createMany({ data: part })
  }

  // Questions
  const now = new Date()
  const qRows = questions.map((q) => {
    const hash = computeContentHash(
      q.statement,
      q.options.map((o) => o.label)
    )
    return {
      id: q.id,
      topicId: q.topicId,
      videoId: q.videoId && validVideoIds.has(q.videoId) ? q.videoId : null,
      videoStartSec: q.videoStartSec ?? null,
      videoEndSec: q.videoEndSec ?? null,
      isVideoCheckpoint: Boolean(q.isVideoCheckpoint),
      statement: q.statement,
      explanation: q.explanation,
      difficulty: q.difficulty,
      contentHash: hash,
      activeMarker: true,
      status: "PUBLISHED" as const,
      latestVersion: 1,
      createdById: "usr_teacher",
      reviewedById: "usr_admin",
      reviewedAt: now,
    }
  })
  for (const part of chunk(qRows, 250)) {
    await prisma.question.createMany({ data: part })
  }

  // Options
  const optRows = questions.flatMap((q) =>
    q.options.map((opt) => ({
      questionId: q.id,
      optionKey: opt.optionKey,
      label: opt.label,
      explanation: opt.explanation ?? null,
      isCorrect: opt.isCorrect,
      order: opt.order,
    }))
  )
  for (const part of chunk(optRows, 500)) {
    await prisma.option.createMany({ data: part })
  }

  // Question Stats
  const statsRows = questions.map((q) => {
    const st = computeRealisticQuestionStats(q.id, q.difficulty)
    return {
      questionId: q.id,
      totalAttempts: st.totalAttempts,
      totalCorrect: st.totalCorrect,
      totalTimeSec: BigInt(st.totalAttempts * st.avgTimeSec),
    }
  })
  for (const part of chunk(statsRows, 300)) {
    await prisma.questionStats.createMany({ data: part })
  }

  // Question <-> ExamSource links
  const qSrcRows: Array<{ questionId: string; examSourceId: string }> = []
  for (const q of questions) {
    const seenForQ = new Set<string>()
    for (const sName of q.examSourceNames ?? []) {
      const sid = sourceIdByName.get(sName.trim())
      if (sid && !seenForQ.has(sid)) {
        seenForQ.add(sid)
        qSrcRows.push({ questionId: q.id, examSourceId: sid })
      }
    }
  }
  for (const part of chunk(qSrcRows, 500)) {
    await prisma.questionExamSource.createMany({ data: part })
  }

  // Question Revisions (v1 for every published question)
  const qRevIdByQid = new Map<string, string>()
  const qRevRows = questions.map((q, idx) => {
    const revId = shortId("qr_", idx + 1, 5)
    qRevIdByQid.set(q.id, revId)
    return {
      id: revId,
      questionId: q.id,
      version: 1,
      statement: q.statement,
      explanation: q.explanation,
      options: q.options as unknown as object,
      metadata: { difficulty: q.difficulty, topicId: q.topicId },
    }
  })
  for (const part of chunk(qRevRows, 250)) {
    await prisma.questionRevision.createMany({ data: part })
  }

  // 7. Helper to pick distinct topic-balanced questions for any exam
  const rng = seededRand(20270101)
  const questionsBySubject = new Map<string, SeedQuestionInput[]>()
  const questionsByTopic = new Map<string, SeedQuestionInput[]>()
  for (const q of questions) {
    const sid = topicToSubject.get(q.topicId)
    if (sid) {
      if (!questionsBySubject.has(sid)) questionsBySubject.set(sid, [])
      questionsBySubject.get(sid)!.push(q)
    }
    if (!questionsByTopic.has(q.topicId)) questionsByTopic.set(q.topicId, [])
    questionsByTopic.get(q.topicId)!.push(q)
  }

  const pickQuestions = (
    subjectIds: string[],
    topicIds: string[] | undefined,
    targetCount: number,
    seedOffset: number
  ): SeedQuestionInput[] => {
    const picked: SeedQuestionInput[] = []
    const usedIds = new Set<string>()
    let pools: SeedQuestionInput[][] = []

    if (topicIds && topicIds.length > 0) {
      pools = topicIds
        .map((tid) => questionsByTopic.get(tid) ?? [])
        .filter((p) => p.length > 0)
    } else {
      pools = subjectIds
        .map((sid) => questionsBySubject.get(sid) ?? [])
        .filter((p) => p.length > 0)
    }
    if (pools.length === 0) pools = [questions]

    // Round-robin across pools starting at deterministic offset for balanced subject coverage
    let round = 0
    while (picked.length < targetCount && round < targetCount * 3) {
      const pool = pools[(round + seedOffset) % pools.length]!
      const idx = (Math.floor(round / pools.length) + seedOffset * 7) % pool.length
      const candidate = pool[idx]!
      if (!usedIds.has(candidate.id)) {
        usedIds.add(candidate.id)
        picked.push(candidate)
      }
      round++
    }
    // Fill any remaining slots from entire bank
    if (picked.length < targetCount) {
      for (let i = 0; i < questions.length && picked.length < targetCount; i++) {
        const c = questions[(i + seedOffset * 13) % questions.length]!
        if (!usedIds.has(c.id)) {
          usedIds.add(c.id)
          picked.push(c)
        }
      }
    }
    return picked
  }

  // 8. Build Question Bank Folders, Canonical Papers, Archived/Practice/Live/Scheduled Exams
  const examRows: Prisma.ExamCreateManyInput[] = []
  const examRevRows: Prisma.ExamRevisionCreateManyInput[] = []
  const examQRows: Prisma.ExamQuestionCreateManyInput[] = []
  const examRevQRows: Prisma.ExamRevisionQuestionCreateManyInput[] = []
  const archiveEvents: Prisma.ExamArchiveEventCreateManyInput[] = []
  const paperRows: Prisma.QuestionBankPaperCreateManyInput[] = []

  const examIdBySlug = new Map<string, string>()
  const examRevIdByExamId = new Map<string, string>()
  const examQuestionsByExamId = new Map<string, SeedQuestionInput[]>()
  const rqIdByExamPos = new Map<string, string>()
  let erqSeq = 1

  const registerExam = (opts: {
    id: string
    title: string
    slug: string
    categoryCode: string
    targetTrack: TargetTrack
    subjectId: string | null
    type: ExamType
    status: "LIVE" | "SCHEDULED" | "PUBLISHED" | "ARCHIVED"
    durationMin: number
    negativeMarkCenti: number
    difficulty: number
    archiveYear?: number | null
    archiveSession?: string | null
    seasonTag?: string | null
    startsAt?: Date | null
    endsAt?: Date | null
    videoLessonId?: string | null
    requireVideoBeforeExam?: boolean
    minVideoWatchPercent?: number
    pickedQuestions: SeedQuestionInput[]
    totalAttempts: number
  }) => {
    const revId = `er_${opts.id.slice(0, 26)}`
    const avgPct = 0.56 + rng() * 0.18
    const topPct = 0.86 + rng() * 0.12
    const avgScoreCenti = Math.round(opts.pickedQuestions.length * 100 * avgPct)
    const topScoreCenti = Math.round(opts.pickedQuestions.length * 100 * topPct)

    examRows.push({
      id: opts.id,
      title: opts.title,
      slug: opts.slug,
      activeMarker: true,
      type: opts.type,
      visibility: "PUBLIC",
      targetTrack: opts.targetTrack,
      categoryId: catIdByCode.get(opts.categoryCode) ?? null,
      subjectId: opts.subjectId,
      status: opts.status,
      latestVersion: 1,
      durationMin: opts.durationMin,
      marksPerCorrectCenti: 100,
      negativeMarkCenti: opts.negativeMarkCenti,
      cutoffMarkCenti: Math.round(opts.pickedQuestions.length * 100 * 0.6),
      supportsOmr: true,
      omrExtraMin: 15,
      seasonTag: opts.seasonTag ?? null,
      difficulty: opts.difficulty,
      archiveYear: opts.archiveYear ?? null,
      archiveSession: opts.archiveSession ?? null,
      archivedAt: opts.status === "ARCHIVED" ? new Date(Date.now() - Math.floor(rng() * 60 + 5) * 86_400_000) : null,
      archivedById: opts.status === "ARCHIVED" ? "usr_admin" : null,
      archiveReason: opts.status === "ARCHIVED" ? "Official past exam preserved in archive for unlimited practice." : null,
      questionCount: opts.pickedQuestions.length,
      totalAttempts: opts.totalAttempts,
      rankedAttempts: Math.round(opts.totalAttempts * 0.65),
      avgScoreCenti,
      topScoreCenti,
      bookmarkCount: Math.floor(15 + rng() * 140),
      hasSolutions: true,
      videoLessonId: opts.videoLessonId ?? null,
      requireVideoBeforeExam: opts.requireVideoBeforeExam ?? false,
      minVideoWatchPercent: opts.minVideoWatchPercent ?? 80,
      startsAt: opts.startsAt ?? null,
      endsAt: opts.endsAt ?? null,
      shuffleQuestions: true,
      shuffleOptions: true,
      createdById: "usr_teacher",
    })

    examRevRows.push({
      id: revId,
      examId: opts.id,
      version: 1,
      title: opts.title,
      durationMin: opts.durationMin,
      marksPerCorrectCenti: 100,
      negativeMarkCenti: opts.negativeMarkCenti,
      shuffleQuestions: true,
      shuffleOptions: true,
      startsAt: opts.startsAt ?? null,
      endsAt: opts.endsAt ?? null,
    })

    opts.pickedQuestions.forEach((q, pos) => {
      const rqId = shortId("erq_", erqSeq++, 6)
      examQRows.push({
        examId: opts.id,
        questionId: q.id,
        order: pos + 1,
      })
      examRevQRows.push({
        id: rqId,
        examRevisionId: revId,
        questionRevisionId: qRevIdByQid.get(q.id)!,
        position: pos + 1,
      })
      rqIdByExamPos.set(`${opts.id}:${pos + 1}`, rqId)
    })

    if (opts.status === "ARCHIVED") {
      archiveEvents.push({
        examId: opts.id,
        action: "ARCHIVED",
        fromStatus: "PUBLISHED",
        toStatus: "ARCHIVED",
        reason: "Published to verified Exam Archive",
        actorId: "usr_admin",
        snapshotStats: {
          totalAttempts: opts.totalAttempts,
          avgScoreCenti,
          topScoreCenti,
        },
      })
    }

    examIdBySlug.set(opts.slug, opts.id)
    examRevIdByExamId.set(opts.id, revId)
    examQuestionsByExamId.set(opts.id, opts.pickedQuestions)
  }

  // 8a. Live, Scheduled & Practice Exams
  LIVE_AND_ROUTINE_EXAMS.forEach((ex, idx) => {
    const picked = pickQuestions(ex.subjectIds, ex.topicIds, ex.questionCount, idx + 1)
    const startsAt =
      ex.offsetStartHours !== undefined
        ? new Date(Date.now() + ex.offsetStartHours * 3600_000)
        : null
    const endsAt =
      ex.offsetEndHours !== undefined
        ? new Date(Date.now() + ex.offsetEndHours * 3600_000)
        : null

    registerExam({
      id: ex.id,
      title: ex.title,
      slug: ex.slug,
      categoryCode: ex.categoryCode,
      targetTrack: ex.targetTrack,
      subjectId: ex.subjectIds.length === 1 ? ex.subjectIds[0]! : null,
      type: ex.type,
      status: ex.window,
      durationMin: ex.durationMin,
      negativeMarkCenti: ex.negativeMarkCenti,
      difficulty: ex.difficulty,
      seasonTag: ex.batchLabel ?? null,
      startsAt,
      endsAt,
      videoLessonId: ex.videoLessonId && validVideoIds.has(ex.videoLessonId) ? ex.videoLessonId : null,
      requireVideoBeforeExam: ex.requireVideoBeforeExam,
      minVideoWatchPercent: ex.minVideoWatchPercent,
      pickedQuestions: picked,
      totalAttempts: ex.window === "LIVE" ? 420 + idx * 95 : ex.window === "SCHEDULED" ? 0 : 180 + idx * 42,
    })
  })

  // 8b. Question Bank Folders + Canonical Exams + Papers
  const folderById = new Map(QUESTION_BANK_BLUEPRINT.map((f) => [f.id, f]))
  const getFolderMeta = (folder: (typeof QUESTION_BANK_BLUEPRINT)[number]) => {
    const chain: string[] = []
    let cur: typeof folder | undefined = folder
    while (cur) {
      chain.unshift(cur.id)
      cur = cur.parentId ? folderById.get(cur.parentId) : undefined
    }
    return { path: `/${chain.join("/")}/`, depth: Math.max(0, chain.length - 1) }
  }
  const orderedFolders = [...QUESTION_BANK_BLUEPRINT].sort(
    (a, b) => getFolderMeta(a).depth - getFolderMeta(b).depth
  )

  const folderRows: Prisma.QuestionBankFolderCreateManyInput[] = []
  let paperSeq = 1
  for (const folder of orderedFolders) {
    const meta = getFolderMeta(folder)
    const childCount = QUESTION_BANK_BLUEPRINT.filter((c) => c.parentId === folder.id).length
    let folderTotalQuestions = 0

    for (const p of folder.papers) {
      const picked = pickQuestions(p.subjectIds, p.topicIds, p.questionCount, paperSeq + 20)
      folderTotalQuestions += picked.length
      const canonicalExamId = `ex_${p.id}`
      const targetTrack: TargetTrack =
        folder.category === "BCS"
          ? "BCS"
          : folder.category === "BANK"
            ? "BANK"
            : folder.category === "NTRCA"
              ? "NTRCA"
              : folder.category === "PRIMARY"
                ? "PRIMARY"
                : "GENERAL"

      registerExam({
        id: canonicalExamId,
        title: `${p.title} — ${p.sourceTag}`,
        slug: `qb-${p.id.replace(/_/g, "-")}`,
        categoryCode: folder.category,
        targetTrack,
        subjectId: p.subjectIds.length === 1 ? p.subjectIds[0]! : null,
        type: p.examMode === "ARCHIVE" ? "LIVE_MODEL_TEST" : "PRACTICE",
        status: p.examMode === "ARCHIVE" ? "ARCHIVED" : "PUBLISHED",
        durationMin: p.durationMin,
        negativeMarkCenti: p.negativeMarkCenti ?? (folder.category === "BCS" ? 50 : 25),
        difficulty: folder.category === "BANK" || folder.category === "MEDICAL" ? 3 : 2,
        archiveYear: p.yearNum ?? null,
        archiveSession: p.year,
        seasonTag: p.sourceTag,
        pickedQuestions: picked,
        totalAttempts: p.examMode === "ARCHIVE" ? 520 + Math.floor(rng() * 1400) : 210 + Math.floor(rng() * 640),
      })

      paperRows.push({
        id: p.id,
        folderId: folder.id,
        examId: canonicalExamId,
        title: p.title,
        subtitle: p.subtitle,
        unitCode: p.unitCode,
        year: p.year,
        questionCount: picked.length,
        durationMin: p.durationMin,
        sourceTag: p.sourceTag,
        subjectIds: p.subjectIds,
        isPracticeExam: true,
        order: paperSeq++,
      })
    }

    folderRows.push({
      id: folder.id,
      parentId: folder.parentId,
      categoryId: catIdByCode.get(folder.category) ?? null,
      name: folder.name,
      slug: folder.slug,
      shortCode: folder.shortCode,
      category: folder.category,
      subtitle: folder.subtitle,
      path: meta.path,
      depth: meta.depth,
      childFolderCount: childCount,
      paperCount: folder.papers.length,
      totalQuestions: folderTotalQuestions,
      order: folder.order,
    })
  }

  for (const part of chunk(examRows, 50)) await prisma.exam.createMany({ data: part })
  for (const part of chunk(examRevRows, 50)) await prisma.examRevision.createMany({ data: part })
  for (const part of chunk(examQRows, 500)) await prisma.examQuestion.createMany({ data: part })
  for (const part of chunk(examRevQRows, 500)) await prisma.examRevisionQuestion.createMany({ data: part })
  if (archiveEvents.length > 0) await prisma.examArchiveEvent.createMany({ data: archiveEvents })
  await prisma.questionBankFolder.createMany({ data: folderRows })
  await prisma.questionBankPaper.createMany({ data: paperRows })

  // 9. Realistic Attempts, AttemptQuestions, Topic Mastery, FSRS Progress, Bookmarks
  const sampleArchivedExamIds = [
    "ex_p_bcs_46",
    "ex_p_bcs_45",
    "ex_p_bb_ad_24",
    "ex_p_ntrca_18_col",
    "ex_p_g11_auditor_24",
    "ex_p_g11_si_24",
    "ex_p_pri_24_1",
    "ex_p_du_b_24",
  ].filter((id) => examQuestionsByExamId.has(id))

  const studentAndPeers = ["usr_student", "usr_p01", "usr_p02", "usr_p03", "usr_p04", "usr_p05"]
  const topicAgg = new Map<string, { answered: number; correct: number; timeSec: number }>()
  const progressMap = new Map<string, { correct: number; wrong: number; lastSeen: Date }>()
  let attSeq = 1

  for (const uid of studentAndPeers) {
    const examsForUser = uid === "usr_student" ? sampleArchivedExamIds : sampleArchivedExamIds.slice(0, 4)
    for (const examId of examsForUser) {
      const exQs = examQuestionsByExamId.get(examId) ?? []
      if (exQs.length === 0) continue
      const revId = examRevIdByExamId.get(examId)!
      const sliceCount = Math.min(exQs.length, 25)
      const attemptId = shortId("att_", attSeq++, 4)
      let correct = 0
      let wrong = 0
      let skipped = 0
      const startedAt = new Date(Date.now() - Math.floor(rng() * 14 + 1) * 86_400_000)
      const aqData: Prisma.AttemptQuestionCreateManyInput[] = []

      for (let i = 0; i < sliceCount; i++) {
        const q = exQs[i]!
        const rqId = rqIdByExamPos.get(`${examId}:${i + 1}`)!
        const correctOpt = q.options.find((o) => o.isCorrect)!
        const wrongOpts = q.options.filter((o) => !o.isCorrect)
        const r = rng()
        const isSkip = r < 0.08
        const isRight = !isSkip && r < (uid === "usr_p01" ? 0.84 : 0.72)
        const chosen = isSkip
          ? null
          : isRight
            ? correctOpt.optionKey
            : wrongOpts[Math.floor(rng() * wrongOpts.length)]!.optionKey
        const timeSec = 12 + Math.floor(rng() * 28)

        if (isSkip) skipped++
        else if (isRight) correct++
        else wrong++

        if (uid === "usr_student") {
          const prevT = topicAgg.get(q.topicId) ?? { answered: 0, correct: 0, timeSec: 0 }
          if (!isSkip) {
            prevT.answered++
            if (isRight) prevT.correct++
            prevT.timeSec += timeSec
            topicAgg.set(q.topicId, prevT)

            const prevP = progressMap.get(q.id) ?? { correct: 0, wrong: 0, lastSeen: startedAt }
            if (isRight) prevP.correct++
            else prevP.wrong++
            progressMap.set(q.id, prevP)
          }
        }

        aqData.push({
          attemptId,
          revisionQuestionId: rqId,
          position: i + 1,
          optionOrder: ["A", "B", "C", "D"],
          selectedOptionKey: chosen,
          firstSelectedOptionKey: chosen,
          isCorrect: isSkip ? null : isRight,
          awardedMarksCenti: isSkip ? 0 : isRight ? 100 : -25,
          timeSpentSec: timeSec,
        })
      }

      const finalScoreCenti = correct * 100 - wrong * 25
      await prisma.examAttempt.create({
        data: {
          id: attemptId,
          userId: uid,
          examId,
          examRevisionId: revId,
          isRanked: true,
          isArchivePractice: true,
          status: "SUBMITTED",
          startedAt,
          expiresAt: new Date(startedAt.getTime() + 45 * 60_000),
          submittedAt: new Date(startedAt.getTime() + 24 * 60_000),
          durationSec: 1440,
          totalCorrect: correct,
          totalWrong: wrong,
          totalSkipped: skipped,
          finalScoreCenti,
          whatIfNoGuessScoreCenti: Math.min(sliceCount * 100, finalScoreCenti + wrong * 25),
          secondThoughtLossCenti: Math.floor(rng() * 50),
        },
      })
      await prisma.attemptQuestion.createMany({ data: aqData })
    }
  }

  // Topic Mastery for Demo Student
  await prisma.userTopicMastery.createMany({
    data: [...topicAgg.entries()].map(([topicId, st]) => ({
      userId: "usr_student",
      topicId,
      totalAnswered: st.answered,
      totalCorrect: st.correct,
      totalTimeSec: st.timeSec,
      masteryScore: st.answered > 0 ? Math.round((st.correct / st.answered) * 100) : 0,
    })),
  })

  // FSRS UserQuestionProgress (mix of DUE right now and scheduled future!)
  const progressRows: Prisma.UserQuestionProgressCreateManyInput[] = []
  let pIdx = 0
  for (const [questionId, st] of progressMap.entries()) {
    const isDue = pIdx < 22 || st.wrong > 0
    progressRows.push({
      userId: "usr_student",
      questionId,
      schedulerVersion: "fsrs-v1",
      repetitions: st.wrong > 0 ? 1 : 2,
      intervalDays: isDue ? 1 : 4,
      easeFactor: st.wrong > 0 ? 2.1 : 2.5,
      stability: st.wrong > 0 ? 0.8 : 4.2,
      difficulty: st.wrong > 0 ? 6.2 : 4.1,
      mistakeCount: st.wrong,
      isBookmarked: pIdx % 6 === 0,
      nextReviewAt: isDue
        ? new Date(Date.now() - (pIdx + 1) * 3600_000)
        : new Date(Date.now() + (pIdx % 5 + 2) * 86_400_000),
      lastReviewedAt: st.lastSeen,
      lastSeenAt: st.lastSeen,
    })
    pIdx++
  }
  if (progressRows.length > 0) {
    await prisma.userQuestionProgress.createMany({ data: progressRows })
  }

  // Exam Bookmarks & Paper Read States
  await prisma.examBookmark.createMany({
    data: sampleArchivedExamIds.slice(0, 4).map((examId) => ({
      userId: "usr_student",
      examId,
    })),
  })
  await prisma.userPaperReadState.createMany({
    data: ["p_bcs_46", "p_bcs_45", "p_bb_ad_24", "p_ntrca_18_col", "p_g11_auditor_24"].map(
      (paperId) => ({
        userId: "usr_student",
        entityType: "PAPER",
        entityId: paperId,
      })
    ),
  })

  // 30-day Daily Learning Activity Heatmap
  const activityRows = []
  for (let offset = 29; offset >= 0; offset--) {
    const day = new Date()
    day.setUTCHours(0, 0, 0, 0)
    day.setUTCDate(day.getUTCDate() - offset)
    const count = offset % 7 === 4 ? 0 : 12 + Math.floor(rng() * 38)
    if (count === 0) continue
    activityRows.push({
      userId: "usr_student",
      day,
      studySec: count * 42,
      questionsAnswered: count,
      reviewsCompleted: Math.floor(count * 0.45),
    })
  }
  await prisma.dailyLearningActivity.createMany({ data: activityRows })

  // 10. Official Study Decks & Cards (FSRS spaced review)
  const deckDefs = [
    { id: "dk_bcs_core", name: "BCS High-Yield Essentials", categoryCode: "BCS", desc: "সংবিধান, মুক্তিযুদ্ধ, সাহিত্য ও আন্তর্জাতিক হাই-ইয়েল্ড রিভিশন।", color: "#0d6e5b", icon: "landmark", subjects: ["sub_bd", "sub_bn", "sub_intl"], count: 30 },
    { id: "dk_bank_fast", name: "Bank AD & Monetary Policy", categoryCode: "BANK", desc: "কেন্দ্রীয় ব্যাংকিং, লাভ-ক্ষতি, সুদকষা ও ইংরেজি Vocabulary।", color: "#1d4ed8", icon: "building-2", subjects: ["sub_econ", "sub_math", "sub_en"], count: 25 },
    { id: "dk_g11_admin", name: "১১তম গ্রেড আইন, BSR ও অডিট", categoryCode: "GRADE_11_20", desc: "সরকারি চাকরি আইন, সচিবালয় নির্দেশমালা ও হিসাববিজ্ঞান।", color: "#b45309", icon: "briefcase", subjects: ["sub_ped"], count: 25 },
    { id: "dk_ntrca_pri", name: "NTRCA & Primary Pedagogy", categoryCode: "NTRCA", desc: "শিক্ষানীতি, ব্লুমস ট্যাক্সোনমি, বাংলা ব্যাকরণ ও দৈনন্দিন বিজ্ঞান।", color: "#7c3aed", icon: "award", subjects: ["sub_ped", "sub_sci", "sub_bn"], count: 20 },
    { id: "dk_med_sci", name: "Medical Bio & Chem Rapid Deck", categoryCode: "MEDICAL", desc: "কোষ, মানবদেহ, জৈব রসায়ন ও রোগ-ভিটামিন রিভিশন।", color: "#dc2626", icon: "stethoscope", subjects: ["sub_bio", "sub_chem", "sub_phys"], count: 20 },
  ]
  for (let i = 0; i < deckDefs.length; i++) {
    const dk = deckDefs[i]!
    await prisma.studyDeck.create({
      data: {
        id: dk.id,
        userId: "usr_student",
        categoryId: catIdByCode.get(dk.categoryCode) ?? null,
        name: dk.name,
        description: dk.desc,
        accentColor: dk.color,
        iconKey: dk.icon,
        isOfficial: true,
      },
    })
    const picked = pickQuestions(dk.subjects, undefined, dk.count, 50 + i)
    await prisma.studyDeckCard.createMany({
      data: picked.map((q, k) => ({
        deckId: dk.id,
        userId: "usr_student",
        questionId: q.id,
        schedulerVersion: "fsrs-v1",
        repetitions: k % 3 === 0 ? 0 : 1,
        intervalDays: k % 3 === 0 ? 0 : 3,
        nextReviewAt: k < 8 ? new Date(Date.now() - 3600_000) : new Date(Date.now() + (k % 4 + 1) * 86_400_000),
      })),
    })
  }

  // 10b. Nested Anki-Style Decks (Parent::Child hierarchy using standard "::" separator)
  const nestedDeckDefs = [
    {
      id: "dk_en_noun",
      name: "English Grammar::Parts of Speech::Noun",
      categoryCode: "BCS",
      cards: [
        { id: "crd_en_noun_1", front: "Proper Noun কাকে বলে?", back: "নির্দিষ্ট ব্যক্তি, স্থান বা বস্তুর নাম", note: "উদাহরণ: Dhaka, Padma, Rahim (সবসময় Capital letter দিয়ে শুরু হয়)।" },
        { id: "crd_en_noun_2", front: "Collective Noun এর উদাহরণ কী?", back: "Team, Jury, Army, Flock, Committee", note: "সমষ্টিগত নাম বোঝায়; একক হিসেবে ধরলে singular verb বসে।" },
      ],
    },
    {
      id: "dk_en_pron",
      name: "English Grammar::Parts of Speech::Pronoun",
      categoryCode: "BCS",
      cards: [
        { id: "crd_en_pron_1", front: "Pronoun প্রধানত কত প্রকার?", back: "৮ প্রকার", note: "Personal, Demonstrative, Interrogative, Relative, Indefinite, Distributive, Reflexive, Reciprocal." },
      ],
    },
    {
      id: "dk_en_verb",
      name: "English Grammar::Parts of Speech::Verb",
      categoryCode: "BCS",
      cards: [
        { id: "crd_en_verb_1", front: "Linking Verb এর পর কী বসে?", back: "Adjective (Complement)", note: "উদাহরণ: He looks happy (happily নয়)।" },
      ],
    },
    {
      id: "dk_bn_ups",
      name: "বাংলা::বাংলা ব্যাকরণ::উপসর্গ",
      categoryCode: "BCS",
      cards: [
        {
          id: "crd_bn_ups_1",
          front: "ইংরেজি উপসর্গ কয়টি ও কী কী? (মনে রাখার শর্টকাট টেকনিকসহ)",
          back: 'মনে রাখার ছন্দ: "হেড সাব বাড়িতে হাফ এবং স্কুলে ফুল হাতা শার্ট পড়েন।"',
          note: "মোট: ৪ টি।\nউপসর্গসমূহ:\n১. হেড\n২. সাব\n৩. হাফ\n৪. ফুল",
        },
        {
          id: "crd_bn_ups_2",
          front: "বাংলা (খাঁটি বাংলা) উপসর্গ কয়টি?",
          back: "২১ টি",
          note: "অ, অঘা, অজ, অনা, আ, আড়, আন, আব, ইতি, ঊন, কদ, কু, নি, পাতি, বি, ভর, রাম, স, সা, সু, হা।",
        },
      ],
    },
    {
      id: "dk_bn_snd",
      name: "বাংলা::বাংলা ব্যাকরণ::সন্ধি::নিপাতনে সিদ্ধ সন্ধি",
      categoryCode: "BCS",
      cards: [
        {
          id: "crd_bn_snd_1",
          front: "নিচের কোন শব্দটি নিপাতনে সিদ্ধ স্বরসন্ধির উদাহরণ?",
          back: "গবাক্ষ (গো + অক্ষ)",
          note: "সাধারণ নিয়ম না মেনে গঠিত: গো + অক্ষ = গবাক্ষ, কুল + অটা = কুলটা, প্র + ঊঢ় = প্রৌঢ়।",
        },
      ],
    },
    {
      id: "dk_bn_krk",
      name: "বাংলা::বাংলা ব্যাকরণ::কারক",
      categoryCode: "BCS",
      cards: [
        {
          id: "crd_bn_krk_1",
          front: "কারক প্রধানত কত প্রকার?",
          back: "৬ প্রকার",
          note: "কর্তৃ, কর্ম, করণ, সম্প্রদান, অপাদান ও অধিকরণ কারক।",
        },
      ],
    },
  ]
  for (const nd of nestedDeckDefs) {
    await prisma.studyDeck.create({
      data: {
        id: nd.id,
        userId: "usr_student",
        categoryId: catIdByCode.get(nd.categoryCode) ?? null,
        name: nd.name,
        description: "Nested Anki study deck",
        accentColor: "#2563eb",
        iconKey: "layers",
        isOfficial: false,
      },
    })
    await prisma.studyDeckCard.createMany({
      data: nd.cards.map((c, idx) => ({
        id: c.id,
        deckId: nd.id,
        userId: "usr_student",
        front: c.front,
        back: c.back,
        note: c.note,
        schedulerVersion: "fsrs-v1",
        repetitions: idx === 0 ? 0 : 1,
        intervalDays: idx === 0 ? 0 : 2,
        mistakeCount: idx === 0 ? 1 : 0,
        nextReviewAt: new Date(Date.now() - 3600_000),
        lastReviewedAt: idx === 0 ? new Date(Date.now() - 86_400_000) : null,
      })),
    })
  }

  // 11. Video Watch Progress (mix of completed & in-progress for Continue Watching!)
  const videoDurById = new Map(REAL_VIDEO_LESSONS.map((v) => [v.id, v.durationSec]))
  await prisma.userVideoProgress.createMany({
    data: [
      { videoLessonId: "vid_bhit_nikhoj", watchPercent: 100, completedAt: new Date(Date.now() - 2 * 86_400_000) },
      { videoLessonId: "vid_bio_cell", watchPercent: 100, completedAt: new Date(Date.now() - 4 * 86_400_000) },
      { videoLessonId: "vid_bhit_nabanna", watchPercent: 47, completedAt: null },
      { videoLessonId: "vid_bn_shondhi", watchPercent: 68, completedAt: null },
      { videoLessonId: "vid_bank", watchPercent: 55, completedAt: null },
    ]
      .filter((vp) => validVideoIds.has(vp.videoLessonId))
      .map((vp) => {
        const dur = videoDurById.get(vp.videoLessonId) ?? 600
        const pos = Math.round((dur * vp.watchPercent) / 100)
        return {
          userId: "usr_student",
          videoLessonId: vp.videoLessonId,
          watchedSec: pos,
          durationSec: dur,
          lastPositionSec: pos,
          maxReachedSec: pos,
          watchPercent: vp.watchPercent,
          completedAt: vp.completedAt,
        }
      }),
  })

  // 12. Study Resources & Knowledge Entries (incl. Grade 11, BCS, Bank, NTRCA)
  await prisma.studyResource.createMany({
    data: [
      { id: "res_bcs_syl", title: "৪৭তম বিসিএস প্রিলিমিনারি পূর্ণাঙ্গ সিলেবাস ও নম্বর বণ্টন", description: "২০০ নম্বরের বিষয়ভিত্তিক সিলেবাস ও সাপ্তাহিক রোডম্যাপ।", kind: "SYLLABUS", pageCount: 12, isFree: true, categoryId: catIdByCode.get("BCS") ?? null, order: 1, contentMd: "### ৪৭তম বিসিএস প্রিলিমিনারি (২০০)\n- বাংলা: ৩৫\n- ইংরেজি: ৩৫\n- বাংলাদেশ: ৩০\n- আন্তর্জাতিক: ২০\n- ভূগোল: ১০\n- বিজ্ঞান: ১৫\n- ICT: ১৫\n- গণিত: ১৫\n- মানসিক দক্ষতা: ১৫\n- সুশাসন: ১০" },
      { id: "res_g11_syl", title: "১১তম গ্রেড ও ১১–২০তম গ্রেড সরকারি চাকরি গাইড ও বিধিমালা", description: "অডিটর, খাদ্য পরিদর্শক, উপ-সহকারী প্রকৌশলী ও SI প্রস্তুতি রূপরেখা।", kind: "SYLLABUS", pageCount: 18, isFree: true, categoryId: catIdByCode.get("GRADE_11_20") ?? null, order: 2, contentMd: "### ১১তম গ্রেড সিলেবাস\n- বাংলা ব্যাকরণ ও সাহিত্য\n- ইংরেজি Grammar ও Translation\n- পাটিগণিত ও বীজগণিত\n- সংবিধান, BSR ও সচিবালয় নির্দেশমালা\n- ICT ও হিসাববিজ্ঞান (পদভেদে)" },
      { id: "res_omr_200", title: "অফিসিয়াল ২০০ নম্বরের প্রিন্টেবল OMR উত্তরপত্র (A4)", description: "বাস্তব বিসিএস, ব্যাংক ও NTRCA পরীক্ষার মতো প্র্যাকটিস শিট।", kind: "OMR_SHEET", pageCount: 1, isFree: true, categoryId: null, order: 3, contentMd: "প্রিন্ট করে OMR মোডে লাইভ বা আর্কাইভ পরীক্ষা দিন — অতিরিক্ত ১৫ মিনিট সময় পাবেন।" },
      { id: "res_bank_math", title: "সমন্বিত ব্যাংক ম্যাথ ও মুদ্রানীতি ফর্মুলা শিট", description: "শতকরা, চক্রবৃদ্ধি সুদ, CRR/SLR/Repo ও অ্যানালিটিক্যাল শর্টকাট।", kind: "STUDY_NOTE", pageCount: 16, isFree: false, categoryId: catIdByCode.get("BANK") ?? null, order: 4, contentMd: "### দ্রুত সূত্র\n- সরল মুনাফা: I = Pnr/100\n- চক্রবৃদ্ধি: A = P(1+r/100)^n\n- ক্রমিক পরিবর্তন: a + b + (ab)/100" },
      { id: "res_ntrca_ped", title: "NTRCA ও Primary শিক্ষক নিবন্ধন Pedagogy নোট", description: "জাতীয় শিক্ষানীতি ২০১০, ব্লুমস ট্যাক্সোনমি ও শিখন তত্ত্ব।", kind: "PDF_LECTURE", pageCount: 14, isFree: true, categoryId: catIdByCode.get("NTRCA") ?? null, order: 5, contentMd: "### Bloom's Taxonomy\nRemember, Understand, Apply, Analyze, Evaluate, Create।" },
      { id: "res_med_bio", title: "মেডিকেল ও ডেন্টাল বায়োলজি হাই-ইয়েল্ড রিভিশন", description: "কোষ, মানবদেহ, জৈব রসায়ন ও রোগ-ভিটামিন শর্ট নোট।", kind: "PDF_LECTURE", pageCount: 20, isFree: true, categoryId: catIdByCode.get("MEDICAL") ?? null, order: 6, contentMd: "RBC এর গড় আয়ু ১২০ দিন; মাইটোকন্ড্রিয়া ATP তৈরি করে; রাইবোজোম প্রোটিন সংশ্লেষণ করে।" },
    ],
  })

  await prisma.knowledgeEntry.createMany({
    data: [
      { id: "kn_const", kind: "ENCYCLOPEDIA", title: "সংবিধানের সর্বাধিক পরীক্ষিত অনুচ্ছেদসমূহ", summary: "অনুচ্ছেদ ৭, ৭ক, ৭খ, ২৭, ২৮, ৩৯, ৪৪, ৭০, ১০২, ১১৮, ১২৭।", content: "অনুচ্ছেদ ৭ (সংবিধানের প্রাধান্য), ২৭ (আইনের দৃষ্টিতে সমতা), ২৮ (বৈষম্য নিষেধ), ৪৪ (মৌলিক অধিকার বলবৎ), ১০২ (রিট), ১১৮ (নির্বাচন কমিশন), ১২৭ (CAG)।", categoryTag: "সংবিধান", isPinned: true, effectiveDate: now, verifiedAt: now },
      { id: "kn_g11", kind: "DYNAMIC_INFO", title: "১১তম গ্রেড দাপ্তরিক পত্রের ধরন (নোট, স্মারক, প্রজ্ঞাপন)", summary: "অফিস প্রশাসন ও সচিবালয় নির্দেশমালার জরুরি পার্থক্য।", content: "প্রজ্ঞাপন (Notification) গেজেটে প্রকাশিত হয়; পরিপত্র (Circular) একাধিক দপ্তরে নির্দেশনা পাঠাতে ব্যবহৃত হয়; DO (Demi-Official) পত্র ব্যক্তিগত মনোযোগ আকর্ষণে ব্যবহৃত হয়।", categoryTag: "১১তম গ্রেড", isPinned: true, effectiveDate: now, verifiedAt: now },
      { id: "kn_bank", kind: "CURRENT_AFFAIRS", title: "বাংলাদেশ ব্যাংকের মুদ্রানীতি হাতিয়ারসমূহ", summary: "CRR, SLR, Repo, Reverse Repo ও BACH/BEFTN/RTGS।", content: "মুদ্রাস্ফীতি নিয়ন্ত্রণে কেন্দ্রীয় ব্যাংক নীতি সুদহার (Repo) ও CRR বাড়ায় এবং তারল্য বাড়াতে তা কমায়।", categoryTag: "ব্যাংকিং", isPinned: true, effectiveDate: now, verifiedAt: now },
      { id: "kn_corr", kind: "CORRECTION", title: "সংশোধনী ও যাচাই নোটিশ (ব্যাংক ও বিসিএস আর্কাইভ)", summary: "সকল প্রশ্ন যাচাইকৃত রেফারেন্স অনুযায়ী হালনাগাদ।", content: "প্ল্যাটফর্মের প্রতিটি প্রশ্ন ৪টি অপশন, সঠিক উত্তর ও বাংলা ব্যাখ্যাসহ মেন্টর প্যানেল দ্বারা যাচাইকৃত।", categoryTag: "সংশোধনী", isPinned: false, linkedQuestionId: questions[0]?.id ?? null, effectiveDate: now, verifiedAt: now },
    ],
  })

  // 13. Community Posts, Comments, Likes, Reels, Mnemonics, Reports
  const p1 = await prisma.communityPost.create({
    data: {
      authorId: "usr_p01",
      authorBadge: "BCS Top 1%",
      content: "সংবিধানের অনুচ্ছেদ ৭, ৭ক, ৭খ ও ২৭–২৮ মনে রাখার সহজ কৌশল: ৭ মানে প্রাধান্য, ৭ক মানে বাতিল করা অপরাধ, ৭খ মানে সংশোধন অযোগ্য মৌলিক বিধান।",
      tags: ["bcs", "constitution", "notes"],
    },
  })
  const p2 = await prisma.communityPost.create({
    data: {
      authorId: "usr_p03",
      authorBadge: "Grade 11",
      content: "১১তম গ্রেড ও অডিটর পরীক্ষার জন্য BSR, সরকারি চাকরি আইন ২০১৮ এবং হিসাব সমীকরণ (A = L + E) থেকে নিয়মিত প্রশ্ন আসে। নতুন Grade 11 সেকশন থেকে প্র্যাকটিস করে অনেক উপকার পেলাম!",
      tags: ["grade-11", "auditor", "govt-job"],
    },
  })
  const p3 = await prisma.communityPost.create({
    data: {
      authorId: "usr_p02",
      authorBadge: "Bank AD",
      content: "ক্রমিক শতকরা বৃদ্ধির শর্টকাট: x + y + (xy)/100। +২০% এবং -২০% পরিবর্তন হলে নীট পরিবর্তন -৪% (হ্রাস)!",
      tags: ["bank", "math", "shortcut"],
    },
  })
  await prisma.communityComment.createMany({
    data: [
      { postId: p1.id, authorId: "usr_p02", content: "দারুণ নোট! ৪৬তম বিসিএস-এ কাজে লেগেছিল।" },
      { postId: p2.id, authorId: "usr_p10", content: "সাব-ইন্সপেক্টর ও খাদ্য পরিদর্শকের জন্যও খুব উপকারী।" },
      { postId: p3.id, authorId: "usr_student", content: "ধন্যবাদ, এই শর্টকাটটা খুব দ্রুত কাজ করে।" },
    ],
  })
  await prisma.communityPostLike.createMany({
    data: [
      { postId: p1.id, userId: "usr_student" },
      { postId: p1.id, userId: "usr_p02" },
      { postId: p1.id, userId: "usr_p04" },
      { postId: p2.id, userId: "usr_student" },
      { postId: p2.id, userId: "usr_p10" },
      { postId: p3.id, userId: "usr_p06" },
    ],
  })
  await prisma.studyReel.createMany({
    data: [
      { authorId: "usr_p01", subject: "সংবিধান", title: "৩০ সেকেন্ডে অনুচ্ছেদ ৭, ৭ক, ৭খ", tip: "৭ = প্রাধান্য, ৭ক = ক্যান্সেল অপরাধ, ৭খ = খতম অযোগ্য।", durationLabel: "30s read", views: 2140 },
      { authorId: "usr_p03", subject: "১১তম গ্রেড", title: "প্রজ্ঞাপন বনাম পরিপত্র", tip: "প্রজ্ঞাপন গেজেটে ছাপা হয়; পরিপত্র দপ্তরভিত্তিক সাধারণ নির্দেশনা।", durationLabel: "25s read", views: 1680 },
      { authorId: "usr_p02", subject: "ব্যাংক ম্যাথ", title: "ক্রমিক শতকরা ট্রিক", tip: "a + b + (ab)/100 সূত্র দিয়ে ২ সেকেন্ডে সমাধান।", durationLabel: "20s read", views: 1890 },
      { authorId: "usr_p05", subject: "NTRCA", title: "Bloom's Taxonomy ৬ ধাপ", tip: "Remember → Understand → Apply → Analyze → Evaluate → Create।", durationLabel: "25s read", views: 1410 },
      { authorId: "usr_p08", subject: "জীববিজ্ঞান", title: "RBC বনাম WBC", tip: "RBC গড় আয়ু ১২০ দিন (অক্সিজেন পরিবহন); WBC রোগ প্রতিরোধ।", durationLabel: "20s read", views: 1520 },
    ],
  })
  await prisma.userFollow.createMany({
    data: [
      { followerId: "usr_student", followingId: "usr_p01" },
      { followerId: "usr_student", followingId: "usr_p02" },
      { followerId: "usr_student", followingId: "usr_p03" },
    ],
  })

  // Question Mnemonics & 2 Open Reports (for Admin Moderation badge!)
  await prisma.questionMnemonic.createMany({
    data: [
      { questionId: questions[0]!.id, userId: "usr_p01", content: "মনে রাখুন: ২৭ = সমান অধিকার, ২৮ = বৈষম্য নয়।", upvotesCount: 24 },
      { questionId: questions[1]!.id, userId: "usr_p04", content: "সঠিক অনুচ্ছেদ সংখ্যা বারবার রিভিশন দিলে আর গুলোয় না।", upvotesCount: 15 },
    ],
  })
  await prisma.questionReport.createMany({
    data: [
      { questionId: questions[10]!.id, reportedById: "usr_p06", reason: "UNCLEAR_EXPLANATION", details: "ব্যাখ্যায় আরেকটি উদাহরণ যোগ করলে বুঝতে আরও সহজ হবে।", status: "PENDING" },
      { questionId: questions[25]!.id, reportedById: "usr_p10", reason: "TYPO", details: "অপশন B এর বানানটি আরেকবার যাচাই করার অনুরোধ।", status: "PENDING" },
    ],
  })

  // Battles, Quest Runs, AI Tutor, Chat Threads, Notifications
  await prisma.battleMatch.createMany({
    data: [
      { userId: "usr_student", opponentName: "Baizid Hossen", opponentHandle: "@baizid", subjectName: "বাংলাদেশ বিষয়াবলি", topicName: "সংবিধান ও মুক্তিযুদ্ধ", questionCount: 10, userScore: 8, opponentScore: 7, outcome: "WIN", xpEarned: 60, playedAt: new Date(Date.now() - 4 * 3600_000) },
      { userId: "usr_student", opponentName: "Sourav Sarkar", opponentHandle: "@sourav", subjectName: "গাণিতিক যুক্তি ও দক্ষতা", topicName: "শতকরা, লাভ-ক্ষতি ও সুদকষা", questionCount: 10, userScore: 7, opponentScore: 8, outcome: "LOSS", xpEarned: 20, playedAt: new Date(Date.now() - 28 * 3600_000) },
      { userId: "usr_student", opponentName: "Tanvir Ahmed", opponentHandle: "@tanvir", subjectName: "শিক্ষা, আইন ও ১১তম গ্রেড স্পেশাল", topicName: "১১তম গ্রেড: আইন ও অফিস প্রশাসন", questionCount: 10, userScore: 9, opponentScore: 6, outcome: "WIN", xpEarned: 68, playedAt: new Date(Date.now() - 52 * 3600_000) },
    ],
  })
  const todayKey = now.toISOString().slice(0, 10)
  await prisma.questRun.createMany({
    data: [
      { id: "qr_run_01", userId: "usr_student", subjectId: "sub_bd", topicId: "top_const", mode: "DAILY", dayKey: todayKey, xpAwarded: 45, accuracyPct: 80 },
      { id: "qr_run_02", userId: "usr_student", subjectId: "sub_ped", topicId: "top_ped_admin", mode: "PRACTICE", dayKey: todayKey, xpAwarded: 35, accuracyPct: 75 },
    ],
  })
  await prisma.aiTutorSession.create({
    data: {
      userId: "usr_student",
      title: "১১তম গ্রেড ও বিসিএস সংবিধান নোট",
      messages: {
        create: [
          { role: "user", content: "অডিটর (১১তম গ্রেড) ও বিসিএস প্রিলিমিনারির মধ্যে মূল প্রস্তুতি পার্থক্য কী?" },
          { role: "assistant", relatedTopic: "১১তম গ্রেড: আইন, বিধি ও অফিস প্রশাসন", content: "দুটোতেই বাংলা, ইংরেজি, গণিত ও সাধারণ জ্ঞান কমন। তবে **অডিটর (১১তম গ্রেড)** পদে হিসাববিজ্ঞান (হিসাব সমীকরণ, রেওয়ামিল, অবচয়, অডিটিং), সরকারি চাকরি আইন এবং CAG (অনুচ্ছেদ ১২৭–১২৮) অতিরিক্ত গুরুত্ব পায়।" },
        ],
      },
    },
  })
  const t1 = await prisma.chatThread.create({
    data: {
      ownerId: "usr_student",
      participantName: "BCS & Grade 11 Study Group",
      participantHandle: "#bcs-g11",
      participantBadge: "Study Room",
      online: true,
      isGroup: true,
      lastMessagePreview: "আজ রাত ৯টায় ৪৭তম বিসিএস ও ১১তম গ্রেড লাইভ টেস্ট!",
      unreadCount: 2,
    },
  })
  await prisma.chatMessage.createMany({
    data: [
      { threadId: t1.id, senderId: "usr_p01", senderName: "Baizid Hossen", content: "সবার ১১তম গ্রেড ও বিসিএস প্রস্তুতি কেমন চলছে?" },
      { threadId: t1.id, senderId: "usr_p03", senderName: "Safi Rahman", content: "আজ রাত ৯টায় ৪৭তম বিসিএস ও ১১তম গ্রেড লাইভ টেস্ট!" },
    ],
  })
  await prisma.notification.createMany({
    data: [
      { userId: "usr_student", type: "LIVE_EXAM", title: "৪টি লাইভ মডেল টেস্ট চলছে!", body: "BCS, Bank AD, NTRCA ও ১১তম গ্রেড লাইভ টেস্টে এখনই অংশগ্রহণ করুন।", data: { href: "/exams" } },
      { userId: "usr_student", type: "STUDY_REMINDER", title: "দৈনিক স্পেসড রিভিউ বাকি আছে", body: "আপনার ২২টি প্রশ্ন রিভিউয়ের জন্য প্রস্তুত।", data: { href: "/practice" } },
    ],
  })

  // 14. Subscription Plans, Promo Coupons & Sample Billing Orders (leave student@vittimul.com FREE so user can test fresh payments!)
  const planIdByCode = new Map<string, string>()
  for (const p of DEFAULT_SUBSCRIPTION_PLANS) {
    const row = await prisma.subscriptionPlan.create({
      data: {
        code: p.code,
        slug: p.slug,
        name: p.name,
        tagline: p.tagline,
        description: p.description,
        tier: p.tier,
        badgeText: p.badgeText,
        accentColor: p.accentColor,
        monthlyPricePaisa: p.monthlyPricePaisa,
        quarterlyPricePaisa: p.quarterlyPricePaisa,
        semiAnnualPricePaisa: p.semiAnnualPricePaisa ?? 0,
        yearlyPricePaisa: p.yearlyPricePaisa,
        lifetimePricePaisa: p.lifetimePricePaisa,
        includesVideos: p.includesVideos ?? true,
        dailyExamLimit: p.dailyExamLimit,
        dailyAiTutorLimit: p.dailyAiTutorLimit,
        maxFriendChallengesPerDay: p.maxFriendChallengesPerDay,
        canAccessPremiumQuestionBank: p.canAccessPremiumQuestionBank,
        canAccessLiveModelTests: p.canAccessLiveModelTests,
        canAccessDetailedAnalytics: p.canAccessDetailedAnalytics,
        canAccessCustomDrills: p.canAccessCustomDrills,
        canAccessPrioritySupport: p.canAccessPrioritySupport,
        adFree: p.adFree,
        features: p.features,
        sortOrder: p.sortOrder,
        isPopular: p.isPopular,
        isActive: p.isActive,
      },
    })
    planIdByCode.set(p.code, row.id)
  }

  for (const c of DEFAULT_PROMO_COUPONS) {
    await prisma.promoCoupon.create({
      data: {
        code: c.code,
        title: c.title,
        discountType: c.discountType,
        discountValue: c.discountValue,
        minOrderPaisa: c.minOrderPaisa,
        maxDiscountPaisa: c.maxDiscountPaisa,
        applicablePlanCodes: c.applicablePlanCodes ?? undefined,
        maxRedemptions: c.maxRedemptions,
        maxPerUser: c.maxPerUser,
        expiresAt: c.expiresInDays ? new Date(Date.now() + c.expiresInDays * 86_400_000) : null,
        isActive: c.isActive,
        createdById: "usr_admin",
      },
    })
  }

  const proId = planIdByCode.get("PRO")!
  const ultId = planIdByCode.get("ULTIMATE")!
  const paidOrder = await prisma.paymentOrder.create({
    data: {
      invoiceNumber: "VTM-202701-SEEDPRO1",
      userId: "usr_p01",
      planId: proId,
      billingCycle: "YEARLY",
      paymentMethod: "BKASH",
      status: "PAID",
      subtotalPaisa: 249900,
      discountPaisa: 0,
      finalAmountPaisa: 249900,
      currency: "BDT",
      senderNumber: "01700000101",
      transactionId: "BKS9SEEDPRO01",
      paymentNote: "Annual Pro subscription (demo)",
      reviewedById: "usr_admin",
      reviewedAt: new Date(Date.now() - 5 * 86_400_000),
      paidAt: new Date(Date.now() - 5 * 86_400_000),
    },
  })
  await prisma.userSubscription.create({
    data: {
      userId: "usr_p01",
      planId: proId,
      status: "ACTIVE",
      billingCycle: "YEARLY",
      startedAt: new Date(Date.now() - 5 * 86_400_000),
      currentPeriodStart: new Date(Date.now() - 5 * 86_400_000),
      currentPeriodEnd: new Date(Date.now() + 360 * 86_400_000),
      sourceOrderId: paidOrder.id,
      grantedById: "usr_admin",
    },
  })
  await prisma.paymentOrder.create({
    data: {
      invoiceNumber: "VTM-202701-SEEDREV1",
      userId: "usr_p02",
      planId: ultId,
      billingCycle: "MONTHLY",
      paymentMethod: "NAGAD",
      status: "UNDER_REVIEW",
      subtotalPaisa: 59900,
      discountPaisa: 0,
      finalAmountPaisa: 59900,
      currency: "BDT",
      senderNumber: "01700000102",
      transactionId: "NGD9SEEDREV02",
      paymentNote: "Pending Nagad verification",
    },
  })
  await prisma.paymentOrder.create({
    data: {
      invoiceNumber: "VTM-202701-SEEDREJ1",
      userId: "usr_p04",
      planId: proId,
      billingCycle: "QUARTERLY",
      paymentMethod: "ROCKET",
      status: "REJECTED",
      subtotalPaisa: 79900,
      discountPaisa: 0,
      finalAmountPaisa: 79900,
      currency: "BDT",
      senderNumber: "01700000104",
      transactionId: "RKT9SEEDREJ01",
      rejectionReason: "TrxID স্টেটমেন্টের সাথে মেলেনি। সঠিক TrxID দিয়ে পুনরায় জমা দিন।",
      reviewedById: "usr_admin",
      reviewedAt: new Date(Date.now() - 2 * 86_400_000),
    },
  })

  // Print final summary
  const [cCats, cSubs, cTops, cQs, cOpts, cExams, cEq, cFolders, cPapers, cSrcs] = await Promise.all([
    prisma.examCategory.count(),
    prisma.subject.count(),
    prisma.topic.count(),
    prisma.question.count(),
    prisma.option.count(),
    prisma.exam.count(),
    prisma.examQuestion.count(),
    prisma.questionBankFolder.count(),
    prisma.questionBankPaper.count(),
    prisma.examSource.count(),
  ])

  console.log("=== FULL REAL SEED COMPLETE ===")
  console.log({
    elapsedSec: ((Date.now() - startMs) / 1000).toFixed(2),
    categories: cCats,
    subjects: cSubs,
    topics: cTops,
    questions: cQs,
    options: cOpts,
    examSources: cSrcs,
    exams: cExams,
    examQuestions: cEq,
    questionBankFolders: cFolders,
    questionBankPapers: cPapers,
    users: USER_SEEDS.length,
  })
}

main()
  .catch((err) => {
    console.error("FULL SEED FAILED:", err)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
