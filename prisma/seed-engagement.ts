import { prisma } from "../lib/server/prisma"
import type { TargetTrack } from "../lib/generated/prisma/client"

export function classifyExamSource(name: string): {
  track: TargetTrack
  year: number | null
} {
  const lower = name.toLowerCase()
  let track: TargetTrack = "GENERAL"
  if (lower.includes("bcs") || name.includes("বিসিএস")) {
    track = "BCS"
  } else if (
    lower.includes("bank") ||
    name.includes("ব্যাংক") ||
    lower.includes("bb")
  ) {
    track = "BANK"
  } else if (lower.includes("ntrca") || name.includes("এনটিআরসিএ")) {
    track = "NTRCA"
  } else if (lower.includes("primary") || name.includes("প্রাথমিক")) {
    track = "PRIMARY"
  }

  let year: number | null = null
  const engYear = name.match(/20\d{2}/)
  if (engYear) {
    year = Number(engYear[0])
  } else {
    const bnMap: Record<string, string> = {
      "০": "0",
      "১": "1",
      "২": "2",
      "৩": "3",
      "৪": "4",
      "৫": "5",
      "৬": "6",
      "৭": "7",
      "৮": "8",
      "৯": "9",
    }
    const normalized = name.replace(/[০-৯]/g, (d) => bnMap[d] ?? d)
    const bnYear = normalized.match(/20\d{2}/)
    if (bnYear) year = Number(bnYear[0])
  }

  return { track, year }
}

/**
 * Deterministic hash-based stats generator so every question has realistic,
 * difficulty-correlated attempt/correct/time metrics instead of identical hardcoded values.
 */
