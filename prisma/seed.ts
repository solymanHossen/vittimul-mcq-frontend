import "./load-env"
import { prisma } from "../lib/server/prisma"
import { hashPassword } from "../lib/server/crypto"
import { getPlatformState } from "../lib/server/platform-store"
import { getHubState } from "../lib/server/hub-store"
import {
  BANGLA_EXTRA_SUBJECTS,
  BANGLA_EXTRA_TOPICS,
  BANGLA_REAL_QUESTIONS,
  getSeedQuestionHash,
} from "./seed-bangla-data"
import {
  EXTENDED_BANGLA_QUESTIONS,
  EXTENDED_EXAMS,
  seedExtendedPlatformData,
} from "./seed-extended-data"
import { REAL_VIDEO_LESSONS } from "./seed-videos"
import { BHITTIMUL_AND_EXTRA_QUESTIONS } from "./seed-bhittimul-questions"
import {
  classifyExamSource,
  computeRealisticQuestionStats,
  seedEngagementData,
} from "./seed-engagement"
import {
  DEFAULT_PROMO_COUPONS,
  DEFAULT_SUBSCRIPTION_PLANS,
} from "../lib/server/plan-service"
import type { TargetTrack, UserRole } from "../lib/generated/prisma/client"

const PEER_SEEDS: Array<{
  email: string
  phone: string
  name: string
  role: UserRole
  targetTrack: TargetTrack
  contributorPoints: number
  streakDays: number
}> = [
    {
      email: "baizid@vittimul.com",
      phone: "+8801700000101",
      name: "Baizid Hossen",
      role: "STUDENT",
      targetTrack: "BCS",
      contributorPoints: 443,
      streakDays: 21,
    },
    {
      email: "sourav@vittimul.com",
      phone: "+8801700000102",
      name: "Sourav Sarkar",
      role: "STUDENT",
      targetTrack: "BANK",
      contributorPoints: 364,
      streakDays: 16,
    },
    {
      email: "safi@vittimul.com",
      phone: "+8801700000103",
      name: "Safi Rahman",
      role: "STUDENT",
      targetTrack: "GENERAL",
      contributorPoints: 308,
      streakDays: 12,
    },
    {
      email: "habiba@vittimul.com",
      phone: "+8801700000104",
      name: "Umme Habiba",
      role: "STUDENT",
      targetTrack: "BCS",
      contributorPoints: 215,
      streakDays: 9,
    },
    {
      email: "mahbub@vittimul.com",
      phone: "+8801700000105",
      name: "Mahbub Hasan",
      role: "STUDENT",
      targetTrack: "GENERAL",
      contributorPoints: 190,
      streakDays: 8,
    },
    {
      email: "sohag@vittimul.com",
      phone: "+8801700000106",
      name: "Injamul Haq Sohag",
      role: "STUDENT",
      targetTrack: "BCS",
      contributorPoints: 170,
      streakDays: 7,
    },
    {
      email: "badhon@vittimul.com",
      phone: "+8801700000107",
      name: "Riazul Karim Badhon",
      role: "STUDENT",
      targetTrack: "NTRCA",
      contributorPoints: 132,
      streakDays: 6,
    },
    {
      email: "asif@vittimul.com",
      phone: "+8801700000108",
      name: "Asif Ahsan",
      role: "STUDENT",
      targetTrack: "PRIMARY",
      contributorPoints: 98,
      streakDays: 5,
    },
  ]

