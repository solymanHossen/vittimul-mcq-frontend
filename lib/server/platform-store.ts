import "server-only"
import { randomUUID } from "node:crypto"
import type {
  ConfusionGroup,
  Exam,
  ExamAttempt,
  FriendChallenge,
  Question,
  QuestionMnemonic,
  QuestionOption,
  QuestionReport,
  ReviewEvent,
  Subject,
  Topic,
  TopicPrerequisite,
  UserQuestionProgress,
  UserVideoProgressSummary,
  VideoLesson,
} from "@/types/domain"
import { computeContentHash } from "@/lib/engine/curriculum"
import { createInitialProgress } from "@/lib/engine/fsrs"

export interface PlatformState {
  subjects: Subject[]
  topics: Topic[]
  prerequisites: TopicPrerequisite[]
  videos: VideoLesson[]
  confusionGroups: ConfusionGroup[]
  questions: Question[]
  exams: Exam[]
  attempts: ExamAttempt[]
  /** Keyed by userId -> questionId -> progress */
  progressByUser: Record<string, Record<string, UserQuestionProgress>>
  /** Keyed by userId -> videoLessonId -> watch progress */
  videoProgressByUser: Record<string, Record<string, UserVideoProgressSummary>>
  reviewEvents: ReviewEvent[]
  challenges: FriendChallenge[]
  mnemonics: QuestionMnemonic[]
  reports: QuestionReport[]
}

function makeSeedQuestion(input: {
  id: string
  topicId: string
  statement: string
  explanation: string
  difficulty: number
  status?: Question["status"]
  createdById?: string
  reviewedById?: string | null
  confusionGroupId?: string | null
  videoId?: string | null
  videoStartSec?: number | null
  videoEndSec?: number | null
  examSourceNames: string[]
  options: QuestionOption[]
}): Question {
  const status = input.status ?? "PUBLISHED"
  const latestVersion = status === "PUBLISHED" ? 1 : 0
  const contentHash = computeContentHash(
    input.statement,
    input.options.map((o) => o.label)
  )
  return {
    id: input.id,
    topicId: input.topicId,
    videoId: input.videoId ?? null,
    videoStartSec: input.videoStartSec ?? null,
    videoEndSec: input.videoEndSec ?? null,
    isVideoCheckpoint: Boolean(input.videoId),
    confusionGroupId: input.confusionGroupId ?? null,
    statement: input.statement,
    explanation: input.explanation,
    difficulty: input.difficulty,
    contentHash,
    status,
    latestVersion,
    createdById: input.createdById ?? "usr_author_teacher",
    reviewedById:
      status === "PUBLISHED" ? (input.reviewedById ?? "usr_demo_admin") : null,
    examSourceNames: input.examSourceNames,
    options: input.options,
    revisions:
      status === "PUBLISHED"
        ? [
            {
              id: `${input.id}_v1`,
              questionId: input.id,
              version: 1,
              statement: input.statement,
              explanation: input.explanation,
              options: input.options.map((o) => ({ ...o })),
              createdAt: "2026-01-15T00:00:00.000Z",
            },
          ]
        : [],
    stats: {
      totalAttempts: 120,
      totalCorrect: 84,
      avgTimeSec: 34,
    },
  }
}