export function computeRealisticQuestionStats(
  questionId: string,
  difficulty: number
): { totalAttempts: number; totalCorrect: number; avgTimeSec: number } {
  let h = 2166136261
  for (let i = 0; i < questionId.length; i++) {
    h ^= questionId.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  const rand = (mod: number, shift = 0) => Math.abs((h >>> shift) ^ (h * (shift + 1))) % mod

  const totalAttempts = 140 + rand(480, 1) // 140..619 real attempts
  const accuracyPct =
    difficulty <= 1
      ? 74 + rand(17, 2) // Easy: 74%..90%
      : difficulty === 2
        ? 56 + rand(19, 3) // Medium: 56%..74%
        : 39 + rand(19, 4) // Hard: 39%..57%
  const totalCorrect = Math.max(1, Math.round((totalAttempts * accuracyPct) / 100))
  const avgTimeSec =
    difficulty <= 1
      ? 16 + rand(14, 5)
      : difficulty === 2
        ? 25 + rand(18, 6)
        : 36 + rand(22, 7)

  return { totalAttempts, totalCorrect, avgTimeSec }
}

export async function seedEngagementData(ctx: {
  studentId: string
  adminId: string
  teacherId: string
  peerIds: string[]
  categoryIdByCode: Map<string, string>
  proPlanId?: string
  ultimatePlanId?: string
}) {
  const {
    studentId,
    adminId,
    teacherId,
    peerIds,
    categoryIdByCode,
    proPlanId,
    ultimatePlanId,
  } = ctx

  const now = Date.now()

  // 1. Realistic UserVideoProgress (shows completed + in-progress bars in Study Materials & Video Gate)
  const videoProgressSeeds = [
    { videoId: "vid_bhit_nikhoj", pct: 100, dur: 906, doneDaysAgo: 2 },
    { videoId: "vid_bio_cell", pct: 100, dur: 225, doneDaysAgo: 4 },
    { videoId: "vid_lib_sectors", pct: 100, dur: 670, doneDaysAgo: 6 },
    { videoId: "vid_bn_shondhi", pct: 68, dur: 512, doneDaysAgo: null },
    { videoId: "vid_bank", pct: 55, dur: 386, doneDaysAgo: null },
    { videoId: "vid_bhit_nabanna", pct: 35, dur: 1085, doneDaysAgo: null },
    { videoId: "vid_en_cond", pct: 90, dur: 296, doneDaysAgo: 1 },
  ]

  for (const vp of videoProgressSeeds) {
    const exists = await prisma.videoLesson.findUnique({
      where: { id: vp.videoId },
      select: { id: true },
    })
    if (!exists) continue
    const reached = Math.round((vp.dur * vp.pct) / 100)
    await prisma.userVideoProgress.upsert({
      where: {
        userId_videoLessonId: { userId: studentId, videoLessonId: vp.videoId },
      },
      update: {
        watchedSec: reached,
        durationSec: vp.dur,
        lastPositionSec: reached,
        maxReachedSec: reached,
        watchPercent: vp.pct,
        completedAt: vp.doneDaysAgo
          ? new Date(now - vp.doneDaysAgo * 86_400_000)
          : null,
      },
      create: {
        userId: studentId,
        videoLessonId: vp.videoId,
        watchedSec: reached,
        durationSec: vp.dur,
        lastPositionSec: reached,
        maxReachedSec: reached,
        watchPercent: vp.pct,
        completedAt: vp.doneDaysAgo
          ? new Date(now - vp.doneDaysAgo * 86_400_000)
          : null,
      },
    })
  }

  // Also seed partial watch progress for a couple of peer students (realistic platform telemetry)
  for (const peerId of peerIds.slice(0, 3)) {
    for (const vidId of ["vid_bhit_nabanna", "vid_const", "vid_bank"]) {
      const vid = await prisma.videoLesson.findUnique({
        where: { id: vidId },
        select: { id: true, durationSec: true },
      })
      if (!vid) continue
      const reached = Math.round(vid.durationSec * 0.86)
      await prisma.userVideoProgress.upsert({
        where: {
          userId_videoLessonId: { userId: peerId, videoLessonId: vid.id },
        },
        update: {},
        create: {
          userId: peerId,
          videoLessonId: vid.id,
          watchedSec: reached,
          durationSec: vid.durationSec,
          lastPositionSec: reached,
          maxReachedSec: reached,
          watchPercent: 86,
          completedAt: new Date(now - 3600_000 * 12),
        },
      })
    }
  }

  // 2. Anki-Style Study Decks & Mixed Cards (Linked MCQs + Custom Flashcards)
  const deckDefs = [
    {
      name: "সংবিধান ও মুক্তিযুদ্ধ মাস্টার ডেক",
      description: "অনুচ্ছেদ ৭/৭ক/৭খ, মৌলিক অধিকার, তফসিল ও সেক্টর কমান্ডারদের দ্রুত রিভিশন।",
      accentColor: "#0044e5",
      iconKey: "landmark",
      categoryCode: "BCS",
      questionIds: ["q_bn_real_01", "q_bn_real_02", "q_bd_extra_01", "q_bd_extra_02", "q_bn_real_03"],
      customCards: [
        {
          front: "সংবিধানের অনুচ্ছেদ ৩৭, ৩৮ ও ৩৯ — এক লাইনে শর্টকাট কী?",
          back: "৩৭ = সমাবেশের স্বাধীনতা, ৩৮ = সংগঠনের স্বাধীনতা, ৩৯ = চিন্তা, বিবেক, বাক ও সংবাদপত্রের স্বাধীনতা।",
          note: "পঞ্চদশ সংশোধনী ও মৌলিক অধিকার (৩য় ভাগ) থেকে প্রতি বিসিএস-এ প্রশ্ন আসে।",
        },
      ],
    },
    {
      name: "বাংলা নাটক ও ব্যাকরণ (ভিত্তিমূল)",
      description: "@Bhittimul ইউটিউব ক্লাসের নবান্ন, মরক্কোর জাদুকর, সেনাপতি ও সন্ধি-সমাস শর্টকাট।",
      accentColor: "#0284c7",
      iconKey: "book-open",
      categoryCode: "BCS",
      questionIds: ["q_bhit_01", "q_bhit_02", "q_bhit_03", "q_bhit_04", "q_bn_real_05", "q_bn_real_06"],
      customCards: [
        {
          front: "আলাউদ্দিন আল আজাদের ৪টি গুরুত্বপূর্ণ নাটক ও প্রকাশকাল?",
          back: "মায়াবী প্রহর (১৯৫৭), মরক্কোর জাদুকর (১৯৫৯), ইহুদীর মেয়ে (১৯৬২), নিখোঁজ সংবাদ (১৯৬৩)।",
          note: "ভিত্তিমূল নাটক সিরিজ থেকে সংগৃহীত।",
        },
      ],
    },
    {
      name: "ব্যাংক ম্যাথ, মুদ্রানীতি ও ICT",
      description: "Repo/CRR/SLR, কল মানি রেট, OSI লেয়ার ও ক্রমিক শতকরা শর্টকাট।",
      accentColor: "#047857",
      iconKey: "calculator",
      categoryCode: "BANK",
      questionIds: ["q_bn_real_18", "q_bn_ext_15", "q_econ_extra_01", "q_bn_real_19", "q_bn_real_15"],
      customCards: [
        {
          front: "ক্রমিক শতকরা পরিবর্তনের শর্টকাট সূত্র কী?",
          back: "নীট পরিবর্তন (%) = a + b + (ab / 100)। বৃদ্ধি হলে (+), হ্রাস হলে (−)।",
          note: "ব্যাংক প্রিলিতে ১০ সেকেন্ডে অংক মেলানোর সেরা সূত্র।",
        },
      ],
    },
    {
      name: "মেডিকেল ও বিজ্ঞান হাই-ইল্ড ফ্ল্যাশকার্ড",
      description: "কোষ অঙ্গাণু, pH শর্টকাট, সংকরায়ন ও নিউটনের গতিসূত্র।",
      accentColor: "#dc2626",
      iconKey: "stethoscope",
      categoryCode: "MEDICAL",
      questionIds: ["q_bn_real_27", "q_bn_real_28", "q_bio_extra_03", "q_bn_real_24", "q_bn_ext_21"],
      customCards: [
        {
          front: "DNA বনাম RNA ক্ষারকের মূল পার্থক্য কী?",
          back: "DNA-তে থাইমিন (T) থাকে; RNA-তে থাইমিনের পরিবর্তে ইউরাসিল (U) থাকে।",
          note: "মেডিকেল ভর্তির মোস্ট রিপিটেড টপিক।",
        },
      ],
    },
  ]

  for (const def of deckDefs) {
    const deck = await prisma.studyDeck.upsert({
      where: { userId_name: { userId: studentId, name: def.name } },
      update: {
        description: def.description,
        accentColor: def.accentColor,
        iconKey: def.iconKey,
        categoryId: categoryIdByCode.get(def.categoryCode) ?? null,
      },
      create: {
        userId: studentId,
        name: def.name,
        description: def.description,
        accentColor: def.accentColor,
        iconKey: def.iconKey,
        categoryId: categoryIdByCode.get(def.categoryCode) ?? null,
      },
    })

    for (let i = 0; i < def.questionIds.length; i++) {
      const qid = def.questionIds[i]!
      const qExists = await prisma.question.findUnique({
        where: { id: qid },
        select: { id: true },
      })
      if (!qExists) continue
      const isNew = i === def.questionIds.length - 1
      const isRelearn = i === 1
      const isDue = i === 2
      await prisma.studyDeckCard.upsert({
        where: { deckId_questionId: { deckId: deck.id, questionId: qid } },
        update: {},
        create: {
          deckId: deck.id,
          userId: studentId,
          questionId: qid,
          repetitions: isNew ? 0 : isRelearn ? 1 : 3,
          intervalDays: isNew ? 0 : isRelearn ? 1 : isDue ? 2 : 7,
          easeFactor: isRelearn ? 2.1 : 2.5,
          stability: isNew ? 0.4 : isRelearn ? 1.2 : 6.5,
          difficulty: isRelearn ? 6.8 : 4.5,
          mistakeCount: isRelearn ? 2 : 0,
          nextReviewAt: isNew
            ? new Date(now)
            : isRelearn || isDue
              ? new Date(now - 3600_000 * 6)
              : new Date(now + 86_400_000 * 5),
          lastReviewedAt: isNew ? null : new Date(now - 86_400_000 * 2),
        },
      })
    }

    const existingCustomCount = await prisma.studyDeckCard.count({
      where: { deckId: deck.id, questionId: null },
    })
    if (existingCustomCount === 0) {
      for (const cc of def.customCards) {
        await prisma.studyDeckCard.create({
          data: {
            deckId: deck.id,
            userId: studentId,
            front: cc.front,
            back: cc.back,
            note: cc.note,
            repetitions: 1,
            intervalDays: 3,
            nextReviewAt: new Date(now - 3600_000 * 4),
            lastReviewedAt: new Date(now - 86_400_000 * 3),
          },
        })
      }
    }
  }

  // 3. Extend DailyLearningActivity to full 30 days for rich analytics heatmaps & charts
  const thirtyDayPattern = [
    6, 10, 0, 14, 18, 9, 12, 16, 8, 15,
    20, 11, 7, 14, 19, 10, 13, 22, 9, 16,
    12, 18, 15, 8, 14, 21, 17, 12, 19, 15,
  ]
  for (let offset = 29; offset >= 0; offset--) {
    const day = new Date()
    day.setUTCHours(0, 0, 0, 0)
    day.setUTCDate(day.getUTCDate() - offset)
    const count = thirtyDayPattern[29 - offset] ?? 10
    if (count === 0) continue
    await prisma.dailyLearningActivity.upsert({
      where: { userId_day: { userId: studentId, day } },
      update: {},
      create: {
        userId: studentId,
        day,
        studySec: count * 52,
        questionsAnswered: count,
        reviewsCompleted: Math.floor(count * 0.6),
      },
    })
  }

  // 4. Realistic FSRS ReviewEvent History
  const reviewEventSeeds = [
    { key: "seed_rev_01", qId: "q_bn_real_01", rating: 4, daysAgo: 6 },
    { key: "seed_rev_02", qId: "q_bn_real_05", rating: 2, daysAgo: 5 },
    { key: "seed_rev_03", qId: "q_bn_real_10", rating: 1, daysAgo: 4 },
    { key: "seed_rev_04", qId: "q_bn_real_14", rating: 3, daysAgo: 3 },
    { key: "seed_rev_05", qId: "q_bhit_01", rating: 4, daysAgo: 2 },
    { key: "seed_rev_06", qId: "q_bn_real_27", rating: 4, daysAgo: 1 },
  ]
  for (const ev of reviewEventSeeds) {
    const qExists = await prisma.question.findUnique({
      where: { id: ev.qId },
      select: { id: true },
    })
    if (!qExists) continue
    await prisma.reviewEvent.upsert({
      where: { eventKey: ev.key },
      update: {},
      create: {
        userId: studentId,
        questionId: ev.qId,
        eventKey: ev.key,
        rating: ev.rating,
        schedulerVersion: "fsrs-v1",
        beforeState: { stability: 1.0, difficulty: 5.5, intervalDays: 1 },
        afterState: {
          stability: ev.rating >= 3 ? 4.2 : 1.1,
          difficulty: ev.rating >= 3 ? 4.8 : 6.5,
          intervalDays: ev.rating >= 3 ? 4 : 1,
        },
        reviewedAt: new Date(now - ev.daysAgo * 86_400_000),
      },
    })
  }

  // 5. Extra Realistic Community Post & Study Reels showcasing @Bhittimul Drama Lessons
  const bhittimulPost = await prisma.communityPost.findFirst({
    where: { content: { contains: "নবান্ন নাটক" } },
    select: { id: true },
  })
  if (!bhittimulPost) {
    const post = await prisma.communityPost.create({
      data: {
        authorId: teacherId,
        authorBadge: "Vittimul Mentor",
        content:
          "বাংলা সাহিত্য থেকে বিসিএস ও ঢাবি 'খ' ইউনিটে নিশ্চিত নম্বর পেতে আমাদের নতুন @Bhittimul নাট্য বিশ্লেষণ সিরিজটি দেখুন:\n• নবান্ন (১৯৪৪) — বিজন ভট্টাচার্য, প্রধান চরিত্র: প্রধান সমাদ্দার\n• মরক্কোর জাদুকর (১৯৫৯) ও মায়াবী প্রহর (১৯৫৭) — আলাউদ্দিন আল আজাদ\n• মেরাজ ফকিরের মা ও সেনাপতি — আব্দুল্লাহ আল মামুন\n\nভিডিও দেখেই নিচে সংযুক্ত 'বাংলা নাটক স্পেশাল' টেস্টটি দিয়ে ফেলুন!",
        tags: ["bangla", "literature", "vittimul"],
      },
    })
    if (peerIds[0]) {
      await prisma.communityComment.create({
        data: {
          postId: post.id,
          authorId: peerIds[0],
          content: "নবান্ন ও সেনাপতি ভিডিও দুটি দেখে সব প্রশ্ন এক চান্সে সঠিক হয়েছে! দারুণ উদ্যোগ।",
        },
      })
      await prisma.communityPostLike.createMany({
        data: [
          { postId: post.id, userId: studentId },
          ...peerIds.slice(0, 4).map((pid) => ({ postId: post.id, userId: pid })),
        ],
        skipDuplicates: true,
      })
    }
  }

  const existingBhitReel = await prisma.studyReel.findFirst({
    where: { title: { contains: "নবান্ন নাটক" } },
    select: { id: true },
  })
  if (!existingBhitReel) {
    await prisma.studyReel.createMany({
      data: [
        {
          authorId: teacherId,
          subject: "বাংলা সাহিত্য",
          title: "নবান্ন নাটক — ২০ সেকেন্ডে মূল তথ্য",
          tip: "রচয়িতা: বিজন ভট্টাচার্য (১৯৪৪), পটভূমি: পঞ্চাশের মন্বন্তর (১৯৪৩), মঞ্চায়ন: গণনাট্য সংঘ (IPTA), প্রধান চরিত্র: প্রধান সমাদ্দার।",
          durationLabel: "20s read",
          views: 2140,
        },
        {
          authorId: teacherId,
          subject: "বাংলা সাহিত্য",
          title: "আলাউদ্দিন আল আজাদের ৪টি নাটক",
          tip: "মায়াবী প্রহর (১৯৫৭) → মরক্কোর জাদুকর (১৯৫৯) → ইহুদীর মেয়ে (১৯৬২) → নিখোঁজ সংবাদ (১৯৬৩)।",
          durationLabel: "20s read",
          views: 1730,
        },
        {
          authorId: peerIds[0] ?? adminId,
          subject: "রসায়ন শর্টকাট",
          title: "তীব্র এসিড ও ক্ষারের pH সূত্র",
          tip: "0.001 M HCl ⇒ pH = 3। কিন্তু 0.01 M NaOH ⇒ pOH = 2 ⇒ pH = 14 − 2 = 12! ভুল করবেন না।",
          durationLabel: "15s read",
          views: 1685,
        },
        {
          authorId: peerIds[1] ?? adminId,
          subject: "জীববিজ্ঞান",
          title: "কার্ডিয়াক চক্রের ০.৮ সেকেন্ড হিসাব",
          tip: "মিনিটে ৭৫ বিট ⇒ 60 ÷ 75 = 0.8s। অলিন্দ (0.1+0.7), নিলয় (0.3+0.5)।",
          durationLabel: "20s read",
          views: 1490,
        },
      ],
    })
  }

  // 6. Extra Realistic Billing Orders (so Admin Billing Revenue & Review Queue feel truly alive)
  if (proPlanId && peerIds[2]) {
    await prisma.paymentOrder.upsert({
      where: { invoiceNumber: "VTM-202612-SEEDPRO2" },
      update: {},
      create: {
        invoiceNumber: "VTM-202612-SEEDPRO2",
        userId: peerIds[2],
        planId: proPlanId,
        billingCycle: "QUARTERLY",
        paymentMethod: "NAGAD",
        status: "PAID",
        subtotalPaisa: 79900,
        discountPaisa: 10000,
        finalAmountPaisa: 69900,
        currency: "BDT",
        senderNumber: "01700000103",
        transactionId: "NGD9SEEDPRO02",
        paymentNote: "Applied BCS2026 coupon — quarterly Pro",
        reviewedById: adminId,
        reviewedAt: new Date(now - 2 * 86_400_000),
        paidAt: new Date(now - 2 * 86_400_000),
      },
    })
  }
  if (ultimatePlanId && peerIds[3]) {
    await prisma.paymentOrder.upsert({
      where: { invoiceNumber: "VTM-202612-SEEDREJ1" },
      update: {},
      create: {
        invoiceNumber: "VTM-202612-SEEDREJ1",
        userId: peerIds[3],
        planId: ultimatePlanId,
        billingCycle: "MONTHLY",
        paymentMethod: "ROCKET",
        status: "REJECTED",
        subtotalPaisa: 59900,
        discountPaisa: 0,
        finalAmountPaisa: 59900,
        currency: "BDT",
        senderNumber: "01700000104",
        transactionId: "RKT9SEEDREJ01",
        paymentNote: "Mismatched sender TrxID",
        reviewedById: adminId,
        reviewedAt: new Date(now - 3 * 86_400_000),
        rejectionReason: "ট্রানজেকশন আইডি স্টেটমেন্টের সাথে মেলেনি। সঠিক TrxID দিয়ে আবার সাবমিট করুন।",
      },
    })
  }

  // 7. Reconcile Exact Precomputed Counters on ALL Non-Archived Exams
  const nonArchivedExams = await prisma.exam.findMany({
    where: { status: { not: "ARCHIVED" }, deletedAt: null },
    select: { id: true },
  })
  for (const ex of nonArchivedExams) {
    const [qCount, attempts, bmCount] = await Promise.all([
      prisma.examQuestion.count({ where: { examId: ex.id } }),
      prisma.examAttempt.findMany({
        where: { examId: ex.id, status: { in: ["SUBMITTED", "AUTO_SUBMITTED"] } },
        select: { isRanked: true, finalScoreCenti: true },
      }),
      prisma.examBookmark.count({ where: { examId: ex.id } }),
    ])
    const totalAttempts = attempts.length
    const rankedAttempts = attempts.filter((a) => a.isRanked).length
    const avgScoreCenti =
      totalAttempts > 0
        ? Math.round(
            attempts.reduce((sum, a) => sum + a.finalScoreCenti, 0) / totalAttempts
          )
        : 0
    const topScoreCenti =
      totalAttempts > 0
        ? Math.max(...attempts.map((a) => a.finalScoreCenti))
        : 0

    await prisma.exam.update({
      where: { id: ex.id },
      data: {
        questionCount: qCount,
        totalAttempts,
        rankedAttempts,
        avgScoreCenti,
        topScoreCenti,
        bookmarkCount: bmCount,
      },
    })
  }
}