async function main() {
  const isProduction = process.env.NODE_ENV === "production"
  if (
    isProduction &&
    process.env.ALLOW_PRODUCTION_SEED !== "true"
  ) {
    throw new Error(
      "Refusing to run demo database seeder in production. Set ALLOW_PRODUCTION_SEED=true and strong 12+ char SEED_*_PASSWORD env vars if intentional."
    )
  }

  const adminPassword = process.env.SEED_ADMIN_PASSWORD?.trim()
  const studentPassword = process.env.SEED_STUDENT_PASSWORD?.trim()
  const peerPassword = process.env.SEED_PEER_PASSWORD?.trim()

  if (isProduction) {
    const requiredVars: Array<[string, string | undefined]> = [
      ["SEED_ADMIN_PASSWORD", adminPassword],
      ["SEED_STUDENT_PASSWORD", studentPassword],
      ["SEED_PEER_PASSWORD", peerPassword],
      ["SEED_SUPER_ADMIN_PASSWORD", process.env.SEED_SUPER_ADMIN_PASSWORD?.trim()],
      ["SEED_TEACHER_PASSWORD", process.env.SEED_TEACHER_PASSWORD?.trim()],
      ["SEED_MODERATOR_PASSWORD", process.env.SEED_MODERATOR_PASSWORD?.trim()],
    ]
    const missingOrWeak = requiredVars
      .filter(([, val]) => !val || val.length < 12)
      .map(([name]) => name)
    if (missingOrWeak.length > 0) {
      throw new Error(
        `Production seeding refused: strong (12+ char) env passwords required for ${missingOrWeak.join(", ")}.`
      )
    }
  }

  console.log("Seeding full Vittimul MCQ MySQL database with real Bangla & BCS/Admission content...")

  const [studentHash, adminHash, peerHash] = await Promise.all([
    hashPassword(studentPassword || "Student123!"),
    hashPassword(adminPassword || "Admin123!"),
    hashPassword(peerPassword || "PeerPass123!"),
  ])

  // 1. Core + Peer Users
  const student = await prisma.user.upsert({
    where: { email: "student@vittimul.com" },
    update: {
      phone: "+8801700000001",
      passwordHash: studentHash,
      contributorPoints: 125,
      streakDays: 5,
      isActive: true,
      emailVerified: true,
      failedLoginAttempts: 0,
      lockedUntil: null,
    },
    create: {
      email: "student@vittimul.com",
      phone: "+8801700000001",
      name: "Demo Aspirant",
      passwordHash: studentHash,
      role: "STUDENT",
      targetTrack: "BCS",
      contributorPoints: 125,
      streakDays: 5,
      isActive: true,
      emailVerified: true,
    },
  })

  const admin = await prisma.user.upsert({
    where: { email: "admin@vittimul.com" },
    update: {
      phone: "+8801700000002",
      passwordHash: adminHash,
      isActive: true,
      emailVerified: true,
      failedLoginAttempts: 0,
      lockedUntil: null,
    },
    create: {
      email: "admin@vittimul.com",
      phone: "+8801700000002",
      name: "System Administrator",
      passwordHash: adminHash,
      role: "ADMIN",
      targetTrack: "BCS",
      contributorPoints: 280,
      streakDays: 12,
      isActive: true,
      emailVerified: true,
    },
  })

  const peerUsers = new Map<string, string>()
  for (const peer of PEER_SEEDS) {
    const u = await prisma.user.upsert({
      where: { email: peer.email },
      update: {
        name: peer.name,
        phone: peer.phone,
        contributorPoints: peer.contributorPoints,
        streakDays: peer.streakDays,
      },
      create: {
        email: peer.email,
        phone: peer.phone,
        name: peer.name,
        passwordHash: peerHash,
        role: peer.role,
        targetTrack: peer.targetTrack,
        contributorPoints: peer.contributorPoints,
        streakDays: peer.streakDays,
        isActive: true,
        emailVerified: true,
      },
    })
    peerUsers.set(peer.email, u.id)
  }

  const platform = getPlatformState()
  const hub = getHubState()

  // 1b. Dynamic Exam Categories (100% DB-driven, editable in Admin Studio)
  const categoryIdByCode = new Map<string, string>()
  for (const cat of hub.categories) {
    const upsertedCat = await prisma.examCategory.upsert({
      where: { code: cat.code },
      update: {
        name: cat.name,
        slug: cat.slug,
        brandColor: cat.brandColor,
        brandIcon: cat.brandIcon,
        description: cat.description,
        order: cat.order,
        isActive: cat.isActive,
        deletedAt: null,
      },
      create: {
        id: cat.id,
        name: cat.name,
        slug: cat.slug,
        code: cat.code,
        brandColor: cat.brandColor,
        brandIcon: cat.brandIcon,
        description: cat.description,
        order: cat.order,
        isActive: cat.isActive,
      },
    })
    categoryIdByCode.set(cat.code, upsertedCat.id)
  }

  // Link demo student & admin default dynamic categoryId
  const bcsCategoryId = categoryIdByCode.get("BCS") ?? null
  if (bcsCategoryId) {
    await prisma.user.updateMany({
      where: { id: { in: [student.id, admin.id] }, categoryId: null },
      data: { categoryId: bcsCategoryId },
    })
  }

  // 2. Subjects (All 8 Bangla & Bilingual Subjects)
  for (const sub of BANGLA_EXTRA_SUBJECTS) {
    await prisma.subject.upsert({
      where: { id: sub.id },
      update: { name: sub.name, slug: sub.slug, order: sub.order },
      create: {
        id: sub.id,
        name: sub.name,
        slug: sub.slug,
        order: sub.order,
      },
    })
  }

  // 3. Topics (All 16 Structured Chapters)
  for (const top of BANGLA_EXTRA_TOPICS) {
    await prisma.topic.upsert({
      where: { id: top.id },
      update: {
        subjectId: top.subjectId,
        name: top.name,
        slug: top.slug,
        description: top.description,
        order: top.order,
      },
      create: {
        id: top.id,
        subjectId: top.subjectId,
        name: top.name,
        slug: top.slug,
        description: top.description,
        order: top.order,
      },
    })
  }

  // 4. Prerequisites
  const extraPrereqs = [
    ...platform.prerequisites,
    { topicId: "top_bn_lit", prerequisiteId: "top_bn_gram" },
    { topicId: "top_en_vocab", prerequisiteId: "top_en_gram" },
    { topicId: "top_chem_org", prerequisiteId: "top_chem_bond" },
    { topicId: "top_bio_human", prerequisiteId: "top_bio_cell" },
  ]
  for (const pre of extraPrereqs) {
    await prisma.topicPrerequisite.upsert({
      where: {
        topicId_prerequisiteId: {
          topicId: pre.topicId,
          prerequisiteId: pre.prerequisiteId,
        },
      },
      update: {},
      create: {
        topicId: pre.topicId,
        prerequisiteId: pre.prerequisiteId,
      },
    })
  }

  // 5. Video Lessons (25 real embed-verified YouTube lectures incl. 8 authentic @Bhittimul videos)
  const seededVideoIds = new Set<string>()
  for (const vid of REAL_VIDEO_LESSONS) {
    await prisma.videoLesson.upsert({
      where: { id: vid.id },
      update: {
        youtubeVideoId: vid.youtubeVideoId,
        title: vid.title,
        durationSec: vid.durationSec,
        topicId: vid.topicId,
        publishedAt: new Date(vid.publishedAt),
      },
      create: {
        id: vid.id,
        youtubeVideoId: vid.youtubeVideoId,
        title: vid.title,
        durationSec: vid.durationSec,
        topicId: vid.topicId,
        publishedAt: new Date(vid.publishedAt),
      },
    })
    seededVideoIds.add(vid.id)
  }

  // 6. Confusion Groups
  const confusionSeeds = [
    ...platform.confusionGroups,
    {
      id: "cg_bn_shondhi_shomash",
      title: "অব্যয়ীভাব বনাম বহুব্রীহি সমাস",
      comparisonNote:
        "অব্যয়ীভাব সমাসে পূর্বপদে উপসর্গ/অব্যয় প্রধান থাকে (যেমন: উপকূল, প্রতিদিন)। বহুব্রীহি সমাসে পূর্বপদ ও পরপদ কোনোটির অর্থ না বুঝিয়ে তৃতীয় অর্থ প্রকাশ করে (যেমন: নীলকণ্ঠ, দশানন)।",
    },
    {
      id: "cg_bio_mito_ribo",
      title: "মাইটোকন্ড্রিয়া বনাম রাইবোজোম",
      comparisonNote:
        "মাইটোকন্ড্রিয়া = কোষের শক্তিঘর (ATP উৎপাদন, দ্বিস্তরী আবরণীযুক্ত)। রাইবোজোম = প্রোটিন তৈরির কারখানা (আবরণীবিহীন ক্ষুদ্র অঙ্গাণু)।",
    },
    {
      id: "cg_correlative",
      title: "No sooner had ... than বনাম Hardly/Scarcely had ... when",
      comparisonNote:
        "No sooner had এর পর সর্বদা 'than' বসে (তুলনামূলক Comparative)। অন্যদিকে Hardly had / Scarcely had এর পর 'when' বা 'before' বসে।",
    },
    {
      id: "cg_resistors",
      title: "শ্রেণি (Series) বনাম সমান্তরাল (Parallel) সমবায়ের তুল্য রোধ",
      comparisonNote:
        "শ্রেণি সমবায়ে Rs = R₁ + R₂ (মান বাড়ে, যেমন ৬ + ৩ = ৯ Ω)। সমান্তরাল সমবায়ে Rp = (R₁×R₂)/(R₁+R₂) (মান কমে, যেমন ১৮/৯ = ২ Ω)।",
    },
  ]
  for (const cg of confusionSeeds) {
    await prisma.confusionGroup.upsert({
      where: { id: cg.id },
      update: { title: cg.title, comparisonNote: cg.comparisonNote },
      create: {
        id: cg.id,
        title: cg.title,
        comparisonNote: cg.comparisonNote,
      },
    })
  }

  // 7. Questions (Core + Real Bangla + Extended + Authentic @Bhittimul Video Checkpoint MCQs)
  const questionRevisionIds = new Map<string, string>()

  const allBanglaSeeds = [
    ...BANGLA_REAL_QUESTIONS,
    ...EXTENDED_BANGLA_QUESTIONS,
    ...BHITTIMUL_AND_EXTRA_QUESTIONS,
  ]

  const allQuestionsToSeed = [
    ...platform.questions.map((q) => {
      const stats = computeRealisticQuestionStats(q.id, q.difficulty)
      return {
        id: q.id,
        topicId: q.topicId,
        videoId: q.videoId && seededVideoIds.has(q.videoId) ? q.videoId : null,
        videoStartSec: q.videoStartSec ?? null,
        videoEndSec: q.videoEndSec ?? null,
        isVideoCheckpoint: Boolean(q.videoId && seededVideoIds.has(q.videoId)),
        confusionGroupId: q.confusionGroupId ?? null,
        statement: q.statement,
        explanation: q.explanation,
        difficulty: q.difficulty,
        contentHash: q.contentHash,
        status: q.status,
        latestVersion: q.latestVersion,
        examSourceNames: q.examSourceNames,
        options: q.options.map((o) => ({
          optionKey: o.optionKey,
          label: o.label,
          explanation: (o as { explanation?: string }).explanation ?? null,
          isCorrect: o.isCorrect,
          order: o.order,
        })),
        totalAttempts: stats.totalAttempts,
        totalCorrect: stats.totalCorrect,
        avgTimeSec: stats.avgTimeSec,
      }
    }),
    ...allBanglaSeeds.map((q) => {
      const stats = computeRealisticQuestionStats(q.id, q.difficulty)
      const validVideoId =
        q.videoId && seededVideoIds.has(q.videoId) ? q.videoId : null
      return {
        id: q.id,
        topicId: q.topicId,
        videoId: validVideoId,
        videoStartSec: validVideoId ? (q.videoStartSec ?? null) : null,
        videoEndSec: validVideoId ? (q.videoEndSec ?? null) : null,
        isVideoCheckpoint: Boolean(validVideoId && q.isVideoCheckpoint),
        confusionGroupId: q.confusionGroupId ?? null,
        statement: q.statement,
        explanation: q.explanation,
        difficulty: q.difficulty,
        contentHash: getSeedQuestionHash(q),
        status: "PUBLISHED" as const,
        latestVersion: 1,
        examSourceNames: q.examSourceNames,
        options: q.options.map((o) => ({
          optionKey: o.optionKey,
          label: o.label,
          explanation: o.explanation ?? null,
          isCorrect: o.isCorrect,
          order: o.order,
        })),
        totalAttempts: stats.totalAttempts,
        totalCorrect: stats.totalCorrect,
        avgTimeSec: stats.avgTimeSec,
      }
    }),
  ]

  for (const q of allQuestionsToSeed) {
    await prisma.question.upsert({
      where: { id: q.id },
      update: {
        topicId: q.topicId,
        videoId: q.videoId,
        videoStartSec: q.videoStartSec,
        videoEndSec: q.videoEndSec,
        isVideoCheckpoint: q.isVideoCheckpoint,
        confusionGroupId: q.confusionGroupId,
        statement: q.statement,
        explanation: q.explanation,
        difficulty: q.difficulty,
        contentHash: q.contentHash,
        status: q.status,
        latestVersion: q.latestVersion,
      },
      create: {
        id: q.id,
        topicId: q.topicId,
        videoId: q.videoId,
        videoStartSec: q.videoStartSec,
        videoEndSec: q.videoEndSec,
        isVideoCheckpoint: q.isVideoCheckpoint,
        confusionGroupId: q.confusionGroupId,
        statement: q.statement,
        explanation: q.explanation,
        difficulty: q.difficulty,
        contentHash: q.contentHash,
        status: q.status,
        latestVersion: q.latestVersion,
        createdById: admin.id,
        reviewedById: q.status === "PUBLISHED" ? admin.id : null,
        reviewedAt: q.status === "PUBLISHED" ? new Date() : null,
      },
    })

    for (const opt of q.options) {
      await prisma.option.upsert({
        where: {
          questionId_optionKey: {
            questionId: q.id,
            optionKey: opt.optionKey,
          },
        },
        update: {
          label: opt.label,
          explanation: opt.explanation,
          isCorrect: opt.isCorrect,
          order: opt.order,
        },
        create: {
          questionId: q.id,
          optionKey: opt.optionKey,
          label: opt.label,
          explanation: opt.explanation,
          isCorrect: opt.isCorrect,
          order: opt.order,
        },
      })
    }

    await prisma.questionStats.upsert({
      where: { questionId: q.id },
      update: {
        totalAttempts: q.totalAttempts,
        totalCorrect: q.totalCorrect,
        totalTimeSec: BigInt(q.totalAttempts * q.avgTimeSec),
      },
      create: {
        questionId: q.id,
        totalAttempts: q.totalAttempts,
        totalCorrect: q.totalCorrect,
        totalTimeSec: BigInt(q.totalAttempts * q.avgTimeSec),
      },
    })

    for (const sourceName of q.examSourceNames) {
      const classified = classifyExamSource(sourceName)
      const src = await prisma.examSource.upsert({
        where: { name: sourceName },
        update: {
          track: classified.track,
          year: classified.year,
        },
        create: {
          name: sourceName,
          track: classified.track,
          year: classified.year,
        },
      })
      await prisma.questionExamSource.upsert({
        where: {
          questionId_examSourceId: {
            questionId: q.id,
            examSourceId: src.id,
          },
        },
        update: {},
        create: { questionId: q.id, examSourceId: src.id },
      })
    }

    if (q.status === "PUBLISHED") {
      const rev = await prisma.questionRevision.upsert({
        where: { questionId_version: { questionId: q.id, version: 1 } },
        update: {
          statement: q.statement,
          explanation: q.explanation,
          options: q.options as unknown as object,
        },
        create: {
          questionId: q.id,
          version: 1,
          statement: q.statement,
          explanation: q.explanation,
          options: q.options as unknown as object,
          metadata: { difficulty: q.difficulty, topicId: q.topicId },
        },
      })
      questionRevisionIds.set(q.id, rev.id)
    }
  }

  // 8. Published Live & Practice Exams (5 Complete Multi-Track Exams)
  const extraExams = [
    ...platform.exams,
    {
      id: "exam_bhit_drama_live",
      title: "ভিত্তিমূল বাংলা নাটক স্পেশাল — নবান্ন, মরক্কোর জাদুকর ও সেনাপতি (ভিডিও ক্লাসসহ)",
      slug: "bhittimul-bangla-drama-special-01",
      type: "LIVE_MODEL_TEST" as const,
      targetTrack: "BCS" as const,
      categoryCode: "BCS",
      subjectId: "sub_bn",
      difficulty: 2,
      videoLessonId: "vid_bhit_nabanna",
      requireVideoBeforeExam: true,
      minVideoWatchPercent: 70,
      visibility: "PUBLIC" as const,
      status: "PUBLISHED" as const,
      latestVersion: 1,
      durationMin: 15,
      marksPerCorrectCenti: 100,
      negativeMarkCenti: 25,
      shuffleQuestions: true,
      shuffleOptions: true,
      questionIds: [
        "q_bhit_01",
        "q_bhit_02",
        "q_bhit_03",
        "q_bhit_04",
        "q_bhit_05",
        "q_bhit_06",
        "q_bn_real_08",
        "q_bn_real_09",
        "q_bn_ext_07",
        "q_bn_extra_04",
      ],
    },
    {
      id: "exam_bhit_const_video",
      title: "সংবিধান মাস্টারক্লাস টেস্ট — অনুচ্ছেদ ১–৪৭ (ভিডিও-লকড মডেল টেস্ট)",
      slug: "constitution-masterclass-video-gate-01",
      type: "PRACTICE" as const,
      targetTrack: "BCS" as const,
      categoryCode: "BCS",
      subjectId: "sub_bd",
      difficulty: 2,
      videoLessonId: "vid_const",
      requireVideoBeforeExam: true,
      minVideoWatchPercent: 60,
      visibility: "PUBLIC" as const,
      status: "PUBLISHED" as const,
      latestVersion: 1,
      durationMin: 12,
      marksPerCorrectCenti: 100,
      negativeMarkCenti: 50,
      shuffleQuestions: true,
      shuffleOptions: true,
      questionIds: [
        "q_bd_1",
        "q_bd_2",
        "q_bn_real_01",
        "q_bn_real_02",
        "q_bn_ext_01",
        "q_bn_ext_02",
        "q_bd_extra_01",
        "q_bd_extra_02",
        "q_bd_extra_03",
      ],
    },
    {
      id: "exam_du_science_live",
      title: "ঢাবি 'ক' ইউনিট (বিজ্ঞান) — লাইভ মডেল টেস্ট #০১",
      slug: "du-science-unit-a-live-01",
      type: "LIVE_MODEL_TEST" as const,
      targetTrack: "GENERAL" as const,
      categoryCode: "ADMISSION",
      subjectId: "sub_phys",
      difficulty: 3,
      videoLessonId: "vid_phys_mech",
      requireVideoBeforeExam: false,
      minVideoWatchPercent: 80,
      visibility: "PUBLIC" as const,
      status: "PUBLISHED" as const,
      latestVersion: 1,
      durationMin: 20,
      marksPerCorrectCenti: 100,
      negativeMarkCenti: 25,
      shuffleQuestions: true,
      shuffleOptions: true,
      questionIds: [
        "q_bn_real_20",
        "q_bn_real_21",
        "q_bn_real_22",
        "q_bn_real_24",
        "q_bn_real_25",
        "q_bn_real_27",
        "q_bn_real_28",
        "q_bn_real_16",
        "q_phys_extra_01",
        "q_chem_extra_02",
      ],
    },
    {
      id: "exam_medical_live",
      title: "মেডিকেল ভর্তি প্রস্তুতি — জীববিজ্ঞান ও রসায়ন লাইভ টেস্ট",
      slug: "medical-admission-bio-chem-live",
      type: "LIVE_MODEL_TEST" as const,
      targetTrack: "GENERAL" as const,
      categoryCode: "MEDICAL",
      subjectId: "sub_bio",
      difficulty: 2,
      videoLessonId: "vid_bio_cell",
      requireVideoBeforeExam: false,
      minVideoWatchPercent: 80,
      visibility: "PUBLIC" as const,
      status: "PUBLISHED" as const,
      latestVersion: 1,
      durationMin: 15,
      marksPerCorrectCenti: 100,
      negativeMarkCenti: 25,
      shuffleQuestions: true,
      shuffleOptions: true,
      questionIds: [
        "q_bn_real_27",
        "q_bn_real_28",
        "q_bn_real_29",
        "q_bn_real_30",
        "q_bn_real_24",
        "q_bn_real_26",
        "q_bio_extra_01",
        "q_bio_extra_03",
        "q_chem_extra_01",
        "q_chem_extra_03",
      ],
    },
    {
      id: "exam_ntrca_18_practice",
      title: "১৮তম এনটিআরসিএ প্রিলিমিনারি — বাংলা, ইংরেজি ও গণিত স্প্রিন্ট",
      slug: "ntrca-18-preliminary-sprint",
      type: "PRACTICE" as const,
      targetTrack: "NTRCA" as const,
      categoryCode: "NTRCA",
      subjectId: "sub_bn",
      difficulty: 2,
      videoLessonId: "vid_bn_shondhi",
      requireVideoBeforeExam: false,
      minVideoWatchPercent: 80,
      visibility: "PUBLIC" as const,
      status: "PUBLISHED" as const,
      latestVersion: 1,
      durationMin: 15,
      marksPerCorrectCenti: 100,
      negativeMarkCenti: 50,
      shuffleQuestions: true,
      shuffleOptions: true,
      questionIds: [
        "q_bn_real_01",
        "q_bn_real_02",
        "q_bn_real_05",
        "q_bn_real_06",
        "q_bn_real_08",
        "q_bn_real_10",
        "q_bn_real_15",
        "q_bn_real_17",
        "q_bn_extra_01",
        "q_en_extra_03",
      ],
    },
    {
      id: "exam_bcs_48_upcoming",
      title: "৪৮তম বিসিএস প্রিলিমিনারি — গ্র্যান্ড লাইভ মডেল টেস্ট #০২",
      slug: "bcs-48-grand-live-upcoming-02",
      type: "LIVE_MODEL_TEST" as const,
      targetTrack: "BCS" as const,
      categoryCode: "BCS",
      subjectId: "sub_bd",
      difficulty: 3,
      visibility: "PUBLIC" as const,
      status: "PUBLISHED" as const,
      latestVersion: 1,
      durationMin: 60,
      marksPerCorrectCenti: 100,
      negativeMarkCenti: 50,
      shuffleQuestions: true,
      shuffleOptions: true,
      startsAt: new Date(Date.now() + 24 * 3600_000),
      endsAt: new Date(Date.now() + 48 * 3600_000),
      questionIds: [
        "q_bn_real_01",
        "q_bn_real_02",
        "q_bn_real_03",
        "q_bn_real_05",
        "q_bn_real_06",
        "q_bn_real_09",
        "q_bn_real_11",
        "q_bn_real_14",
        "q_bd_extra_04",
        "q_bd_extra_05",
      ],
    },
    {
      id: "exam_du_a_upcoming",
      title: "ঢাবি 'ক' ইউনিট বিজ্ঞান — সাপ্তাহিক মেরিট স্প্রিন্ট",
      slug: "du-unit-a-weekly-merit-sprint-upcoming",
      type: "LIVE_MODEL_TEST" as const,
      targetTrack: "GENERAL" as const,
      categoryCode: "ADMISSION",
      subjectId: "sub_phys",
      difficulty: 3,
      visibility: "PUBLIC" as const,
      status: "PUBLISHED" as const,
      latestVersion: 1,
      durationMin: 45,
      marksPerCorrectCenti: 100,
      negativeMarkCenti: 25,
      shuffleQuestions: true,
      shuffleOptions: true,
      startsAt: new Date(Date.now() + 72 * 3600_000),
      endsAt: new Date(Date.now() + 96 * 3600_000),
      questionIds: [
        "q_bn_real_20",
        "q_bn_real_21",
        "q_bn_real_24",
        "q_bn_real_25",
        "q_bn_real_27",
        "q_bn_real_28",
        "q_phys_extra_04",
        "q_chem_extra_04",
      ],
    },
    ...EXTENDED_EXAMS,
  ]

  const examRevisionIds = new Map<string, string>()
  for (const ex of extraExams) {
    const slug = ex.slug || ex.id
    const exWithMeta = ex as typeof ex & {
      categoryCode?: string
      subjectId?: string
      difficulty?: number
      videoLessonId?: string
      requireVideoBeforeExam?: boolean
      minVideoWatchPercent?: number
      startsAt?: Date
      endsAt?: Date
    }
    const resolvedCategoryId =
      categoryIdByCode.get(
        exWithMeta.categoryCode ??
        (ex.id.includes("medical")
          ? "MEDICAL"
          : ex.id.includes("du_")
            ? "ADMISSION"
            : ex.targetTrack)
      ) ?? null
    const resolvedVideoId =
      exWithMeta.videoLessonId && seededVideoIds.has(exWithMeta.videoLessonId)
        ? exWithMeta.videoLessonId
        : ex.id === "exam_bank_ad_01" && seededVideoIds.has("vid_bank")
          ? "vid_bank"
          : ex.id === "exam_bcs_47_live" && seededVideoIds.has("vid_const")
            ? "vid_const"
            : ex.id === "exam_bank_ad_live" && seededVideoIds.has("vid_bank")
              ? "vid_bank"
              : null
    const resolvedSubjectId =
      exWithMeta.subjectId ??
      (ex.targetTrack === "BANK"
        ? "sub_econ"
        : ex.targetTrack === "BCS"
          ? "sub_bd"
          : null)

    await prisma.exam.upsert({
      where: { id: ex.id },
      update: {
        title: ex.title,
        type: ex.type,
        visibility: ex.visibility,
        targetTrack: ex.targetTrack,
        categoryId: resolvedCategoryId,
        subjectId: resolvedSubjectId,
        difficulty: exWithMeta.difficulty ?? 2,
        questionCount: ex.questionIds.length,
        hasSolutions: true,
        videoLessonId: resolvedVideoId,
        requireVideoBeforeExam: Boolean(exWithMeta.requireVideoBeforeExam),
        minVideoWatchPercent: exWithMeta.minVideoWatchPercent ?? 80,
        status: ex.status,
        durationMin: ex.durationMin,
        marksPerCorrectCenti: ex.marksPerCorrectCenti,
        negativeMarkCenti: ex.negativeMarkCenti,
        startsAt: exWithMeta.startsAt ?? null,
        endsAt: exWithMeta.endsAt ?? null,
      },
      create: {
        id: ex.id,
        title: ex.title,
        slug,
        type: ex.type,
        visibility: ex.visibility,
        targetTrack: ex.targetTrack,
        categoryId: resolvedCategoryId,
        subjectId: resolvedSubjectId,
        difficulty: exWithMeta.difficulty ?? 2,
        questionCount: ex.questionIds.length,
        hasSolutions: true,
        videoLessonId: resolvedVideoId,
        requireVideoBeforeExam: Boolean(exWithMeta.requireVideoBeforeExam),
        minVideoWatchPercent: exWithMeta.minVideoWatchPercent ?? 80,
        status: ex.status,
        latestVersion: Math.max(1, ex.latestVersion),
        durationMin: ex.durationMin,
        marksPerCorrectCenti: ex.marksPerCorrectCenti,
        negativeMarkCenti: ex.negativeMarkCenti,
        shuffleQuestions: ex.shuffleQuestions,
        shuffleOptions: ex.shuffleOptions,
        startsAt: exWithMeta.startsAt ?? null,
        endsAt: exWithMeta.endsAt ?? null,
        createdById: admin.id,
      },
    })

    for (let i = 0; i < ex.questionIds.length; i++) {
      const qid = ex.questionIds[i]!
      await prisma.examQuestion.upsert({
        where: { examId_questionId: { examId: ex.id, questionId: qid } },
        update: { order: i + 1 },
        create: { examId: ex.id, questionId: qid, order: i + 1 },
      })
    }

    const rev = await prisma.examRevision.upsert({
      where: { examId_version: { examId: ex.id, version: 1 } },
      update: { title: ex.title, durationMin: ex.durationMin },
      create: {
        examId: ex.id,
        version: 1,
        title: ex.title,
        durationMin: ex.durationMin,
        marksPerCorrectCenti: ex.marksPerCorrectCenti,
        negativeMarkCenti: ex.negativeMarkCenti,
        shuffleQuestions: ex.shuffleQuestions,
        shuffleOptions: ex.shuffleOptions,
      },
    })
    examRevisionIds.set(ex.id, rev.id)

    for (let i = 0; i < ex.questionIds.length; i++) {
      const qrId = questionRevisionIds.get(ex.questionIds[i]!)
      if (!qrId) continue
      await prisma.examRevisionQuestion.upsert({
        where: {
          examRevisionId_questionRevisionId: {
            examRevisionId: rev.id,
            questionRevisionId: qrId,
          },
        },
        update: { position: i + 1 },
        create: {
          examRevisionId: rev.id,
          questionRevisionId: qrId,
          position: i + 1,
        },
      })
    }
  }

  // 9. Seeded Completed ExamAttempt + FSRS UserQuestionProgress (Real Non-Zero Analytics!)
  const firstExam = extraExams[0]
  if (firstExam && examRevisionIds.get(firstExam.id)) {
    const existingAttempts = await prisma.examAttempt.count({
      where: { userId: student.id },
    })
    if (existingAttempts === 0) {
      await prisma.examAttempt.create({
        data: {
          userId: student.id,
          examId: firstExam.id,
          examRevisionId: examRevisionIds.get(firstExam.id)!,
          attemptNumber: 1,
          status: "SUBMITTED",
          startedAt: new Date(Date.now() - 5 * 3600_000),
          expiresAt: new Date(Date.now() - 4 * 3600_000),
          submittedAt: new Date(Date.now() - 4.7 * 3600_000),
          durationSec: 420,
          totalCorrect: 5,
          totalWrong: 1,
          totalSkipped: 0,
          finalScoreCenti: 450,
          whatIfNoGuessScoreCenti: 500,
          secondThoughtLossCenti: 50,
          tabSwitchCount: 0,
        },
      })
    }
  }

  const progressSeeds = [
    { qId: "q_bn_real_01", reps: 3, mistakes: 0, daysAgo: -1 },
    { qId: "q_bn_real_05", reps: 2, mistakes: 1, daysAgo: 0 },
    { qId: "q_bn_real_10", reps: 1, mistakes: 2, daysAgo: 1 },
    { qId: "q_bn_real_14", reps: 2, mistakes: 0, daysAgo: -2 },
    { qId: "q_bn_real_20", reps: 1, mistakes: 1, daysAgo: 1 },
    { qId: "q_bn_real_24", reps: 2, mistakes: 0, daysAgo: -1 },
    { qId: "q_bn_real_27", reps: 4, mistakes: 0, daysAgo: -3 },
  ]
  for (const ps of progressSeeds) {
    await prisma.userQuestionProgress.upsert({
      where: {
        userId_questionId: { userId: student.id, questionId: ps.qId },
      },
      update: {},
      create: {
        userId: student.id,
        questionId: ps.qId,
        repetitions: ps.reps,
        intervalDays: Math.max(1, ps.reps * 2),
        mistakeCount: ps.mistakes,
        nextReviewAt: new Date(Date.now() - ps.daysAgo * 86_400_000),
        lastReviewedAt: new Date(Date.now() - 86_400_000),
      },
    })
  }

  // 10. Friend Challenges, Mnemonics & Reports
  if (firstExam && examRevisionIds.get(firstExam.id)) {
    const chl = await prisma.friendChallenge.upsert({
      where: { inviteCode: "BCS47LIVE" },
      update: {
        status: "OPEN",
        expiresAt: new Date(Date.now() + 7 * 24 * 3600_000),
      },
      create: {
        hostId: student.id,
        examId: firstExam.id,
        examRevisionId: examRevisionIds.get(firstExam.id)!,
        inviteCode: "BCS47LIVE",
        status: "OPEN",
        expiresAt: new Date(Date.now() + 7 * 24 * 3600_000),
      },
    })
    await prisma.challengeParticipant.upsert({
      where: {
        challengeId_userId: { challengeId: chl.id, userId: student.id },
      },
      update: {},
      create: { challengeId: chl.id, userId: student.id },
    })
  }

  const mnemonicSeeds = [
    ...platform.mnemonics.map((m) => ({
      id: m.id,
      questionId: m.questionId,
      content: m.content,
      upvotesCount: m.upvotesCount,
    })),
    {
      id: "mne_bn_02",
      questionId: "q_bn_real_07",
      content:
        "মুমূর্ষু ও পিপীলিকা বানান মনে রাখার সূত্র: 'হ্রস্ব–দীর্ঘ–হ্রস্ব' (ু - ূ - ু এবং ি - ী - ি)। মাঝখানেরটি সবসময় দীর্ঘ!",
      upvotesCount: 38,
    },
    {
      id: "mne_bn_03",
      questionId: "q_bn_real_27",
      content:
        "কোষের অঙ্গাণু শর্টকাট: মাইটোকন্ড্রিয়া = পাওয়ার হাউস (শক্তিঘর), রাইবোজোম = প্রোটিন ফ্যাক্টরি, লাইসোজোম = সুইসাইডাল ব্যাগ।",
      upvotesCount: 31,
    },
  ]
  for (const mn of mnemonicSeeds) {
    await prisma.questionMnemonic.upsert({
      where: { id: mn.id },
      update: { content: mn.content, status: "PUBLISHED" },
      create: {
        id: mn.id,
        questionId: mn.questionId,
        userId: student.id,
        content: mn.content,
        upvotesCount: mn.upvotesCount,
        status: "PUBLISHED",
      },
    })
  }

  const existingReports = await prisma.questionReport.count()
  if (existingReports === 0) {
    await prisma.questionReport.create({
      data: {
        questionId: "q_bn_real_01",
        reportedById: student.id,
        reason: "UNCLEAR_EXPLANATION",
        details: "অনুচ্ছেদ ২৭ ও ২৮ এর পাশাপাশি ২৯ নং অনুচ্ছেদের উল্লেখ থাকলে আরও ভালো হতো।",
        status: "PENDING",
      },
    })
  }

  // 11. Hierarchical Question Bank Folders & Reusable Canonical Past Papers
  // Every paper links to ONE canonical reusable PUBLISHED Exam (zero duplicate exams across 10M+ users!)
  const scienceIds = ["sub_phys", "sub_chem", "sub_bio", "sub_math"]
  const topicToSubject = new Map(BANGLA_EXTRA_TOPICS.map((t) => [t.id, t.subjectId]))
  const publishedPool = allQuestionsToSeed.filter((q) => q.status === "PUBLISHED")

  type SeedFolderDef = {
    id: string
    parentId: string | null
    slug: string
    name: string
    shortCode: string
    category: string
    subtitle: string
    totalQuestions: number
    papers: Array<{
      id: string
      title: string
      subtitle: string
      unitCode: string
      year: string
      durationMin: number
      sourceTag: string
      subjectIds: string[]
    }>
  }

  const extraNestedFolders: SeedFolderDef[] = [
    {
      id: "qb_bcs_subject",
      parentId: "qb_bcs",
      slug: "bcs-subject-wise",
      name: "Subject-Wise BCS Archive",
      shortCode: "BCS-SUB",
      category: "BCS",
      subtitle: "বাংলা, ইংরেজি, সংবিধান ও গণিত অধ্যায়ভিত্তিক বিসিএস প্রশ্নব্যাংক",
      totalQuestions: 480,
      papers: [
        {
          id: "paper_bcs_sub_bn",
          title: "BCS বাংলা ভাষা ও সাহিত্য",
          subtitle: "১০ম–৪৬তম বিসিএস বাছাইকৃত বাংলা প্রশ্নসেট",
          unitCode: "বাংলা",
          year: "10th-46th",
          durationMin: 30,
          sourceTag: "BCS Bangla",
          subjectIds: ["sub_bn"],
        },
        {
          id: "paper_bcs_sub_bd",
          title: "BCS বাংলাদেশ বিষয়াবলি ও সংবিধান",
          subtitle: "সংবিধান, মুক্তিযুদ্ধ ও ইতিহাস গুরুত্বপূর্ণ সেট",
          unitCode: "বাংলাদেশ",
          year: "10th-46th",
          durationMin: 30,
          sourceTag: "BCS Bangladesh",
          subjectIds: ["sub_bd"],
        },
        {
          id: "paper_bcs_sub_en",
          title: "BCS English Grammar & Usage",
          subtitle: "Voice, Idioms, Preposition ও Correction",
          unitCode: "English",
          year: "10th-46th",
          durationMin: 30,
          sourceTag: "BCS English",
          subjectIds: ["sub_en"],
        },
        {
          id: "paper_bcs_sub_math",
          title: "BCS গণিত ও মানসিক দক্ষতা",
          subtitle: "পাটিগণিত, বীজগণিত ও জ্যামিতি শর্টকাট সেট",
          unitCode: "গণিত",
          year: "10th-46th",
          durationMin: 40,
          sourceTag: "BCS Math",
          subjectIds: ["sub_math", "sub_econ"],
        },
      ],
    },
    {
      id: "qb_du_a",
      parentId: "qb_du",
      slug: "du-unit-a-science",
      name: "DU Unit A (Science)",
      shortCode: "DU-A",
      category: "ADMISSION",
      subtitle: "ঢাকা বিশ্ববিদ্যালয় 'ক' ইউনিট (বিজ্ঞান) বিগত বছরের প্রশ্ন",
      totalQuestions: 300,
      papers: [
        {
          id: "paper_du_a_24_25",
          title: "DU Unit A 2024-25",
          subtitle: "পদার্থবিজ্ঞান, রসায়ন, জীববিজ্ঞান ও উচ্চতর গণিত",
          unitCode: "Unit A",
          year: "2024-25",
          durationMin: 45,
          sourceTag: "DU Unit A",
          subjectIds: scienceIds,
        },
        {
          id: "paper_du_a_23_24",
          title: "DU Unit A 2023-24",
          subtitle: "বিজ্ঞান অনুষদ অফিশিয়াল প্রশ্নপত্র",
          unitCode: "Unit A",
          year: "2023-24",
          durationMin: 45,
          sourceTag: "DU Unit A",
          subjectIds: scienceIds,
        },
        {
          id: "paper_du_a_22_23",
          title: "DU Unit A 2022-23",
          subtitle: "বিজ্ঞান অনুষদ সলভড MCQ সেট",
          unitCode: "Unit A",
          year: "2022-23",
          durationMin: 45,
          sourceTag: "DU Unit A",
          subjectIds: scienceIds,
        },
      ],
    },
    {
      id: "qb_du_b",
      parentId: "qb_du",
      slug: "du-unit-b-arts",
      name: "DU Unit B (Arts & Law)",
      shortCode: "DU-B",
      category: "ADMISSION",
      subtitle: "ঢাকা বিশ্ববিদ্যালয় 'খ' ইউনিট (কলা, আইন ও সামাজিক বিজ্ঞান)",
      totalQuestions: 240,
      papers: [
        {
          id: "paper_du_b_24_25",
          title: "DU Unit B 2024-25",
          subtitle: "বাংলা, ইংরেজি ও সাধারণ জ্ঞান",
          unitCode: "Unit B",
          year: "2024-25",
          durationMin: 45,
          sourceTag: "DU Unit B",
          subjectIds: ["sub_bn", "sub_en", "sub_bd"],
        },
        {
          id: "paper_du_b_23_24",
          title: "DU Unit B 2023-24",
          subtitle: "কলা ও আইন অনুষদ বিগত প্রশ্ন",
          unitCode: "Unit B",
          year: "2023-24",
          durationMin: 45,
          sourceTag: "DU Unit B",
          subjectIds: ["sub_bn", "sub_en", "sub_bd"],
        },
      ],
    },
    {
      id: "qb_du_c",
      parentId: "qb_du",
      slug: "du-unit-c-business",
      name: "DU Unit C (Business)",
      shortCode: "DU-C",
      category: "ADMISSION",
      subtitle: "ঢাকা বিশ্ববিদ্যালয় 'গ' ইউনিট (ব্যবসায় শিক্ষা)",
      totalQuestions: 240,
      papers: [
        {
          id: "paper_du_c_24_25",
          title: "DU Unit C 2024-25",
          subtitle: "বাংলা, ইংরেজি, ব্যাংকিং ও অর্থনীতি",
          unitCode: "Unit C",
          year: "2024-25",
          durationMin: 45,
          sourceTag: "DU Unit C",
          subjectIds: ["sub_econ", "sub_en", "sub_bn"],
        },
        {
          id: "paper_du_c_23_24",
          title: "DU Unit C 2023-24",
          subtitle: "ব্যবসায় শিক্ষা অনুষদ বিগত প্রশ্ন",
          unitCode: "Unit C",
          year: "2023-24",
          durationMin: 45,
          sourceTag: "DU Unit C",
          subjectIds: ["sub_econ", "sub_en", "sub_bn"],
        },
      ],
    },
  ]

  const extraDentalYears = [
    "2020-21",
    "2019-20",
    "2018-19",
    "2017-18",
    "2016-17",
  ]

  const allFolderDefs: SeedFolderDef[] = [
    ...hub.questionBankFolders.map((f) => {
      const slug =
        f.slug ??
        f.name
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-|-$/g, "")
      const extraPapers =
        f.id === "qb_dental"
          ? extraDentalYears.map((yr) => ({
            id: `paper_dental_${yr.replace("-", "_")}`,
            title: `Dental ${yr}`,
            subtitle: `BDS ডেন্টাল ভর্তি পরীক্ষা ${yr} — জীববিজ্ঞান, রসায়ন, পদার্থবিজ্ঞান ও ইংরেজি`,
            unitCode: "BDS",
            year: yr,
            durationMin: 60,
            sourceTag: "Dental",
            subjectIds: scienceIds,
          }))
          : []
      return {
        id: f.id,
        parentId: f.parentId ?? null,
        slug,
        name: f.name,
        shortCode: f.shortCode,
        category: f.category,
        subtitle: f.subtitle,
        totalQuestions: f.totalQuestions,
        papers: [
          ...f.papers.map((p) => ({
            id: p.id,
            title: p.title,
            subtitle: p.subtitle,
            unitCode: p.unitCode,
            year: p.year,
            durationMin: p.durationMin,
            sourceTag: p.sourceTag,
            subjectIds:
              f.category === "MEDICAL" ||
                p.title.includes("Science") ||
                p.unitCode === "Unit A"
                ? scienceIds
                : p.subjectIds,
          })),
          ...extraPapers,
        ],
      }
    }),
    ...extraNestedFolders,
  ]

  // Sort parent folders first (depth 0 -> depth 1) so FK parentId always resolves cleanly
  const folderDefById = new Map(allFolderDefs.map((f) => [f.id, f]))
  const computeMeta = (f: SeedFolderDef): { path: string; depth: number } => {
    const chain: string[] = []
    let cursor: SeedFolderDef | undefined = f
    while (cursor) {
      chain.unshift(cursor.id)
      cursor = cursor.parentId ? folderDefById.get(cursor.parentId) : undefined
    }
    return {
      path: `/${chain.join("/")}/`,
      depth: Math.max(0, chain.length - 1),
    }
  }

  const orderedFolderDefs = [...allFolderDefs].sort(
    (a, b) => computeMeta(a).depth - computeMeta(b).depth
  )

  const pickReusableQuestionsForPaper = (
    subjectIds: string[],
    paperSeedIdx: number,
    targetCount = 12
  ) => {
    const subjectSet = new Set(subjectIds)
    const primary = publishedPool.filter((q) => {
      const sid = topicToSubject.get(q.topicId)
      return sid ? subjectSet.has(sid) : false
    })
    const secondary = publishedPool.filter((q) => !primary.includes(q))
    const combined = [...primary, ...secondary]
    if (combined.length === 0) return []
    const count = Math.min(targetCount, combined.length)
    const offset = (paperSeedIdx * 3) % combined.length
    const selected: typeof publishedPool = []
    for (let k = 0; k < count; k++) {
      selected.push(combined[(offset + k) % combined.length]!)
    }
    return selected
  }

  const folderIdMap = new Map<string, string>()
  let paperGlobalIdx = 0

  for (let i = 0; i < orderedFolderDefs.length; i++) {
    const folder = orderedFolderDefs[i]!
    const meta = computeMeta(folder)
    const resolvedParentId = folder.parentId
      ? (folderIdMap.get(folder.parentId) ?? folder.parentId)
      : null
    const childCount = allFolderDefs.filter(
      (c) => c.parentId === folder.id
    ).length

    const resolvedFolderCategoryId =
      categoryIdByCode.get(folder.category) ??
      categoryIdByCode.get("GENERAL") ??
      null

    const upsertedFolder = await prisma.questionBankFolder.upsert({
      where: { shortCode: folder.shortCode },
      update: {
        parentId: resolvedParentId,
        categoryId: resolvedFolderCategoryId,
        slug: folder.slug,
        name: folder.name,
        category: folder.category,
        subtitle: folder.subtitle,
        path: meta.path,
        depth: meta.depth,
        childFolderCount: childCount,
        paperCount: folder.papers.length,
        totalQuestions: folder.totalQuestions,
        order: i + 1,
        deletedAt: null,
      },
      create: {
        id: folder.id,
        parentId: resolvedParentId,
        categoryId: resolvedFolderCategoryId,
        slug: folder.slug,
        name: folder.name,
        shortCode: folder.shortCode,
        category: folder.category,
        subtitle: folder.subtitle,
        path: meta.path,
        depth: meta.depth,
        childFolderCount: childCount,
        paperCount: folder.papers.length,
        totalQuestions: folder.totalQuestions,
        order: i + 1,
      },
    })
    folderIdMap.set(folder.id, upsertedFolder.id)

    for (let j = 0; j < folder.papers.length; j++) {
      const p = folder.papers[j]!
      paperGlobalIdx += 1
      const paperQuestions = pickReusableQuestionsForPaper(
        p.subjectIds,
        paperGlobalIdx,
        12
      )
      const canonicalExamId = `exam_qb_${p.id}`
      const canonicalSlug = `qb-${p.id}`
      const track: TargetTrack =
        folder.category === "BCS"
          ? "BCS"
          : folder.category === "BANK"
            ? "BANK"
            : "GENERAL"

      const canonicalExam = await prisma.exam.upsert({
        where: { id: canonicalExamId },
        update: {
          title: p.title,
          type: "PRACTICE",
          visibility: "PUBLIC",
          targetTrack: track,
          categoryId: resolvedFolderCategoryId,
          status: "PUBLISHED",
          durationMin: p.durationMin,
          marksPerCorrectCenti: 100,
          negativeMarkCenti: folder.category === "BCS" ? 50 : 25,
          deletedAt: null,
        },
        create: {
          id: canonicalExamId,
          title: p.title,
          slug: canonicalSlug,
          type: "PRACTICE",
          visibility: "PUBLIC",
          targetTrack: track,
          categoryId: resolvedFolderCategoryId,
          status: "PUBLISHED",
          latestVersion: 1,
          durationMin: p.durationMin,
          marksPerCorrectCenti: 100,
          negativeMarkCenti: folder.category === "BCS" ? 50 : 25,
          shuffleQuestions: true,
          shuffleOptions: true,
          createdById: admin.id,
        },
      })

      for (let qIdx = 0; qIdx < paperQuestions.length; qIdx++) {
        const q = paperQuestions[qIdx]!
        await prisma.examQuestion.upsert({
          where: {
            examId_questionId: {
              examId: canonicalExam.id,
              questionId: q.id,
            },
          },
          update: { order: qIdx + 1 },
          create: {
            examId: canonicalExam.id,
            questionId: q.id,
            order: qIdx + 1,
          },
        })
      }

      const rev = await prisma.examRevision.upsert({
        where: { examId_version: { examId: canonicalExam.id, version: 1 } },
        update: { title: p.title, durationMin: p.durationMin },
        create: {
          examId: canonicalExam.id,
          version: 1,
          title: p.title,
          durationMin: p.durationMin,
          marksPerCorrectCenti: 100,
          negativeMarkCenti: folder.category === "BCS" ? 50 : 25,
          shuffleQuestions: true,
          shuffleOptions: true,
        },
      })

      for (let qIdx = 0; qIdx < paperQuestions.length; qIdx++) {
        const qrId = questionRevisionIds.get(paperQuestions[qIdx]!.id)
        if (!qrId) continue
        await prisma.examRevisionQuestion.upsert({
          where: {
            examRevisionId_questionRevisionId: {
              examRevisionId: rev.id,
              questionRevisionId: qrId,
            },
          },
          update: { position: qIdx + 1 },
          create: {
            examRevisionId: rev.id,
            questionRevisionId: qrId,
            position: qIdx + 1,
          },
        })
      }

      await prisma.questionBankPaper.upsert({
        where: { id: p.id },
        update: {
          folderId: upsertedFolder.id,
          examId: canonicalExam.id,
          title: p.title,
          subtitle: p.subtitle,
          unitCode: p.unitCode,
          year: p.year,
          questionCount: paperQuestions.length,
          durationMin: p.durationMin,
          sourceTag: p.sourceTag,
          subjectIds: p.subjectIds,
          isPracticeExam: true,
          order: j + 1,
          deletedAt: null,
        },
        create: {
          id: p.id,
          folderId: upsertedFolder.id,
          examId: canonicalExam.id,
          title: p.title,
          subtitle: p.subtitle,
          unitCode: p.unitCode,
          year: p.year,
          questionCount: paperQuestions.length,
          durationMin: p.durationMin,
          sourceTag: p.sourceTag,
          subjectIds: p.subjectIds,
          isPracticeExam: true,
          order: j + 1,
        },
      })
    }
  }

  // 12. Community Posts, Comments, Study Reels & Follows
  const baizidId = peerUsers.get("baizid@vittimul.com") ?? admin.id
  const safiId = peerUsers.get("safi@vittimul.com") ?? admin.id
  const habibaId = peerUsers.get("habiba@vittimul.com") ?? admin.id
  const souravId = peerUsers.get("sourav@vittimul.com") ?? admin.id

  const existingPosts = await prisma.communityPost.count()
  if (existingPosts === 0) {
    const p1 = await prisma.communityPost.create({
      data: {
        authorId: baizidId,
        authorBadge: "BCS Top 1%",
        content:
          "সংবিধানের অনুচ্ছেদ ৭, ৭ক ও ৭খ নিয়ে কনফিউশন কাটানোর সহজ টেকনিক:\n• ৭ = সংবিধানের প্রাধান্য\n• ৭ক = বাতিল/স্থগিতকরণ অপরাধ\n• ৭খ = মৌলিক বিধান সংশোধন অযোগ্য\n\nপ্রতিদিন সকালের স্পেসড রিভিউয়ে ৫ মিনিট দেখলেই আর ভুল হবে না।",
        tags: ["bcs", "constitution", "notes"],
      },
    })
    await prisma.communityComment.create({
      data: {
        postId: p1.id,
        authorId: souravId,
        content: "দারুণ শর্টকাট! ৪৬তম বিসিএস-এ এই টপিক থেকে প্রশ্ন এসেছিল।",
      },
    })
    await prisma.communityPostLike.createMany({
      data: [
        { postId: p1.id, userId: souravId },
        { postId: p1.id, userId: safiId },
      ],
      skipDuplicates: true,
    })

    await prisma.communityPost.create({
      data: {
        authorId: safiId,
        authorBadge: "DU Science",
        content:
          "ঢাবি 'ক' ও মেডিকেল ভর্তি পরীক্ষায় রসায়নের pH অংক ২ সেকেন্ডে করার শর্টকাট: তীব্র মনবেসিক এসিড (HCl/HNO₃)-এর ঘনমাত্রা 10⁻ⁿ M হলে সরাসরি pH = n! যেমন 0.001 M HCl = 10⁻³ M ⇒ pH = 3।",
        tags: ["du-science", "chemistry", "medical"],
      },
    })

    await prisma.communityPost.create({
      data: {
        authorId: habibaId,
        authorBadge: "Explorer",
        content:
          "আজকে Quick Practice থেকে বাংলা ব্যাকরণ ও English Prepositions এর ১৫টি প্রশ্নের স্প্রিন্ট দিলাম। What-If No-Guess Analytics দেখে বুঝলাম আন্দাজে দাগানো কমালে স্কোর +২.৫০ বাড়ে!",
        tags: ["english", "bangla", "notes"],
      },
    })
  }

  const existingReels = await prisma.studyReel.count()
  if (existingReels === 0) {
    await prisma.studyReel.createMany({
      data: [
        {
          authorId: baizidId,
          subject: "সংবিধান",
          title: "৩০ সেকেন্ডে অনুচ্ছেদ ৭, ৭ক, ৭খ",
          tip: "৭ = প্রাধান্য, ৭ক = ক্যান্সেল অপরাধ, ৭খ = খতম করা যাবে না।",
          durationLabel: "30s read",
          views: 1420,
        },
        {
          authorId: safiId,
          subject: "জীববিজ্ঞান",
          title: "মাইটোকন্ড্রিয়া বনাম রাইবোজোম",
          tip: "মাইটোকন্ড্রিয়া = কোষের শক্তিঘর (ATP), রাইবোজোম = প্রোটিন ফ্যাক্টরি।",
          durationLabel: "25s read",
          views: 1120,
        },
        {
          authorId: souravId,
          subject: "গণিত শর্টকাট",
          title: "ক্রমিক শতকরা পরিবর্তন",
          tip: "নীট পরিবর্তন = a + b + (ab / 100)। +২০% ও -২০% হলে নীট পরিবর্তন = -৪%।",
          durationLabel: "20s read",
          views: 1295,
        },
        {
          authorId: habibaId,
          subject: "বাংলা বানান",
          title: "মুমূর্ষু ও পিপীলিকা ট্রিক",
          tip: "দুটিতেই 'হ্রস্ব–দীর্ঘ–হ্রস্ব' নিয়ম: মুমূর্ষু (ু–ূ–ু), পিপীলিকা (ি–ী–ি)।",
          durationLabel: "20s read",
          views: 940,
        },
      ],
    })
  }

  await prisma.userFollow.upsert({
    where: {
      followerId_followingId: {
        followerId: student.id,
        followingId: baizidId,
      },
    },
    update: {},
    create: { followerId: student.id, followingId: baizidId },
  })

  // 13. Starter AI Tutor Session
  const existingAi = await prisma.aiTutorSession.count({
    where: { userId: student.id },
  })
  if (existingAi === 0) {
    await prisma.aiTutorSession.create({
      data: {
        userId: student.id,
        title: "অনুচ্ছেদ ২৭ বনাম ২৮ — সংবিধান নোট",
        messages: {
          create: [
            {
              role: "user",
              content: "বাংলাদেশের সংবিধানের অনুচ্ছেদ ২৭ ও ২৮ এর মূল পার্থক্য কী?",
            },
            {
              role: "assistant",
              relatedTopic: "বাংলাদেশের সংবিধান ও অনুচ্ছেদ",
              content:
                "**অনুচ্ছেদ ২৭:** আইনের দৃষ্টিতে সমতা — সকল নাগরিক আইনের চোখে সমান ও সমান আশ্রয় লাভের অধিকারী।\n\n**অনুচ্ছেদ ২৮:** ধর্ম, গোষ্ঠী, বর্ণ, নারী-পুরুষভেদ বা জন্মস্থানের কারণে রাষ্ট্র কোনো নাগরিকের প্রতি বৈষম্য করবে না (এবং নারী-শিশু ও অনগ্রসর অংশের জন্য বিশেষ বিধানের সুযোগ থাকবে)।",
            },
          ],
        },
      },
    })
  }

  // 14. Seed Battle Matches & Daily Learning Activity for Demo Student
  const existingBattles = await prisma.battleMatch.count({
    where: { userId: student.id },
  })
  if (existingBattles === 0) {
    await prisma.battleMatch.createMany({
      data: [
        {
          userId: student.id,
          opponentName: "Baizid Hossen",
          opponentHandle: "@baizid",
          subjectName: "বাংলাদেশ বিষয়াবলি",
          topicName: "বাংলাদেশের সংবিধান ও অনুচ্ছেদ",
          questionCount: 10,
          userScore: 8,
          opponentScore: 7,
          outcome: "WIN",
          xpEarned: 59,
          playedAt: new Date(Date.now() - 3 * 3600_000),
        },
        {
          userId: student.id,
          opponentName: "Sourav Sarkar",
          opponentHandle: "@sourav",
          subjectName: "বাংলা ভাষা ও সাহিত্য",
          topicName: "সন্ধি, সমাস, কারক ও বানান শুদ্ধি",
          questionCount: 10,
          userScore: 6,
          opponentScore: 7,
          outcome: "LOSS",
          xpEarned: 16,
          playedAt: new Date(Date.now() - 26 * 3600_000),
        },
      ],
    })
  }

  const dailyBaseline = [8, 12, 6, 15, 10, 14, 12]
  for (let offset = 6; offset >= 0; offset--) {
    const day = new Date()
    day.setUTCHours(0, 0, 0, 0)
    day.setUTCDate(day.getUTCDate() - offset)
    const count = dailyBaseline[6 - offset] ?? 6
    await prisma.dailyLearningActivity.upsert({
      where: { userId_day: { userId: student.id, day } },
      update: {},
      create: {
        userId: student.id,
        day,
        studySec: count * 45,
        questionsAnswered: count,
        reviewsCompleted: Math.floor(count / 2),
      },
    })
  }

  // 15. Extended Modern Seeder (RBAC Staff, Leaderboards, AttemptQuestions, Topic Mastery, Chat, Notifications, Audit Logs)
  await seedExtendedPlatformData({
    studentId: student.id,
    adminId: admin.id,
    peerUsers,
    examRevisionIds,
    categoryIdByCode,
  })

  // 16. Subscription Plans, Promo Coupons & Realistic Demo Billing Orders
  const seededPlansByCode = new Map<string, string>()
  for (const planDef of DEFAULT_SUBSCRIPTION_PLANS) {
    const row = await prisma.subscriptionPlan.upsert({
      where: { code: planDef.code },
      update: {
        name: planDef.name,
        tagline: planDef.tagline,
        description: planDef.description,
        tier: planDef.tier,
        badgeText: planDef.badgeText,
        accentColor: planDef.accentColor,
        monthlyPricePaisa: planDef.monthlyPricePaisa,
        quarterlyPricePaisa: planDef.quarterlyPricePaisa,
        semiAnnualPricePaisa: planDef.semiAnnualPricePaisa,
        yearlyPricePaisa: planDef.yearlyPricePaisa,
        lifetimePricePaisa: planDef.lifetimePricePaisa,
        includesVideos: planDef.includesVideos ?? true,
        dailyExamLimit: planDef.dailyExamLimit,
        dailyAiTutorLimit: planDef.dailyAiTutorLimit,
        maxFriendChallengesPerDay: planDef.maxFriendChallengesPerDay,
        canAccessPremiumQuestionBank: planDef.canAccessPremiumQuestionBank,
        canAccessLiveModelTests: planDef.canAccessLiveModelTests,
        canAccessDetailedAnalytics: planDef.canAccessDetailedAnalytics,
        canAccessCustomDrills: planDef.canAccessCustomDrills,
        canAccessPrioritySupport: planDef.canAccessPrioritySupport,
        adFree: planDef.adFree,
        features: planDef.features,
        sortOrder: planDef.sortOrder,
        isPopular: planDef.isPopular,
        isActive: planDef.isActive,
      },
      create: {
        code: planDef.code,
        slug: planDef.slug,
        name: planDef.name,
        tagline: planDef.tagline,
        description: planDef.description,
        tier: planDef.tier,
        badgeText: planDef.badgeText,
        accentColor: planDef.accentColor,
        monthlyPricePaisa: planDef.monthlyPricePaisa,
        quarterlyPricePaisa: planDef.quarterlyPricePaisa,
        semiAnnualPricePaisa: planDef.semiAnnualPricePaisa,
        yearlyPricePaisa: planDef.yearlyPricePaisa,
        lifetimePricePaisa: planDef.lifetimePricePaisa,
        includesVideos: planDef.includesVideos ?? true,
        dailyExamLimit: planDef.dailyExamLimit,
        dailyAiTutorLimit: planDef.dailyAiTutorLimit,
        maxFriendChallengesPerDay: planDef.maxFriendChallengesPerDay,
        canAccessPremiumQuestionBank: planDef.canAccessPremiumQuestionBank,
        canAccessLiveModelTests: planDef.canAccessLiveModelTests,
        canAccessDetailedAnalytics: planDef.canAccessDetailedAnalytics,
        canAccessCustomDrills: planDef.canAccessCustomDrills,
        canAccessPrioritySupport: planDef.canAccessPrioritySupport,
        adFree: planDef.adFree,
        features: planDef.features,
        sortOrder: planDef.sortOrder,
        isPopular: planDef.isPopular,
        isActive: planDef.isActive,
      },
    })
    seededPlansByCode.set(planDef.code, row.id)
  }

  // Never seed public/demo promotional coupons (e.g. 100% free SCHOLAR100) in production.
  if (!isProduction) {
    for (const couponDef of DEFAULT_PROMO_COUPONS) {
      await prisma.promoCoupon.upsert({
        where: { code: couponDef.code },
        update: {
          title: couponDef.title,
          discountType: couponDef.discountType,
          discountValue: couponDef.discountValue,
          minOrderPaisa: couponDef.minOrderPaisa,
          maxDiscountPaisa: couponDef.maxDiscountPaisa,
          maxRedemptions: couponDef.maxRedemptions,
          maxPerUser: couponDef.maxPerUser,
          isActive: couponDef.isActive,
        },
        create: {
          code: couponDef.code,
          title: couponDef.title,
          discountType: couponDef.discountType,
          discountValue: couponDef.discountValue,
          minOrderPaisa: couponDef.minOrderPaisa,
          maxDiscountPaisa: couponDef.maxDiscountPaisa,
          applicablePlanCodes: couponDef.applicablePlanCodes ?? undefined,
          maxRedemptions: couponDef.maxRedemptions,
          maxPerUser: couponDef.maxPerUser,
          expiresAt: couponDef.expiresInDays
            ? new Date(Date.now() + couponDef.expiresInDays * 86_400_000)
            : null,
          isActive: couponDef.isActive,
          createdById: admin.id,
        },
      })
    }
  }

  const proPlanId = seededPlansByCode.get("PRO")
  const ultimatePlanId = seededPlansByCode.get("ULTIMATE")
  const peerBaizidId = peerUsers.get("baizid@vittimul.com")
  const peerSouravId = peerUsers.get("sourav@vittimul.com")

  if (proPlanId && peerBaizidId) {
    const paidOrder = await prisma.paymentOrder.upsert({
      where: { invoiceNumber: "VTM-202612-SEEDPRO1" },
      update: {},
      create: {
        invoiceNumber: "VTM-202612-SEEDPRO1",
        userId: peerBaizidId,
        planId: proPlanId,
        billingCycle: "YEARLY",
        paymentMethod: "BKASH",
        status: "PAID",
        subtotalPaisa: 249900,
        discountPaisa: 0,
        finalAmountPaisa: 249900,
        currency: "BDT",
        senderNumber: "01700000101",
        transactionId: "BKS9SEEDPRO01",
        paymentNote: "Seeded annual Pro subscription",
        reviewedById: admin.id,
        reviewedAt: new Date(Date.now() - 5 * 86_400_000),
        paidAt: new Date(Date.now() - 5 * 86_400_000),
      },
    })

    await prisma.userSubscription.upsert({
      where: { sourceOrderId: paidOrder.id },
      update: {},
      create: {
        userId: peerBaizidId,
        planId: proPlanId,
        status: "ACTIVE",
        billingCycle: "YEARLY",
        startedAt: new Date(Date.now() - 5 * 86_400_000),
        currentPeriodStart: new Date(Date.now() - 5 * 86_400_000),
        currentPeriodEnd: new Date(Date.now() + 360 * 86_400_000),
        sourceOrderId: paidOrder.id,
        grantedById: admin.id,
      },
    })
  }

  if (ultimatePlanId && peerSouravId) {
    await prisma.paymentOrder.upsert({
      where: { invoiceNumber: "VTM-202612-SEEDREV1" },
      update: {},
      create: {
        invoiceNumber: "VTM-202612-SEEDREV1",
        userId: peerSouravId,
        planId: ultimatePlanId,
        billingCycle: "MONTHLY",
        paymentMethod: "NAGAD",
        status: "UNDER_REVIEW",
        subtotalPaisa: 59900,
        discountPaisa: 0,
        finalAmountPaisa: 59900,
        currency: "BDT",
        senderNumber: "01700000102",
        transactionId: "NGD9SEEDREV02",
        paymentNote: "Pending Nagad verification demo order",
      },
    })
  }

  // -------------------------------------------------------------------------
  // Mobile-First Demo Accounts & Rich Multi-Year Archive Showcase
  // -------------------------------------------------------------------------
  const mobileDemoUser = await prisma.user.upsert({
    where: { email: "mobile_8801811223344@mobile.vittimul.local" },
    update: {
      phone: "+8801811223344",
      phoneVerifiedAt: new Date(),
      hasPassword: false,
      onboardingCompleted: true,
    },
    create: {
      name: "Nusrat Jahan (Mobile OTP)",
      email: "mobile_8801811223344@mobile.vittimul.local",
      phone: "+8801811223344",
      phoneVerifiedAt: new Date(),
      hasPassword: false,
      onboardingCompleted: true,
      profileCompletedAt: new Date(),
      passwordHash: studentHash,
      role: "STUDENT",
      isActive: true,
      emailVerified: true,
      targetTrack: "BCS",
      contributorPoints: 420,
      streakDays: 6,
    },
  })

  // Ensure demo student & admin have phoneVerifiedAt populated
  await prisma.user.updateMany({
    where: { phone: { not: null }, phoneVerifiedAt: null },
    data: { phoneVerifiedAt: new Date() },
  })

  const allSeededQuestions = await prisma.question.findMany({
    where: { status: "PUBLISHED", deletedAt: null },
    include: {
      options: { orderBy: { order: "asc" } },
      revisions: { orderBy: { version: "desc" }, take: 1 },
    },
    orderBy: { createdAt: "asc" },
    take: 40,
  })
  const seededCategories = await prisma.examCategory.findMany({
    where: { deletedAt: null },
    select: { id: true, code: true },
  })
  const catIdByCode = new Map(seededCategories.map((c) => [c.code, c.id]))
  const seededSubjects = await prisma.subject.findMany({
    where: { deletedAt: null },
    select: { id: true, slug: true },
  })
  const firstSubjId = seededSubjects[0]?.id ?? null
  const secondSubjId = seededSubjects[1]?.id ?? firstSubjId
  const thirdSubjId = seededSubjects[2]?.id ?? firstSubjId

  const archivedExamSeeds = [
    {
      id: "exam_arch_46_bcs_mega",
      slug: "46th-bcs-preliminary-mega-model-test-archive",
      title: "৪৬তম বিসিএস প্রিলিমিনারি মেগা মডেল টেস্ট (আর্কাইভ)",
      type: "LIVE_MODEL_TEST" as const,
      targetTrack: "BCS" as const,
      categoryCode: "BCS",
      subjectId: firstSubjId,
      difficulty: 3,
      durationMin: 40,
      archiveYear: 2025,
      archiveSession: "46th BCS Preliminary",
      archiveReason: "Live model test window concluded — preserved for unlimited practice",
      daysAgo: 12,
      totalAttempts: 1842,
      rankedAttempts: 1210,
      avgScoreCenti: 745,
      topScoreCenti: 1000,
      bookmarkCount: 318,
      qSliceStart: 0,
      qCount: 10,
    },
    {
      id: "exam_arch_45_bcs_constitution",
      slug: "45th-bcs-constitution-bangladesh-archive",
      title: "৪৫তম বিসিএস বাংলাদেশ ও সংবিধান স্পেশাল টেস্ট",
      type: "LIVE_MODEL_TEST" as const,
      targetTrack: "BCS" as const,
      categoryCode: "BCS",
      subjectId: secondSubjId,
      difficulty: 2,
      durationMin: 25,
      archiveYear: 2024,
      archiveSession: "45th BCS Batch",
      archiveReason: "Archived after batch completion with full explanations",
      daysAgo: 45,
      totalAttempts: 1420,
      rankedAttempts: 980,
      avgScoreCenti: 685,
      topScoreCenti: 975,
      bookmarkCount: 245,
      qSliceStart: 5,
      qCount: 10,
    },
    {
      id: "exam_arch_bb_ad_2025",
      slug: "bangladesh-bank-ad-2025-archive-model-test",
      title: "Bangladesh Bank AD 2025 Full Preliminary Mock",
      type: "LIVE_MODEL_TEST" as const,
      targetTrack: "BANK" as const,
      categoryCode: "BANK",
      subjectId: thirdSubjId,
      difficulty: 3,
      durationMin: 35,
      archiveYear: 2025,
      archiveSession: "BB AD 2025",
      archiveReason: "Official live ranking closed — archived for practice retakes",
      daysAgo: 20,
      totalAttempts: 964,
      rankedAttempts: 710,
      avgScoreCenti: 620,
      topScoreCenti: 950,
      bookmarkCount: 192,
      qSliceStart: 10,
      qCount: 10,
    },
    {
      id: "exam_arch_du_a_2024",
      slug: "du-unit-a-science-final-model-2024-archive",
      title: "DU Unit A Science Final Revision Model Test 2024",
      type: "PRACTICE" as const,
      targetTrack: "GENERAL" as const,
      categoryCode: "ADMISSION",
      subjectId: firstSubjId,
      difficulty: 2,
      durationMin: 30,
      archiveYear: 2024,
      archiveSession: "DU Admission 2024-25",
      archiveReason: "Admission season archive with immutable answer keys",
      daysAgo: 62,
      totalAttempts: 1105,
      rankedAttempts: 640,
      avgScoreCenti: 710,
      topScoreCenti: 980,
      bookmarkCount: 274,
      qSliceStart: 15,
      qCount: 10,
    },
    {
      id: "exam_arch_mbbs_2024",
      slug: "mbbs-medical-admission-2024-archive-mock",
      title: "MBBS Medical Admission 2024 National Mock Archive",
      type: "LIVE_MODEL_TEST" as const,
      targetTrack: "GENERAL" as const,
      categoryCode: "MEDICAL",
      subjectId: secondSubjId,
      difficulty: 3,
      durationMin: 30,
      archiveYear: 2024,
      archiveSession: "MBBS 2024-25",
      archiveReason: "Medical exam window concluded — archived with solutions",
      daysAgo: 80,
      totalAttempts: 1580,
      rankedAttempts: 1120,
      avgScoreCenti: 790,
      topScoreCenti: 1000,
      bookmarkCount: 410,
      qSliceStart: 20,
      qCount: 10,
    },
    {
      id: "exam_arch_ntrca_18th",
      slug: "18th-ntrca-preliminary-archive-test",
      title: "১৮তম নিবন্ধন (NTRCA) প্রিলিমিনারি পূর্ণাঙ্গ মডেল টেস্ট",
      type: "PRACTICE" as const,
      targetTrack: "NTRCA" as const,
      categoryCode: "NTRCA",
      subjectId: thirdSubjId,
      difficulty: 1,
      durationMin: 25,
      archiveYear: 2023,
      archiveSession: "18th NTRCA",
      archiveReason: "Historical reference archive for NTRCA aspirants",
      daysAgo: 140,
      totalAttempts: 830,
      rankedAttempts: 490,
      avgScoreCenti: 760,
      topScoreCenti: 975,
      bookmarkCount: 135,
      qSliceStart: 2,
      qCount: 8,
    },
  ]

  for (const seedEx of archivedExamSeeds) {
    const qSlice = allSeededQuestions.slice(
      seedEx.qSliceStart,
      seedEx.qSliceStart + seedEx.qCount
    )
    if (qSlice.length === 0) continue

    const archivedAt = new Date(Date.now() - seedEx.daysAgo * 86_400_000)
    const startsAt = new Date(archivedAt.getTime() - 2 * 86_400_000)
    const endsAt = new Date(archivedAt.getTime() - 3600_000)

    const examRow = await prisma.exam.upsert({
      where: { id: seedEx.id },
      update: {
        status: "ARCHIVED",
        archivedAt,
        archivedById: admin.id,
        archiveReason: seedEx.archiveReason,
        archiveYear: seedEx.archiveYear,
        archiveSession: seedEx.archiveSession,
        subjectId: seedEx.subjectId,
        difficulty: seedEx.difficulty,
        questionCount: qSlice.length,
        totalAttempts: seedEx.totalAttempts,
        rankedAttempts: seedEx.rankedAttempts,
        avgScoreCenti: seedEx.avgScoreCenti,
        topScoreCenti: seedEx.topScoreCenti,
        bookmarkCount: seedEx.bookmarkCount,
        hasSolutions: true,
      },
      create: {
        id: seedEx.id,
        title: seedEx.title,
        slug: seedEx.slug,
        type: seedEx.type,
        visibility: "PUBLIC",
        targetTrack: seedEx.targetTrack,
        categoryId: catIdByCode.get(seedEx.categoryCode) ?? null,
        subjectId: seedEx.subjectId,
        status: "ARCHIVED",
        latestVersion: 1,
        durationMin: seedEx.durationMin,
        marksPerCorrectCenti: 100,
        negativeMarkCenti: 50,
        difficulty: seedEx.difficulty,
        archiveYear: seedEx.archiveYear,
        archiveSession: seedEx.archiveSession,
        archivedAt,
        archivedById: admin.id,
        archiveReason: seedEx.archiveReason,
        questionCount: qSlice.length,
        totalAttempts: seedEx.totalAttempts,
        rankedAttempts: seedEx.rankedAttempts,
        avgScoreCenti: seedEx.avgScoreCenti,
        topScoreCenti: seedEx.topScoreCenti,
        bookmarkCount: seedEx.bookmarkCount,
        hasSolutions: true,
        startsAt,
        endsAt,
        createdById: admin.id,
      },
    })

    for (let i = 0; i < qSlice.length; i++) {
      const q = qSlice[i]!
      await prisma.examQuestion.upsert({
        where: { examId_questionId: { examId: examRow.id, questionId: q.id } },
        update: { order: i + 1 },
        create: { examId: examRow.id, questionId: q.id, order: i + 1 },
      })
    }

    const rev = await prisma.examRevision.upsert({
      where: { examId_version: { examId: examRow.id, version: 1 } },
      update: {},
      create: {
        examId: examRow.id,
        version: 1,
        title: examRow.title,
        durationMin: examRow.durationMin,
        marksPerCorrectCenti: examRow.marksPerCorrectCenti,
        negativeMarkCenti: examRow.negativeMarkCenti,
        shuffleQuestions: true,
        shuffleOptions: true,
        startsAt,
        endsAt,
      },
    })

    for (let i = 0; i < qSlice.length; i++) {
      const q = qSlice[i]!
      let qrId = q.revisions[0]?.id
      if (!qrId) {
        const createdQr = await prisma.questionRevision.upsert({
          where: { questionId_version: { questionId: q.id, version: 1 } },
          update: {},
          create: {
            questionId: q.id,
            version: 1,
            statement: q.statement,
            explanation: q.explanation,
            options: q.options as unknown as object,
            metadata: { difficulty: q.difficulty, topicId: q.topicId },
          },
        })
        qrId = createdQr.id
      }
      await prisma.examRevisionQuestion.upsert({
        where: {
          examRevisionId_questionRevisionId: {
            examRevisionId: rev.id,
            questionRevisionId: qrId,
          },
        },
        update: {},
        create: {
          examRevisionId: rev.id,
          questionRevisionId: qrId,
          position: i + 1,
        },
      })
    }

    const existingEvent = await prisma.examArchiveEvent.findFirst({
      where: { examId: examRow.id, action: "ARCHIVED" },
      select: { id: true },
    })
    if (!existingEvent) {
      await prisma.examArchiveEvent.create({
        data: {
          examId: examRow.id,
          action: "ARCHIVED",
          fromStatus: "PUBLISHED",
          toStatus: "ARCHIVED",
          reason: seedEx.archiveReason,
          actorId: admin.id,
          snapshotStats: {
            questionCount: qSlice.length,
            totalAttempts: seedEx.totalAttempts,
            rankedAttempts: seedEx.rankedAttempts,
            avgScoreCenti: seedEx.avgScoreCenti,
            topScoreCenti: seedEx.topScoreCenti,
            latestVersion: 1,
          },
          createdAt: archivedAt,
        },
      })
    }
  }

  // Seed 2 learner bookmarks on archived exams for demo student
  for (const bmExamId of ["exam_arch_46_bcs_mega", "exam_arch_mbbs_2024"]) {
    await prisma.examBookmark.upsert({
      where: {
        userId_examId: { userId: student.id, examId: bmExamId },
      },
      update: {},
      create: {
        userId: student.id,
        examId: bmExamId,
      },
    })
  }

  // Seed 1 concluded live model test ready for Admin "Auto-Archive Concluded" demonstration
  if (allSeededQuestions.length >= 6) {
    const concludedExam = await prisma.exam.upsert({
      where: { id: "exam_live_concluded_demo" },
      update: {},
      create: {
        id: "exam_live_concluded_demo",
        title: "৪৭তম বিসিএস সাপ্তাহিক লাইভ টেস্ট — ব্যাচ ০১ (সমাপ্ত)",
        slug: "47th-bcs-weekly-live-batch-01-concluded",
        type: "LIVE_MODEL_TEST",
        visibility: "PUBLIC",
        targetTrack: "BCS",
        categoryId: catIdByCode.get("BCS") ?? null,
        subjectId: firstSubjId,
        status: "PUBLISHED",
        latestVersion: 1,
        durationMin: 20,
        marksPerCorrectCenti: 100,
        negativeMarkCenti: 50,
        difficulty: 2,
        archiveYear: 2026,
        archiveSession: "47th BCS Weekly",
        questionCount: 6,
        startsAt: new Date(Date.now() - 3 * 86_400_000),
        endsAt: new Date(Date.now() - 86_400_000),
        createdById: admin.id,
      },
    })
    for (let i = 0; i < 6; i++) {
      const q = allSeededQuestions[i]!
      await prisma.examQuestion.upsert({
        where: {
          examId_questionId: { examId: concludedExam.id, questionId: q.id },
        },
        update: { order: i + 1 },
        create: { examId: concludedExam.id, questionId: q.id, order: i + 1 },
      })
    }





    const concludedRev = await prisma.examRevision.upsert({
      where: { examId_version: { examId: concludedExam.id, version: 1 } },
      update: {},
      create: {
        examId: concludedExam.id,
        version: 1,
        title: concludedExam.title,
        durationMin: concludedExam.durationMin,
        marksPerCorrectCenti: concludedExam.marksPerCorrectCenti,
        negativeMarkCenti: concludedExam.negativeMarkCenti,
        shuffleQuestions: true,
        shuffleOptions: true,
        startsAt: concludedExam.startsAt,
        endsAt: concludedExam.endsAt,
      },
    })
    for (let i = 0; i < 6; i++) {
      const q = allSeededQuestions[i]!
      let qrId = q.revisions[0]?.id
      if (!qrId) {
        const createdQr = await prisma.questionRevision.upsert({
          where: { questionId_version: { questionId: q.id, version: 1 } },
          update: {},
          create: {
            questionId: q.id,
            version: 1,
            statement: q.statement,
            explanation: q.explanation,
            options: q.options as unknown as object,
            metadata: { difficulty: q.difficulty, topicId: q.topicId },
          },
        })
        qrId = createdQr.id
      }
      await prisma.examRevisionQuestion.upsert({
        where: {
          examRevisionId_questionRevisionId: {
            examRevisionId: concludedRev.id,
            questionRevisionId: qrId,
          },
        },
        update: { position: i + 1 },
        create: {
          examRevisionId: concludedRev.id,
          questionRevisionId: qrId,
          position: i + 1,
        },
      })
    }
  }

  // Seed real engagement data: video watch progress, Anki decks, 30-day heatmap, FSRS review events, @Bhittimul reels/posts, billing orders & exam stat reconciliation
  const teacherRow = await prisma.user.findUnique({
    where: { email: "teacher@vittimul.com" },
    select: { id: true },
  })
  await seedEngagementData({
    studentId: student.id,
    adminId: admin.id,
    teacherId: teacherRow?.id ?? admin.id,
    peerIds: Array.from(peerUsers.values()),
    categoryIdByCode,
    proPlanId,
    ultimatePlanId,
  })

  // Seed starter Study Resources (PDFs, Syllabus, Printable OMR) and Knowledge Hub entries idempotently
  const starterStudyResources = [
    {
      id: "res_bcs_syllabus_2026",
      title: "৪৭তম বিসিএস প্রিলিমিনারি পূর্ণাঙ্গ সিলেবাস ও নম্বর বণ্টন",
      description:
        "২০০ নম্বরের বিষয়ভিত্তিক সিলেবাস, কাট-অফ টার্গেট এবং সাপ্তাহিক প্রস্তুতির রোডম্যাপ।",
      kind: "SYLLABUS" as const,
      pageCount: 12,
      isFree: true,
      categoryId: catIdByCode.get("BCS") ?? null,
      order: 1,
      contentMd:
        "### ৪৭তম বিসিএস প্রিলিমিনারি নম্বর বণ্টন (২০০ নম্বর)\n- বাংলা ভাষা ও সাহিত্য: ৩৫\n- ইংরেজি ভাষা ও সাহিত্য: ৩৫\n- বাংলাদেশ বিষয়াবলি: ৩০\n- আন্তর্জাতিক বিষয়াবলি: ২০\n- ভূগোল, পরিবেশ ও দুর্যোগ ব্যবস্থাপনা: ১০\n- সাধারণ বিজ্ঞান: ১৫\n- কম্পিউটার ও তথ্যপ্রযুক্তি: ১৫\n- গাণিতিক যুক্তি: ১৫\n- মানসিক দক্ষতা: ১৫\n- নৈতিকতা, মূল্যবোধ ও সুশাসন: ১০",
    },
    {
      id: "res_omr_200_sheet",
      title: "অফিসিয়াল ২০০ নম্বরের প্রিন্টেবল OMR উত্তরপত্র (A4)",
      description:
        "বাসায় প্রিন্ট করে বাস্তব বিসিএস ও ব্যাংক পরীক্ষার মতো বৃত্ত ভরাট অনুশীলন করুন।",
      kind: "OMR_SHEET" as const,
      pageCount: 1,
      isFree: true,
      categoryId: null,
      order: 2,
      contentMd:
        "প্রিন্ট করে OMR মোডে লাইভ বা আর্কাইভ পরীক্ষা দিন — ইন-অ্যাপে অতিরিক্ত ১৫ মিনিট সময় পাবেন।",
    },
    {
      id: "res_bangla_pdf_01",
      title: "বাংলা সাহিত্য: প্রাচীন ও মধ্যযুগ লেকচার শিট (হাই-ইল্ড PDF)",
      description:
        "চর্যাপদ, শ্রীকৃষ্ণকীর্তন, মঙ্গলকাব্য ও রোমান্টিক প্রণয়োপাখ্যানের বিগত ২০ বছরের প্রশ্ন বিশ্লেষণ।",
      kind: "PDF_LECTURE" as const,
      pageCount: 24,
      isFree: true,
      categoryId: catIdByCode.get("BCS") ?? null,
      order: 3,
      contentMd:
        "### চর্যাপদ দ্রুত রিভিশন\n- আবিষ্কার: ১৯০৭ সালে হরপ্রসাদ শাস্ত্রী নেপালের রাজদরবারের গ্রন্থাগার থেকে আবিষ্কার করেন।\n- প্রকাশ: ১৯১৬ সালে বঙ্গীয় সাহিত্য পরিষদ থেকে।\n- পদসংখ্যা: ৫০টি (পাওয়া গেছে ৪৬.৫টি; ২৩ নং খণ্ডিত, ২৪, ২৫, ৪৮ নং পাওয়া যায়নি)।",
    },
    {
      id: "res_bank_math_note",
      title: "সমন্বিত ব্যাংক ম্যাথ ও ইংলিশ কুইক ফর্মুলা শিট",
      description:
        "শতকরা, সুদকষা, সময়-কার্য এবং হাই-ফ্রিকোয়েন্সি Idioms & Phrases এক পৃষ্ঠায়।",
      kind: "STUDY_NOTE" as const,
      pageCount: 16,
      isFree: false,
      categoryId: catIdByCode.get("BANK") ?? null,
      order: 4,
      contentMd:
        "### ব্যাংক ম্যাথ শর্টকাট\n- চক্রবৃদ্ধি মুনাফা: A = P(1 + r)^n\n- দুইটি ধারাবাহিক বৃদ্ধি/হ্রাস: a + b + (ab)/100\n- আপেক্ষিক বেগ: বিপরীত দিকে যোগ, একই দিকে বিয়োগ।",
    },
    {
      id: "res_medical_bio_pdf",
      title: "মেডিকেল ও ডেন্টাল বায়োলজি — হাই-ইল্ড রিভিশন PDF",
      description:
        "মানব শারীরতত্ত্ব, কোষ বিভাজন, জিনতত্ত্ব ও উদ্ভিদবিজ্ঞানের সর্বাধিক পুনরাবৃত্ত তথ্য।",
      kind: "PDF_LECTURE" as const,
      pageCount: 18,
      isFree: true,
      categoryId: catIdByCode.get("MEDICAL") ?? null,
      order: 5,
      contentMd:
        "### মেডিকেল বায়োলজি মূল পয়েন্ট\n- মাইটোকন্ড্রিয়াকে কোষের পাওয়ার হাউজ বলা হয়।\n- RBC-এর গড় আয়ু ১২০ দিন এবং এতে নিউক্লিয়াস থাকে না।\n- ডারউইনের প্রাকৃতিক নির্বাচন তত্ত্ব ও মেন্ডেলের বংশগতি সূত্র ভালোভাবে রিভিশন করুন।",
    },
    {
      id: "res_english_grammar_note",
      title: "English Grammar & Preposition Master Sheet",
      description:
        "BCS, Bank, NTRCA ও বিশ্ববিদ্যালয় ভর্তি পরীক্ষায় বারবার আসা Appropriate Preposition ও Rules।",
      kind: "STUDY_NOTE" as const,
      pageCount: 14,
      isFree: true,
      categoryId: catIdByCode.get("BCS") ?? null,
      order: 6,
      contentMd:
        "### High-Frequency Prepositions\n- Abide by (মেনে চলা)\n- Abstain from (বিরত থাকা)\n- Accord with (সামঞ্জস্যপূর্ণ হওয়া)\n- Dispose of (নিষ্পত্তি করা)\n- Insist on (জোর দেওয়া)",
    },
  ]
  for (const res of starterStudyResources) {
    await prisma.studyResource.upsert({
      where: { id: res.id },
      update: {
        title: res.title,
        description: res.description,
        kind: res.kind,
        pageCount: res.pageCount,
        isFree: res.isFree,
        categoryId: res.categoryId,
        order: res.order,
        contentMd: res.contentMd,
      },
      create: res,
    })
  }

  const firstLinkedQuestionId = allSeededQuestions[0]?.id ?? null
  const firstLinkedExamId = "exam_arch_46_bcs_mega"
  const firstLinkedExamExists = await prisma.exam.findUnique({
    where: { id: firstLinkedExamId },
    select: { id: true },
  })

  const starterKnowledgeEntries = [
    {
      id: "kn_dyn_gdp_2026",
      kind: "DYNAMIC_INFO" as const,
      title: "বাংলাদেশ অর্থনৈতিক সমীক্ষা ও মাথাপিছু আয় আপডেট",
      summary: "বিসিএস ও ব্যাংক পরীক্ষার জন্য সর্বশেষ সামষ্টিক অর্থনৈতিক সূচক।",
      content:
        "মাথাপিছু আয়, জিডিপি প্রবৃদ্ধি, বৈদেশিক মুদ্রার রিজার্ভ ও রেমিট্যান্স প্রবাহের সর্বশেষ সরকারি পরিসংখ্যান পরীক্ষার আগে নিয়মিত যাচাই করে নিন।",
      categoryTag: "অর্থনীতি",
      isPinned: true,
      linkedQuestionId: null,
      linkedExamId: null,
    },
    {
      id: "kn_ca_monthly_2026",
      kind: "CURRENT_AFFAIRS" as const,
      title: "সাম্প্রতিক বিশ্ব ও বাংলাদেশ — মাসিক ক্যাপসুল",
      summary: "জাতীয় ও আন্তর্জাতিক গুরুত্বপূর্ণ সম্মেলন, পুরস্কার ও চুক্তির সারসংক্ষেপ।",
      content:
        "আন্তর্জাতিক সম্মেলন, নোবেল পুরস্কার, ক্রীড়া আসর এবং বাংলাদেশের মেগা প্রকল্পের সর্বশেষ অগ্রগতি এখানে সংক্ষিপ্ত আকারে সংরক্ষিত থাকে।",
      categoryTag: "কারেন্ট অ্যাফেয়ার্স",
      isPinned: true,
      linkedQuestionId: null,
      linkedExamId: null,
    },
    {
      id: "kn_enc_constitution",
      kind: "ENCYCLOPEDIA" as const,
      title: "বাংলাদেশের সংবিধান: গুরুত্বপূর্ণ অনুচ্ছেদ ও সংশোধনী",
      summary: "অনুচ্ছেদ ১–১৫৩ এর পরীক্ষায় সবচেয়ে বেশি আসা ধারাগুলো।",
      content:
        "অনুচ্ছেদ ৭ (সংবিধানের প্রাধান্য), ২৭ (আইনের দৃষ্টিতে সমতা), ২৮ (ধর্ম প্রভৃতি কারণে বৈষম্য নিষেধ), ৩৯ (চিন্তা ও বিবেকের স্বাধীনতা), ৭০ (দলত্যাগ), ১০২ (রিট এখতিয়ার) এবং ১১৮ (নির্বাচন কমিশন)।",
      categoryTag: "সংবিধান",
      isPinned: false,
      linkedQuestionId: null,
      linkedExamId: null,
    },
    {
      id: "kn_corr_sample_01",
      kind: "CORRECTION" as const,
      title: "সংশোধনী নোটিশ: ৪৬তম বিসিএস ও সংবিধান প্রশ্নোত্তর যাচাই",
      summary: "সর্বশেষ রেফারেন্স বই ও সরকারি গেজেট অনুযায়ী ব্যাখ্যা হালনাগাদ।",
      content:
        "যেসব প্রশ্নে একাধিক তথ্যসূত্রের মধ্যে পার্থক্য রয়েছে, সেগুলো আমাদের বিষয়ভিত্তিক মেন্টর প্যানেল যাচাই করে চূড়ান্ত ব্যাখ্যাসহ আপডেট করেছে। পরীক্ষার্থীরা এই সংশোধনীটি নোট করে নিন।",
      categoryTag: "সংশোধনী",
      isPinned: true,
      linkedQuestionId: firstLinkedQuestionId,
      linkedExamId: firstLinkedExamExists ? firstLinkedExamId : null,
    },
    {
      id: "kn_ca_tech_ai_2026",
      kind: "CURRENT_AFFAIRS" as const,
      title: "কম্পিউটার, সাইবার নিরাপত্তা ও AI — সাম্প্রতিক ট্রেন্ড",
      summary: "ব্যাংক ও বিসিএস আইসিটি অংশের জন্য দ্রুত রিভিশন নোট।",
      content:
        "জেনারেটিভ AI, কোয়ান্টাম কম্পিউটিং, টু-ফ্যাক্টর অথেনটিকেশন, ফিশিং প্রতিরোধ এবং IPv6 অ্যাড্রেসিং (১২৮-বিট) সম্পর্কিত প্রশ্ন সাম্প্রতিক পরীক্ষাগুলোতে নিয়মিত আসছে।",
      categoryTag: "তথ্যপ্রযুক্তি",
      isPinned: false,
      linkedQuestionId: null,
      linkedExamId: null,
    },
  ]
  for (const kn of starterKnowledgeEntries) {
    await prisma.knowledgeEntry.upsert({
      where: { id: kn.id },
      update: {
        kind: kn.kind,
        title: kn.title,
        summary: kn.summary,
        content: kn.content,
        categoryTag: kn.categoryTag,
        isPinned: kn.isPinned,
        linkedQuestionId: kn.linkedQuestionId,
        linkedExamId: kn.linkedExamId,
      },
      create: {
        ...kn,
        effectiveDate: new Date(),
        verifiedAt: new Date(),
      },
    })
  }

  // Enrich modern ecosystem columns idempotently across existing records
  // 1) Student codes & referral codes
  const allUsersForCodes = await prisma.user.findMany({
    orderBy: { createdAt: "asc" },
    select: { id: true, studentCode: true, referralCode: true },
  })
  for (let i = 0; i < allUsersForCodes.length; i++) {
    const u = allUsersForCodes[i]!
    const seq = 1001 + i
    const nextStudentCode = u.studentCode || `VMQ-${seq}`
    const nextReferralCode = u.referralCode || `VITT${seq}`
    if (!u.studentCode || !u.referralCode) {
      await prisma.user.update({
        where: { id: u.id },
        data: {
          studentCode: nextStudentCode,
          referralCode: nextReferralCode,
        },
      })
    }
  }

  // 2) Exam source authorities
  const allSources = await prisma.examSource.findMany({
    select: { id: true, name: true, authority: true },
  })
  for (const src of allSources) {
    if (src.authority) continue
    const lower = src.name.toLowerCase()
    const authority = lower.includes("bcs")
      ? "BPSC"
      : lower.includes("bank") || lower.includes("bb ")
        ? "Bangladesh Bank"
        : lower.includes("ntrca")
          ? "NTRCA"
          : lower.includes("primary")
            ? "DPE"
            : lower.includes("medical") || lower.includes("mbbs") || lower.includes("dental")
              ? "DGME"
              : lower.includes("du ") || lower.includes("dhaka")
                ? "Dhaka University"
                : lower.includes("buet")
                  ? "BUET"
                  : lower.includes("gst")
                    ? "GST Cluster"
                    : "Vittimul Editorial"
    await prisma.examSource.update({
      where: { id: src.id },
      data: { authority },
    })
  }

  // 3) Cutoff marks, syllabus summaries, and season tags on live/archived exams
  const examsNeedingMeta = await prisma.exam.findMany({
    where: {
      deletedAt: null,
      status: { in: ["PUBLISHED", "ARCHIVED", "LIVE"] },
    },
    select: {
      id: true,
      questionCount: true,
      marksPerCorrectCenti: true,
      cutoffMarkCenti: true,
      syllabusSummary: true,
      seasonTag: true,
      archiveSession: true,
      type: true,
    },
  })
  for (const ex of examsNeedingMeta) {
    const totalMarksCenti =
      Math.max(1, ex.questionCount) * Math.max(100, ex.marksPerCorrectCenti)
    const computedCutoff = Math.round(totalMarksCenti * 0.65)
    if (
      ex.cutoffMarkCenti === null ||
      !ex.syllabusSummary ||
      !ex.seasonTag
    ) {
      await prisma.exam.update({
        where: { id: ex.id },
        data: {
          ...(ex.cutoffMarkCenti === null
            ? { cutoffMarkCenti: computedCutoff }
            : {}),
          ...(!ex.syllabusSummary
            ? {
              syllabusSummary:
                ex.type === "LIVE_MODEL_TEST"
                  ? "সমন্বিত বিসিএস/ব্যাংক প্রিলিমিনারি সিলেবাস ও বিগত বছরের হাই-ইল্ড টপিকসমূহ।"
                  : "নির্বাচিত অধ্যায়ের গুরুত্বপূর্ণ MCQ এবং ব্যাখ্যাসহ মূল্যায়ন।",
            }
            : {}),
          ...(!ex.seasonTag
            ? { seasonTag: ex.archiveSession || "2026 Season" }
            : {}),
        },
      })
    }
  }

  // 4) Realistic crowd option distributions & skipped counts on question_stats
  const statsRows = await prisma.questionStats.findMany({
    select: {
      questionId: true,
      totalAttempts: true,
      totalCorrect: true,
      totalSkipped: true,
      optionCounts: true,
    },
  })
  const correctKeyByQuestion = new Map<string, "A" | "B" | "C" | "D">()
  for (const q of allSeededQuestions) {
    const correctOpt = q.options.find((o) => o.isCorrect)
    if (
      correctOpt &&
      (correctOpt.optionKey === "A" ||
        correctOpt.optionKey === "B" ||
        correctOpt.optionKey === "C" ||
        correctOpt.optionKey === "D")
    ) {
      correctKeyByQuestion.set(q.id, correctOpt.optionKey)
    }
  }
  for (const st of statsRows) {
    if (st.optionCounts !== null && st.totalSkipped > 0) continue
    const cKey = correctKeyByQuestion.get(st.questionId) ?? "A"
    const attempts = Math.max(0, st.totalAttempts)
    const correct = Math.min(attempts, Math.max(0, st.totalCorrect))
    const wrong = Math.max(0, attempts - correct)
    const wrongKeys = (["A", "B", "C", "D"] as const).filter((k) => k !== cKey)
    const counts: Record<"A" | "B" | "C" | "D", number> = {
      A: 0,
      B: 0,
      C: 0,
      D: 0,
    }
    counts[cKey] = correct
    const s1 = Math.round(wrong * 0.48)
    const s2 = Math.round(wrong * 0.31)
    const s3 = Math.max(0, wrong - s1 - s2)
    counts[wrongKeys[0]!] = s1
    counts[wrongKeys[1]!] = s2
    counts[wrongKeys[2]!] = s3
    const nextSkipped =
      st.totalSkipped > 0 ? st.totalSkipped : Math.max(3, Math.round(attempts * 0.08))
    await prisma.questionStats.update({
      where: { questionId: st.questionId },
      data: {
        optionCounts: counts,
        totalSkipped: nextSkipped,
      },
    })
  }

  // 5) Mark curated study decks as official
  const decks = await prisma.studyDeck.findMany({
    orderBy: { createdAt: "asc" },
    take: 2,
    select: { id: true, isOfficial: true },
  })
  for (const d of decks) {
    if (!d.isOfficial) {
      await prisma.studyDeck.update({
        where: { id: d.id },
        data: { isOfficial: true },
      })
    }
  }

  // 6) Seed realistic recent Quest runs for demo student
  if (firstSubjId) {
    const firstTopic = await prisma.topic.findFirst({
      where: { subjectId: firstSubjId },
      select: { id: true },
    })
    const todayKey = new Date().toISOString().slice(0, 10)
    const yesterdayKey = new Date(Date.now() - 86_400_000)
      .toISOString()
      .slice(0, 10)
    const questSeeds = [
      {
        id: "quest_seed_01",
        subjectId: firstSubjId,
        topicId: firstTopic?.id ?? null,
        mode: "SPRINT",
        dayKey: todayKey,
        xpAwarded: 45,
        accuracyPct: 80,
        completedAt: new Date(Date.now() - 2 * 3_600_000),
      },
      {
        id: "quest_seed_02",
        subjectId: secondSubjId ?? firstSubjId,
        topicId: null,
        mode: "BOSS_FIGHT",
        dayKey: yesterdayKey,
        xpAwarded: 70,
        accuracyPct: 75,
        completedAt: new Date(Date.now() - 26 * 3_600_000),
      },
      {
        id: "quest_seed_03",
        subjectId: thirdSubjId ?? firstSubjId,
        topicId: null,
        mode: "BLITZ",
        dayKey: yesterdayKey,
        xpAwarded: 35,
        accuracyPct: 90,
        completedAt: new Date(Date.now() - 30 * 3_600_000),
      },
    ]
    for (const qRun of questSeeds) {
      await prisma.questRun.upsert({
        where: { id: qRun.id },
        update: {
          xpAwarded: qRun.xpAwarded,
          accuracyPct: qRun.accuracyPct,
        },
        create: {
          id: qRun.id,
          userId: student.id,
          subjectId: qRun.subjectId,
          topicId: qRun.topicId,
          mode: qRun.mode,
          dayKey: qRun.dayKey,
          xpAwarded: qRun.xpAwarded,
          accuracyPct: qRun.accuracyPct,
          completedAt: qRun.completedAt,
        },
      })
    }
  }

  // 7) Seed paper read checkmarks for demo student
  const samplePapers = await prisma.questionBankPaper.findMany({
    where: { deletedAt: null },
    orderBy: { createdAt: "asc" },
    take: 3,
    select: { id: true },
  })
  for (const paper of samplePapers) {
    await prisma.userPaperReadState.upsert({
      where: {
        userId_entityType_entityId: {
          userId: student.id,
          entityType: "PAPER",
          entityId: paper.id,
        },
      },
      update: {},
      create: {
        userId: student.id,
        entityType: "PAPER",
        entityId: paper.id,
      },
    })
  }

  console.log(
    `Seeded complete Vittimul MCQ MySQL database (${REAL_VIDEO_LESSONS.length} verified YouTube videos incl. 8 @Bhittimul lectures, ${allQuestionsToSeed.length} unique real questions across 8 subjects & 16 chapters, ${extraExams.length} exams incl. video-gated tests + ${archivedExamSeeds.length} archived exams, Anki study decks, video progress, 30-day analytics, mobile demo user ${mobileDemoUser.phone}, 3 subscription plans, 3 promo coupons, RBAC staff accounts, ranked leaderboards, topic mastery, study chats, notifications, community, reels, AI tutor & audit logs).`
  )
}

main()
  .catch((error) => {
    console.error("Failed to seed database:", error)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
