import "dotenv/config"
import { prisma } from "../lib/server/prisma"
import { hashPassword } from "../lib/server/crypto"
import { getPlatformState } from "../lib/server/platform-store"
import { getHubState } from "../lib/server/hub-store"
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
  console.log("Seeding Vittimul MCQ MySQL database via Prisma...")

  const [studentHash, adminHash, peerHash] = await Promise.all([
    hashPassword("Student123!"),
    hashPassword("Admin123!"),
    hashPassword("PeerPass123!"),
  ])

  // 1. Core + Peer Users
  const student = await prisma.user.upsert({
    where: { email: "student@vittimul.com" },
    update: { phone: "+8801700000001", isActive: true, emailVerified: true },
    create: {
      email: "student@vittimul.com",
      phone: "+8801700000001",
      name: "Demo Aspirant",
      passwordHash: studentHash,
      role: "STUDENT",
      targetTrack: "BCS",
      contributorPoints: 65,
      streakDays: 4,
      isActive: true,
      emailVerified: true,
    },
  })

  const admin = await prisma.user.upsert({
    where: { email: "admin@vittimul.com" },
    update: { phone: "+8801700000002", isActive: true, emailVerified: true },
    create: {
      email: "admin@vittimul.com",
      phone: "+8801700000002",
      name: "System Administrator",
      passwordHash: adminHash,
      role: "ADMIN",
      targetTrack: "BCS",
      contributorPoints: 250,
      streakDays: 10,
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

  // 2. Subjects
  for (const sub of platform.subjects) {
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

  // 3. Topics
  for (const top of platform.topics) {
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
  for (const pre of platform.prerequisites) {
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

  // 5. Video Lessons
  for (const vid of platform.videos) {
    await prisma.videoLesson.upsert({
      where: { id: vid.id },
      update: {
        title: vid.title,
        durationSec: vid.durationSec,
        topicId: vid.topicId,
      },
      create: {
        id: vid.id,
        youtubeVideoId: vid.youtubeVideoId,
        title: vid.title,
        durationSec: vid.durationSec,
        topicId: vid.topicId,
      },
    })
  }

  // 6. Confusion Groups
  for (const cg of platform.confusionGroups) {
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

  // 7. Questions, Options, Revisions, Exam Sources & Stats
  const questionRevisionIds = new Map<string, string>()

  for (const q of platform.questions) {
    await prisma.question.upsert({
      where: { id: q.id },
      update: {
        topicId: q.topicId,
        videoId: q.videoId ?? null,
        videoStartSec: q.videoStartSec ?? null,
        videoEndSec: q.videoEndSec ?? null,
        isVideoCheckpoint: q.isVideoCheckpoint,
        confusionGroupId: q.confusionGroupId ?? null,
        statement: q.statement,
        explanation: q.explanation,
        difficulty: q.difficulty,
        status: q.status,
        latestVersion: q.latestVersion,
      },
      create: {
        id: q.id,
        topicId: q.topicId,
        videoId: q.videoId ?? null,
        videoStartSec: q.videoStartSec ?? null,
        videoEndSec: q.videoEndSec ?? null,
        isVideoCheckpoint: q.isVideoCheckpoint,
        confusionGroupId: q.confusionGroupId ?? null,
        statement: q.statement,
        explanation: q.explanation,
        difficulty: q.difficulty,
        contentHash: q.contentHash,
        status: q.status,
        latestVersion: q.latestVersion,
        createdById: admin.id,
        reviewedById: q.status === "PUBLISHED" ? admin.id : null,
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
          explanation: opt.explanation ?? null,
          isCorrect: opt.isCorrect,
          order: opt.order,
        },
        create: {
          questionId: q.id,
          optionKey: opt.optionKey,
          label: opt.label,
          explanation: opt.explanation ?? null,
          isCorrect: opt.isCorrect,
          order: opt.order,
        },
      })
    }

    await prisma.questionStats.upsert({
      where: { questionId: q.id },
      update: {
        totalAttempts: q.stats.totalAttempts,
        totalCorrect: q.stats.totalCorrect,
      },
      create: {
        questionId: q.id,
        totalAttempts: q.stats.totalAttempts,
        totalCorrect: q.stats.totalCorrect,
        totalTimeSec: BigInt(q.stats.totalAttempts * q.stats.avgTimeSec),
      },
    })

    for (const sourceName of q.examSourceNames) {
      const src = await prisma.examSource.upsert({
        where: { name: sourceName },
        update: {},
        create: { name: sourceName, track: "BCS" },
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

  // 8. Exams + ExamQuestions + ExamRevisions
  const examRevisionIds = new Map<string, string>()
  for (const ex of platform.exams) {
    const slug = ex.slug || ex.id
    await prisma.exam.upsert({
      where: { id: ex.id },
      update: {
        title: ex.title,
        type: ex.type,
        visibility: ex.visibility,
        targetTrack: ex.targetTrack,
        status: ex.status,
        durationMin: ex.durationMin,
        marksPerCorrectCenti: ex.marksPerCorrectCenti,
        negativeMarkCenti: ex.negativeMarkCenti,
      },
      create: {
        id: ex.id,
        title: ex.title,
        slug,
        type: ex.type,
        visibility: ex.visibility,
        targetTrack: ex.targetTrack,
        status: ex.status,
        latestVersion: Math.max(1, ex.latestVersion),
        durationMin: ex.durationMin,
        marksPerCorrectCenti: ex.marksPerCorrectCenti,
        negativeMarkCenti: ex.negativeMarkCenti,
        shuffleQuestions: ex.shuffleQuestions,
        shuffleOptions: ex.shuffleOptions,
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

  // 9. Friend Challenges & Mnemonics
  const bcsExam = platform.exams[0]
  if (bcsExam && examRevisionIds.get(bcsExam.id)) {
    const chl = await prisma.friendChallenge.upsert({
      where: { inviteCode: "BCS47LIVE" },
      update: {
        status: "OPEN",
        expiresAt: new Date(Date.now() + 7 * 24 * 3600_000),
      },
      create: {
        hostId: student.id,
        examId: bcsExam.id,
        examRevisionId: examRevisionIds.get(bcsExam.id)!,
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

  for (const mn of platform.mnemonics) {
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

  // 10. Question Bank Folders & Past Papers
  for (let i = 0; i < hub.questionBankFolders.length; i++) {
    const folder = hub.questionBankFolders[i]!
    await prisma.questionBankFolder.upsert({
      where: { shortCode: folder.shortCode },
      update: {
        name: folder.name,
        category: folder.category,
        subtitle: folder.subtitle,
        totalQuestions: folder.totalQuestions,
        order: i + 1,
      },
      create: {
        id: folder.id,
        name: folder.name,
        shortCode: folder.shortCode,
        category: folder.category,
        subtitle: folder.subtitle,
        totalQuestions: folder.totalQuestions,
        order: i + 1,
      },
    })

    for (let j = 0; j < folder.papers.length; j++) {
      const p = folder.papers[j]!
      await prisma.questionBankPaper.upsert({
        where: { id: p.id },
        update: {
          title: p.title,
          subtitle: p.subtitle,
          unitCode: p.unitCode,
          year: p.year,
          questionCount: p.questionCount,
          durationMin: p.durationMin,
          sourceTag: p.sourceTag,
          subjectIds: p.subjectIds,
          order: j + 1,
        },
        create: {
          id: p.id,
          folderId: folder.id,
          title: p.title,
          subtitle: p.subtitle,
          unitCode: p.unitCode,
          year: p.year,
          questionCount: p.questionCount,
          durationMin: p.durationMin,
          sourceTag: p.sourceTag,
          subjectIds: p.subjectIds,
          order: j + 1,
        },
      })
    }
  }

  // 11. Community Posts, Comments, Study Reels & Follows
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
          "Quick Bank AD tip: When Repo Rate increases, commercial bank borrowing becomes costlier -> money supply tightens -> inflation slows down. Always pair Repo Rate with CRR/SLR during revision!",
        tags: ["bank", "economy", "vittimul"],
      },
    })

    await prisma.communityPost.create({
      data: {
        authorId: habibaId,
        authorBadge: "Explorer",
        content:
          "Just finished a 15-question Fix-It Drill on English Conditionals & Prepositions and pushed my topic mastery from 62% to 88%. Never skip the What-If No-Guess score analysis!",
        tags: ["english", "study-tips", "notes"],
      },
    })
  }

  const existingReels = await prisma.studyReel.count()
  if (existingReels === 0) {
    await prisma.studyReel.createMany({
      data: [
        {
          authorId: baizidId,
          subject: "Constitution",
          title: "Articles 7, 7A, 7B in 30s",
          tip: "৭ = প্রাধান্য, ৭ক = ক্যান্সেল অপরাধ, ৭খ = খতম করা যাবে না।",
          durationLabel: "30s read",
          views: 1420,
        },
        {
          authorId: safiId,
          subject: "English",
          title: "No sooner had... than",
          tip: "Always pair 'No sooner had' with 'than', and 'Hardly/Scarcely had' with 'when'.",
          durationLabel: "25s read",
          views: 980,
        },
        {
          authorId: souravId,
          subject: "Math Shortcut",
          title: "Successive % Change",
          tip: "Net change = a + b + (ab / 100). For +20% then -20%, net change = -4%.",
          durationLabel: "20s read",
          views: 1185,
        },
        {
          authorId: habibaId,
          subject: "ICT & DB",
          title: "ACID Properties Trick",
          tip: "A-Atomicity, C-Consistency, I-Isolation, D-Durability (crash-safe storage).",
          durationLabel: "35s read",
          views: 760,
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

  // 12. Seed Battle Matches & Daily Learning Activity for Demo Student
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
          subjectName: "Bangladesh Affairs",
          topicName: "Constitution of Bangladesh",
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
          subjectName: "English Grammar & Usage",
          topicName: "Clauses, Conditionals & Prepositions",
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

  const dailyBaseline = [6, 10, 4, 14, 8, 12, 10]
  for (let offset = 6; offset >= 0; offset--) {
    const day = new Date()
    day.setUTCHours(0, 0, 0, 0)
    day.setUTCDate(day.getUTCDate() - offset)
    const count = dailyBaseline[6 - offset] ?? 5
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

  console.log(
    "Seeded full Vittimul MCQ MySQL database (users, curriculum, questions, exams, question bank vault, battles, community, reels & daily activity)."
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