function createSeedState(): PlatformState {
  const now = Date.now()
  const subjects: Subject[] = [
    { id: "sub_bd", name: "Bangladesh Affairs", slug: "bangladesh-affairs", order: 1 },
    { id: "sub_bn", name: "Bangla Language & Literature", slug: "bangla-literature", order: 2 },
    { id: "sub_en", name: "English Grammar & Usage", slug: "english-grammar", order: 3 },
    { id: "sub_math", name: "Mathematics & Analytical", slug: "mathematics", order: 4 },
    { id: "sub_econ", name: "Banking, Economy & ICT", slug: "banking-economy-ict", order: 5 },
  ]

  const topics: Topic[] = [
    {
      id: "top_const",
      subjectId: "sub_bd",
      name: "Constitution of Bangladesh",
      slug: "constitution-of-bangladesh",
      description: "Fundamental Rights, Articles 7/7A/7B, Amendments, and Parliamentary structure.",
      order: 1,
    },
    {
      id: "top_lib",
      subjectId: "sub_bd",
      name: "Liberation War & Language Movement",
      slug: "liberation-war-1971",
      description: "1952 Language Movement, 1966 Six-Point Demand, Mujibnagar Government, and Sectors.",
      order: 2,
    },
    {
      id: "top_bn_gram",
      subjectId: "sub_bn",
      name: "Shondhi, Shomash & Karok",
      slug: "bangla-grammar-core",
      description: "Core Bangla grammatical transformations heavily tested in BCS & NTRCA.",
      order: 3,
    },
    {
      id: "top_en_gram",
      subjectId: "sub_en",
      name: "Clauses, Conditionals & Prepositions",
      slug: "english-clauses-conditionals",
      description: "High-frequency BCS & Bank AD sentence correction and appropriate prepositions.",
      order: 4,
    },
    {
      id: "top_math_pct",
      subjectId: "sub_math",
      name: "Percentage, Profit-Loss & Ratio",
      slug: "percentage-profit-loss",
      description: "Rapid mental math shortcuts for Bank & BCS quantitative reasoning.",
      order: 5,
    },
    {
      id: "top_bank_mon",
      subjectId: "sub_econ",
      name: "Monetary Policy & Central Banking",
      slug: "monetary-policy-bb",
      description: "Repo Rate, Reverse Repo, CRR, SLR, and Bangladesh Bank instruments.",
      order: 6,
    },
    {
      id: "top_ict_net",
      subjectId: "sub_econ",
      name: "Networking, Database & Security",
      slug: "ict-networking-db",
      description: "OSI model, SQL ACID properties, HTTP status codes, and symmetric vs asymmetric crypto.",
      order: 7,
    },
  ]

  const prerequisites: TopicPrerequisite[] = [
    { topicId: "top_const", prerequisiteId: "top_lib" },
    { topicId: "top_bank_mon", prerequisiteId: "top_math_pct" },
  ]

  const videos: VideoLesson[] = [
    {
      id: "vid_const",
      youtubeVideoId: "M7lc1UVf-VE",
      title: "সংবিধানের অনুচ্ছেদ ১–৪৭ মাস্টারক্লাস (BCS Special)",
      durationSec: 1840,
      topicId: "top_const",
    },
    {
      id: "vid_bank",
      youtubeVideoId: "M7lc1UVf-VE",
      title: "Bangladesh Bank Monetary Policy: Repo, CRR & SLR Explained",
      durationSec: 1320,
      topicId: "top_bank_mon",
    },
  ]

  const confusionGroups: ConfusionGroup[] = [
    {
      id: "cg_articles",
      title: "সংবিধানের অনুচ্ছেদ ৭ বনাম ৭ক বনাম ৭খ",
      comparisonNote:
        "অনুচ্ছেদ ৭ = সংবিধানের প্রাধান্য; অনুচ্ছেদ ৭ক = সংবিধান বাতিল বা স্থগিতকরণের অপরাধ (১৫তম সংশোধনী); অনুচ্ছেদ ৭খ = মৌলিক বিধানাবলি সংশোধন অযোগ্যতা।",
      questionIds: ["q_bd_1", "q_bd_2"],
    },
    {
      id: "cg_rates",
      title: "Repo Rate vs Reverse Repo vs CRR",
      comparisonNote:
        "Repo Rate = commercial banks borrow from Bangladesh Bank. Reverse Repo = Bangladesh Bank absorbs liquidity. CRR = cash fraction kept with BB without interest.",
      questionIds: ["q_ec_1"],
    },
  ]

  const questions: Question[] = [
    makeSeedQuestion({
      id: "q_bd_1",
      topicId: "top_const",
      confusionGroupId: "cg_articles",
      videoId: "vid_const",
      videoStartSec: 120,
      videoEndSec: 260,
      statement:
        "বাংলাদেশের সংবিধানের কোন অনুচ্ছেদে সংবিধান বাতিল, স্থগিতকরণ ইত্যাদিকে অপরাধ হিসেবে গণ্য করা হয়েছে?",
      explanation:
        "১৫তম সংশোধনীর মাধ্যমে যুক্ত অনুচ্ছেদ ৭ক অনুযায়ী অসাংবিধানিক পন্থায় সংবিধান বাতিল বা স্থগিতকরণ রাষ্ট্রদ্রোহিতা হিসেবে গণ্য হবে।",
      difficulty: 3,
      examSourceNames: ["44th BCS Preliminary", "41st BCS"],
      options: [
        { optionKey: "A", label: "অনুচ্ছেদ ৭", isCorrect: false, order: 1 },
        { optionKey: "B", label: "অনুচ্ছেদ ৭ক", isCorrect: true, order: 2 },
        { optionKey: "C", label: "অনুচ্ছেদ ৭খ", isCorrect: false, order: 3 },
        { optionKey: "D", label: "অনুচ্ছেদ ১১", isCorrect: false, order: 4 },
      ],
    }),
    makeSeedQuestion({
      id: "q_bd_2",
      topicId: "top_const",
      confusionGroupId: "cg_articles",
      statement:
        "বাংলাদেশের সংবিধানের কোন অনুচ্ছেদে সংবিধানের মৌলিক বিধানাবলি সংশোধন অযোগ্য বলা হয়েছে?",
      explanation:
        "অনুচ্ছেদ ৭খ অনুযায়ী প্রস্তাবনা, ১ম ভাগ, ২য় ভাগ এবং ৩য় ভাগের মৌলিক বিধানাবলি সংশোধনযোগ্য নয়।",
      difficulty: 3,
      examSourceNames: ["45th BCS Preliminary"],
      options: [
        { optionKey: "A", label: "অনুচ্ছেদ ৭", isCorrect: false, order: 1 },
        { optionKey: "B", label: "অনুচ্ছেদ ৭ক", isCorrect: false, order: 2 },
        { optionKey: "C", label: "অনুচ্ছেদ ৭খ", isCorrect: true, order: 3 },
        { optionKey: "D", label: "অনুচ্ছেদ ১৪২", isCorrect: false, order: 4 },
      ],
    }),
    makeSeedQuestion({
      id: "q_lib_1",
      topicId: "top_lib",
      statement: "মুজিবনগর সরকার কত তারিখে শপথ গ্রহণ করে?",
      explanation:
        "১০ এপ্রিল ১৯৭১ মুজিবনগর সরকার গঠিত হয় এবং ১৭ এপ্রিল ১৯৭১ মেহেরপুরের বৈদ্যনাথতলায় শপথ গ্রহণ করে।",
      difficulty: 2,
      examSourceNames: ["43rd BCS Preliminary", "Primary Assistant Teacher"],
      options: [
        { optionKey: "A", label: "১০ এপ্রিল ১৯৭১", isCorrect: false, order: 1 },
        { optionKey: "B", label: "১৭ এপ্রিল ১৯৭১", isCorrect: true, order: 2 },
        { optionKey: "C", label: "২৬ মার্চ ১৯৭১", isCorrect: false, order: 3 },
        { optionKey: "D", label: "৭ মার্চ ১৯৭১", isCorrect: false, order: 4 },
      ],
    }),
    makeSeedQuestion({
      id: "q_bn_1",
      topicId: "top_bn_gram",
      statement: "'দশানন' শব্দটি কোন সমাসের উদাহরণ?",
      explanation:
        "'দশ আনন যার' = দশানন (রাবণ)। সংখ্যাবাচক পূর্বপদ হয়েও তৃতীয় অর্থ (রাবণ) বোঝানোয় এটি সংখ্যাবাচক বহুব্রীহি সমাস।",
      difficulty: 3,
      examSourceNames: ["46th BCS Preliminary", "17th NTRCA"],
      options: [
        { optionKey: "A", label: "দ্বিগু সমাস", isCorrect: false, order: 1 },
        { optionKey: "B", label: "সংখ্যাবাচক বহুব্রীহি", isCorrect: true, order: 2 },
        { optionKey: "C", label: "কর্মধারয় সমাস", isCorrect: false, order: 3 },
        { optionKey: "D", label: "তৎপুরুষ সমাস", isCorrect: false, order: 4 },
      ],
    }),
    makeSeedQuestion({
      id: "q_en_1",
      topicId: "top_en_gram",
      statement: "Choose the correct sentence using the third conditional:",
      explanation:
        "Third conditional structure: Had + Subject + V3, Subject + would have + V3.",
      difficulty: 2,
      examSourceNames: ["Bangladesh Bank AD 2023", "45th BCS"],
      options: [
        { optionKey: "A", label: "Had I known earlier, I would help you.", isCorrect: false, order: 1 },
        { optionKey: "B", label: "Had I known earlier, I would have helped you.", isCorrect: true, order: 2 },
        { optionKey: "C", label: "If I knew earlier, I would have helped you.", isCorrect: false, order: 3 },
        { optionKey: "D", label: "If I would know earlier, I had helped you.", isCorrect: false, order: 4 },
      ],
    }),
    makeSeedQuestion({
      id: "q_math_1",
      topicId: "top_math_pct",
      statement:
        "If the price of rice increases by 25%, by what percent must a family reduce consumption to keep expenditure unchanged?",
      explanation:
        "Required reduction = [R / (100 + R)] × 100 = (25 / 125) × 100 = 20%.",
      difficulty: 2,
      examSourceNames: ["Combined 8 Banks Senior Officer", "44th BCS"],
      options: [
        { optionKey: "A", label: "15%", isCorrect: false, order: 1 },
        { optionKey: "B", label: "20%", isCorrect: true, order: 2 },
        { optionKey: "C", label: "25%", isCorrect: false, order: 3 },
        { optionKey: "D", label: "30%", isCorrect: false, order: 4 },
      ],
    }),
    makeSeedQuestion({
      id: "q_ec_1",
      topicId: "top_bank_mon",
      confusionGroupId: "cg_rates",
      videoId: "vid_bank",
      videoStartSec: 45,
      videoEndSec: 180,
      statement:
        "Which monetary policy rate does Bangladesh Bank raise to directly increase commercial banks' short-term borrowing cost and curb inflation?",
      explanation:
        "Raising the Repo Rate (policy rate) makes borrowing from the central bank costlier, tightening money supply.",
      difficulty: 3,
      examSourceNames: ["Bangladesh Bank AD 2024"],
      options: [
        { optionKey: "A", label: "Reverse Repo Rate", isCorrect: false, order: 1 },
        { optionKey: "B", label: "Repo Rate", isCorrect: true, order: 2 },
        { optionKey: "C", label: "Call Money Floor", isCorrect: false, order: 3 },
        { optionKey: "D", label: "Savings Deposit Rate", isCorrect: false, order: 4 },
      ],
    }),
    makeSeedQuestion({
      id: "q_ec_2",
      topicId: "top_ict_net",
      statement:
        "In relational databases (MySQL InnoDB), which ACID property guarantees that a committed transaction persists even after a power failure?",
      explanation:
        "Durability ensures committed data is written to non-volatile storage (redo logs) and survives crashes.",
      difficulty: 2,
      examSourceNames: ["46th BCS ICT", "Assistant Programmer"],
      options: [
        { optionKey: "A", label: "Atomicity", isCorrect: false, order: 1 },
        { optionKey: "B", label: "Consistency", isCorrect: false, order: 2 },
        { optionKey: "C", label: "Isolation", isCorrect: false, order: 3 },
        { optionKey: "D", label: "Durability", isCorrect: true, order: 4 },
      ],
    }),
    makeSeedQuestion({
      id: "q_draft_1",
      topicId: "top_ict_net",
      status: "IN_REVIEW",
      createdById: "usr_author_teacher",
      reviewedById: null,
      statement:
        "Which HTTP status code indicates that an account is temporarily locked due to brute-force attempts?",
      explanation: "HTTP 423 Locked indicates the target resource is locked.",
      difficulty: 2,
      examSourceNames: ["ICT Model Bank"],
      options: [
        { optionKey: "A", label: "401 Unauthorized", isCorrect: false, order: 1 },
        { optionKey: "B", label: "403 Forbidden", isCorrect: false, order: 2 },
        { optionKey: "C", label: "423 Locked", isCorrect: true, order: 3 },
        { optionKey: "D", label: "409 Conflict", isCorrect: false, order: 4 },
      ],
    }),
  ]

  const exams: Exam[] = [
    {
      id: "exam_bcs_47_live",
      title: "47th BCS Preliminary — Central Live Model Test #01",
      slug: "47th-bcs-central-live-01",
      type: "LIVE_MODEL_TEST",
      targetTrack: "BCS",
      visibility: "PUBLIC",
      status: "PUBLISHED",
      latestVersion: 1,
      durationMin: 15,
      marksPerCorrectCenti: 100,
      negativeMarkCenti: 50,
      shuffleQuestions: true,
      shuffleOptions: true,
      questionIds: [
        "q_bd_1",
        "q_bd_2",
        "q_lib_1",
        "q_bn_1",
        "q_en_1",
        "q_math_1",
      ],
    },
    {
      id: "exam_bank_ad_01",
      title: "Bangladesh Bank AD — Quantitative, Economy & ICT Sprint",
      slug: "bb-ad-quant-econ-ict-01",
      type: "PRACTICE",
      targetTrack: "BANK",
      visibility: "PUBLIC",
      status: "PUBLISHED",
      latestVersion: 1,
      durationMin: 10,
      marksPerCorrectCenti: 100,
      negativeMarkCenti: 25,
      shuffleQuestions: true,
      shuffleOptions: true,
      questionIds: ["q_en_1", "q_math_1", "q_ec_1", "q_ec_2"],
    },
  ]

  const studentProgress: Record<string, UserQuestionProgress> = {
    q_bd_1: {
      ...createInitialProgress("q_bd_1", now - 3600_000),
      mistakeCount: 2,
      repetitions: 1,
      difficulty: 6.7,
    },
    q_ec_1: {
      ...createInitialProgress("q_ec_1", now - 7200_000),
      mistakeCount: 1,
      repetitions: 2,
      difficulty: 5.5,
    },
  }

  const challenges: FriendChallenge[] = [
    {
      id: "chl_demo_open",
      hostId: "usr_demo_student",
      hostName: "Demo Aspirant",
      examId: "exam_bcs_47_live",
      examTitle: "47th BCS Preliminary — Central Live Model Test #01",
      examRevisionVersion: 1,
      inviteCode: "BCS47LIVE",
      status: "OPEN",
      expiresAtMs: now + 72 * 3600_000,
      createdAtMs: now - 3600_000,
      participantIds: ["usr_demo_student"],
      entries: [
        {
          userId: "usr_demo_student",
          displayName: "Demo Aspirant",
          finalScoreCenti: 450,
          durationSec: 210,
          submittedAtMs: now - 1800_000,
        },
      ],
    },
    {
      id: "chl_demo_closed",
      hostId: "usr_demo_admin",
      hostName: "System Administrator",
      examId: "exam_bank_ad_01",
      examTitle: "Bangladesh Bank AD — Quantitative, Economy & ICT Sprint",
      examRevisionVersion: 1,
      inviteCode: "CLOSED99",
      status: "CLOSED",
      expiresAtMs: now - 3600_000,
      createdAtMs: now - 48 * 3600_000,
      participantIds: ["usr_demo_admin"],
      entries: [],
    },
  ]

  const mnemonics: QuestionMnemonic[] = [
    {
      id: "mne_1",
      questionId: "q_bd_1",
      authorId: "usr_demo_student",
      authorName: "Demo Aspirant",
      content:
        "৭ = প্রাধান্য, ৭ক = ক্যান্সেল (বাতিল/স্থগিত অপরাধ), ৭খ = খতম করা যাবে না (মৌলিক বিধান সংশোধন অযোগ্য)।",
      upvotesCount: 24,
      voterIds: [],
      status: "PUBLISHED",
      createdAtMs: now - 86_400_000,
    },
  ]

  const reports: QuestionReport[] = [
    {
      id: "rep_1",
      questionId: "q_bd_1",
      reportedById: "usr_demo_student",
      reportedByName: "Demo Aspirant",
      reason: "UNCLEAR_EXPLANATION",
      details: "Please also mention the 15th Amendment year (2011) in the explanation.",
      status: "PENDING",
      resolutionNote: "",
      createdAtMs: now - 14_400_000,
    },
  ]

  return {
    subjects,
    topics,
    prerequisites,
    videos,
    confusionGroups,
    questions,
    exams,
    attempts: [],
    progressByUser: {
      usr_demo_student: studentProgress,
    },
    videoProgressByUser: {},
    reviewEvents: [],
    challenges,
    mnemonics,
    reports,
  }
}

const globalForPlatform = globalThis as unknown as {
  __vittimulPlatformState?: PlatformState
}

export function getPlatformState(): PlatformState {
  if (!globalForPlatform.__vittimulPlatformState) {
    globalForPlatform.__vittimulPlatformState = createSeedState()
  }
  return globalForPlatform.__vittimulPlatformState
}

export function resetPlatformState(): void {
  globalForPlatform.__vittimulPlatformState = createSeedState()
}

export function getUserProgressMap(
  userId: string
): Record<string, UserQuestionProgress> {
  const state = getPlatformState()
  if (!state.progressByUser[userId]) {
    state.progressByUser[userId] = {}
  }
  return state.progressByUser[userId]
}

export function getUserVideoProgressMap(
  userId: string
): Record<string, UserVideoProgressSummary> {
  const state = getPlatformState()
  if (!state.videoProgressByUser[userId]) {
    state.videoProgressByUser[userId] = {}
  }
  return state.videoProgressByUser[userId]
}

export function generateInviteCode(): string {
  return randomUUID().replace(/-/g, "").slice(0, 8).toUpperCase()
}
