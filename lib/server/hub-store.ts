import "server-only"
import { randomUUID } from "node:crypto"
import {
  getNotificationCategory,
  sanitizeNotificationHref,
} from "@/lib/notifications"
import { getPlatformState } from "@/lib/server/platform-store"
import type {
  AiTutorSession,
  BattleMatch,
  ChatThread,
  CommunityPost,
  DailyOutputPoint,
  ExamCategory,
  LeaderboardEntry,
  QuestionBankFolder,
  RisingStar,
  StudyReel,
  WorkspaceNotification,
} from "@/types/domain"

export interface HubState {
  categories: ExamCategory[]
  questionBankFolders: QuestionBankFolder[]
  battleMatches: BattleMatch[]
  aiSessions: AiTutorSession[]
  communityPosts: CommunityPost[]
  studyReels: StudyReel[]
  risingStars: RisingStar[]
  followsByUser: Record<string, string[]>
  chatThreadsByUser: Record<string, ChatThread[]>
  leaderboardBase: LeaderboardEntry[]
  notificationsByUser: Record<string, WorkspaceNotification[]>
  xpBonusByUser: Record<string, number>
}

function createInitialCategories(): ExamCategory[] {
  return [
    {
      id: "cat_bcs",
      name: "BCS",
      slug: "bcs",
      code: "BCS",
      brandColor: "#0d6e5b",
      brandIcon: "landmark",
      description: "বাংলাদেশ সিভিল সার্ভিস প্রিলিমিনারি ও বিষয়ভিত্তিক প্রস্তুতি",
      order: 1,
      isActive: true,
    },
    {
      id: "cat_medical",
      name: "Medical & Dental",
      slug: "medical-dental",
      code: "MEDICAL",
      brandColor: "#dc2626",
      brandIcon: "stethoscope",
      description: "MBBS ও BDS ডেন্টাল ভর্তি প্রস্তুতি ও প্রশ্নব্যাংক",
      order: 2,
      isActive: true,
    },
    {
      id: "cat_admission",
      name: "University Admission",
      slug: "university-admission",
      code: "ADMISSION",
      brandColor: "#4736e6",
      brandIcon: "graduation-cap",
      description: "ঢাবি, জাবি, রাবি, চবি, খুবি, গুচ্ছ ও বিইউপি ভর্তি প্রস্তুতি",
      order: 3,
      isActive: true,
    },
    {
      id: "cat_engineering",
      name: "Engineering",
      slug: "engineering",
      code: "ENGINEERING",
      brandColor: "#0284c7",
      brandIcon: "cpu",
      description: "BUET, CKRUET ও প্রকৌশল বিশ্ববিদ্যালয় ভর্তি প্রস্তুতি",
      order: 4,
      isActive: true,
    },
    {
      id: "cat_bank",
      name: "Bank & Financial",
      slug: "bank-financial",
      code: "BANK",
      brandColor: "#1d4ed8",
      brandIcon: "building-2",
      description: "বাংলাদেশ ব্যাংক AD ও সমন্বিত ব্যাংক নিয়োগ প্রস্তুতি",
      order: 5,
      isActive: true,
    },
    {
      id: "cat_ntrca",
      name: "NTRCA",
      slug: "ntrca",
      code: "NTRCA",
      brandColor: "#7c3aed",
      brandIcon: "award",
      description: "বেসরকারি শিক্ষক নিবন্ধন (স্কুল ও কলেজ পর্যায়)",
      order: 6,
      isActive: true,
    },
    {
      id: "cat_primary",
      name: "Primary & Govt Job",
      slug: "primary-govt",
      code: "PRIMARY",
      brandColor: "#ea580c",
      brandIcon: "school",
      description: "প্রাথমিক সহকারী শিক্ষক ও সরকারি চাকরি প্রস্তুতি",
      order: 7,
      isActive: true,
    },
    {
      id: "cat_general",
      name: "General & Foundation",
      slug: "general-foundation",
      code: "GENERAL",
      brandColor: "#0f766e",
      brandIcon: "compass",
      description: "সমন্বিত প্রতিযোগিতামূলক ফাউন্ডেশন প্রস্তুতি",
      order: 8,
      isActive: true,
    },
  ]
}

function createInitialQuestionBankFolders(): QuestionBankFolder[] {
  return [
    {
      id: "qb_bcs",
      parentId: null,
      slug: "bcs-question-bank",
      name: "BCS Question Bank",
      shortCode: "BCS",
      category: "BCS",
      subtitle: "10th to 46th BCS Preliminary Archive",
      path: "/qb_bcs/",
      depth: 0,
      childFolderCount: 1,
      paperCount: 4,
      totalQuestions: 800,
      papers: [
        {
          id: "paper_bcs_46",
          folderId: "qb_bcs",
          examId: "exam_bcs_47_live",
          title: "46th BCS Preliminary",
          subtitle: "Full 200-mark official syllabus breakdown",
          unitCode: "46th",
          year: "2024",
          questionCount: 200,
          durationMin: 120,
          sourceTag: "46th BCS",
          subjectIds: ["sub_bd", "sub_bn", "sub_en", "sub_math", "sub_econ"],
          isPracticeExam: true,
        },
        {
          id: "paper_bcs_45",
          folderId: "qb_bcs",
          examId: "exam_bcs_47_live",
          title: "45th BCS Preliminary",
          subtitle: "Verified answer key & explanations",
          unitCode: "45th",
          year: "2023",
          questionCount: 200,
          durationMin: 120,
          sourceTag: "45th BCS",
          subjectIds: ["sub_bd", "sub_bn", "sub_en", "sub_math"],
          isPracticeExam: true,
        },
        {
          id: "paper_bcs_44",
          folderId: "qb_bcs",
          examId: "exam_bcs_47_live",
          title: "44th BCS Preliminary",
          subtitle: "Topic-tagged high-frequency archive",
          unitCode: "44th",
          year: "2022",
          questionCount: 200,
          durationMin: 120,
          sourceTag: "44th BCS",
          subjectIds: ["sub_bd", "sub_en", "sub_econ"],
          isPracticeExam: true,
        },
        {
          id: "paper_bcs_43",
          folderId: "qb_bcs",
          examId: "exam_bcs_47_live",
          title: "43rd BCS Preliminary",
          subtitle: "Complete solution & confusion notes",
          unitCode: "43rd",
          year: "2021",
          questionCount: 200,
          durationMin: 120,
          sourceTag: "43rd BCS",
          subjectIds: ["sub_bd", "sub_bn", "sub_math"],
          isPracticeExam: true,
        },
      ],
    },
    {
      id: "qb_bcs_prelim",
      parentId: "qb_bcs",
      slug: "bcs-preliminary-archive",
      name: "BCS Preliminary Archive",
      shortCode: "BCS-P",
      category: "BCS",
      subtitle: "Recent BCS Preliminary Sets with Verified Explanations",
      path: "/qb_bcs/qb_bcs_prelim/",
      depth: 1,
      childFolderCount: 0,
      paperCount: 2,
      totalQuestions: 400,
      papers: [
        {
          id: "paper_bcs_46_set",
          folderId: "qb_bcs_prelim",
          examId: "exam_bcs_47_live",
          title: "BCS Preliminary 46th",
          subtitle: "Full syllabus timed mock set",
          unitCode: "46th",
          year: "2024",
          questionCount: 200,
          durationMin: 120,
          sourceTag: "46th BCS",
          subjectIds: ["sub_bd", "sub_bn", "sub_en", "sub_math", "sub_econ"],
          isPracticeExam: true,
        },
        {
          id: "paper_bcs_45_set",
          folderId: "qb_bcs_prelim",
          examId: "exam_bcs_47_live",
          title: "BCS Preliminary 45th",
          subtitle: "High-frequency verified past set",
          unitCode: "45th",
          year: "2023",
          questionCount: 200,
          durationMin: 120,
          sourceTag: "45th BCS",
          subjectIds: ["sub_bd", "sub_bn", "sub_en", "sub_math"],
          isPracticeExam: true,
        },
      ],
    },
    {
      id: "qb_medical",
      parentId: null,
      slug: "medical-question-bank",
      name: "Medical Question Bank",
      shortCode: "MED",
      category: "MEDICAL",
      subtitle: "MBBS & Dental Admission Past Papers",
      path: "/qb_medical/",
      depth: 0,
      childFolderCount: 2,
      paperCount: 2,
      totalQuestions: 900,
      papers: [
        {
          id: "paper_med_24",
          folderId: "qb_medical",
          examId: "exam_bcs_47_live",
          title: "MBBS Admission 2024-25",
          subtitle: "Biology, Chemistry, Physics, English & GK",
          unitCode: "MBBS",
          year: "2024-25",
          questionCount: 100,
          durationMin: 60,
          sourceTag: "Medical",
          subjectIds: ["sub_en", "sub_bd"],
          isPracticeExam: true,
        },
        {
          id: "paper_med_23",
          folderId: "qb_medical",
          examId: "exam_bcs_47_live",
          title: "MBBS Admission 2023-24",
          subtitle: "High-yield textbook line references",
          unitCode: "MBBS",
          year: "2023-24",
          questionCount: 100,
          durationMin: 60,
          sourceTag: "Medical",
          subjectIds: ["sub_en", "sub_bd"],
          isPracticeExam: true,
        },
      ],
    },
    {
      id: "qb_mbbs",
      parentId: "qb_medical",
      slug: "mbbs-question-bank",
      name: "MBBS Question Bank",
      shortCode: "MBBS",
      category: "MEDICAL",
      subtitle: "MBBS Admission 2016-17 to 2024-25 Official Archive",
      path: "/qb_medical/qb_mbbs/",
      depth: 1,
      childFolderCount: 0,
      paperCount: 3,
      totalQuestions: 300,
      papers: [
        {
          id: "paper_mbbs_24_25",
          folderId: "qb_mbbs",
          examId: "exam_bcs_47_live",
          title: "MBBS 2024-25",
          subtitle: "Biology, Chemistry, Physics, English & GK",
          unitCode: "MBBS",
          year: "2024-25",
          questionCount: 100,
          durationMin: 60,
          sourceTag: "Medical",
          subjectIds: ["sub_en", "sub_bd"],
          isPracticeExam: true,
        },
        {
          id: "paper_mbbs_23_24",
          folderId: "qb_mbbs",
          examId: "exam_bcs_47_live",
          title: "MBBS 2023-24",
          subtitle: "Textbook reference solved paper",
          unitCode: "MBBS",
          year: "2023-24",
          questionCount: 100,
          durationMin: 60,
          sourceTag: "Medical",
          subjectIds: ["sub_en", "sub_bd"],
          isPracticeExam: true,
        },
        {
          id: "paper_mbbs_22_23",
          folderId: "qb_mbbs",
          examId: "exam_bcs_47_live",
          title: "MBBS 2022-23",
          subtitle: "Official DGHS medical set",
          unitCode: "MBBS",
          year: "2022-23",
          questionCount: 100,
          durationMin: 60,
          sourceTag: "Medical",
          subjectIds: ["sub_en", "sub_bd"],
          isPracticeExam: true,
        },
      ],
    },
    {
      id: "qb_dental",
      parentId: "qb_medical",
      slug: "dental-question-bank",
      name: "Dental Question Bank",
      shortCode: "BDS",
      category: "MEDICAL",
      subtitle: "BDS Dental Admission Past Papers (2016-17 to 2024-25)",
      path: "/qb_medical/qb_dental/",
      depth: 1,
      childFolderCount: 0,
      paperCount: 4,
      totalQuestions: 400,
      papers: [
        {
          id: "paper_dental_24_25",
          folderId: "qb_dental",
          examId: "exam_bcs_47_live",
          title: "Dental 2024-25",
          subtitle: "BDS Admission Official Set",
          unitCode: "BDS",
          year: "2024-25",
          questionCount: 100,
          durationMin: 60,
          sourceTag: "Dental",
          subjectIds: ["sub_en", "sub_bd"],
          isPracticeExam: true,
        },
        {
          id: "paper_dental_23_24",
          folderId: "qb_dental",
          examId: "exam_bcs_47_live",
          title: "Dental 2023-24",
          subtitle: "BDS Admission Official Set",
          unitCode: "BDS",
          year: "2023-24",
          questionCount: 100,
          durationMin: 60,
          sourceTag: "Dental",
          subjectIds: ["sub_en", "sub_bd"],
          isPracticeExam: true,
        },
        {
          id: "paper_dental_22_23",
          folderId: "qb_dental",
          examId: "exam_bcs_47_live",
          title: "Dental 2022-23",
          subtitle: "BDS Admission Official Set",
          unitCode: "BDS",
          year: "2022-23",
          questionCount: 100,
          durationMin: 60,
          sourceTag: "Dental",
          subjectIds: ["sub_en", "sub_bd"],
          isPracticeExam: true,
        },
        {
          id: "paper_dental_21_22",
          folderId: "qb_dental",
          examId: "exam_bcs_47_live",
          title: "Dental 2021-22",
          subtitle: "BDS Admission Official Set",
          unitCode: "BDS",
          year: "2021-22",
          questionCount: 100,
          durationMin: 60,
          sourceTag: "Dental",
          subjectIds: ["sub_en", "sub_bd"],
          isPracticeExam: true,
        },
      ],
    },
    {
      id: "qb_du",
      name: "DU Question Bank",
      shortCode: "DU",
      category: "ADMISSION",
      subtitle: "Dhaka University Unit A, B & C",
      paperCount: 3,
      totalQuestions: 240,
      papers: [
        {
          id: "paper_du_a",
          folderId: "qb_du",
          title: "DU Unit A (Science)",
          subtitle: "Physics, Chemistry, Math & Biology",
          unitCode: "Unit A",
          year: "2024",
          questionCount: 60,
          durationMin: 45,
          sourceTag: "DU Unit A",
          subjectIds: ["sub_math", "sub_en"],
        },
        {
          id: "paper_du_b",
          folderId: "qb_du",
          title: "DU Unit B (Arts & Law)",
          subtitle: "Bangla, English & General Knowledge",
          unitCode: "Unit B",
          year: "2024",
          questionCount: 60,
          durationMin: 45,
          sourceTag: "DU Unit B",
          subjectIds: ["sub_bn", "sub_en", "sub_bd"],
        },
        {
          id: "paper_du_c",
          folderId: "qb_du",
          title: "DU Unit C (Business)",
          subtitle: "Accounting, Management, English & Bangla",
          unitCode: "Unit C",
          year: "2024",
          questionCount: 60,
          durationMin: 45,
          sourceTag: "DU Unit C",
          subjectIds: ["sub_econ", "sub_en", "sub_bn"],
        },
      ],
    },
    {
      id: "qb_gst",
      name: "GST Question Bank",
      shortCode: "GST",
      category: "ADMISSION",
      subtitle: "Cluster University Admission Archive",
      paperCount: 3,
      totalQuestions: 300,
      papers: [
        {
          id: "paper_gst_a",
          folderId: "qb_gst",
          title: "GST Unit A (Science)",
          subtitle: "100 MCQ cluster standard test",
          unitCode: "Unit A",
          year: "2024",
          questionCount: 100,
          durationMin: 60,
          sourceTag: "GST",
          subjectIds: ["sub_math", "sub_en"],
        },
        {
          id: "paper_gst_b",
          folderId: "qb_gst",
          title: "GST Unit B (Humanities)",
          subtitle: "Bangla, English & ICT",
          unitCode: "Unit B",
          year: "2024",
          questionCount: 100,
          durationMin: 60,
          sourceTag: "GST",
          subjectIds: ["sub_bn", "sub_en", "sub_econ"],
        },
        {
          id: "paper_gst_c",
          folderId: "qb_gst",
          title: "GST Unit C (Commerce)",
          subtitle: "Business & Analytical MCQ set",
          unitCode: "Unit C",
          year: "2024",
          questionCount: 100,
          durationMin: 60,
          sourceTag: "GST",
          subjectIds: ["sub_econ", "sub_math"],
        },
      ],
    },
    {
      id: "qb_bup",
      name: "BUP Question Bank",
      shortCode: "BUP",
      category: "ADMISSION",
      subtitle: "Bangladesh University of Professionals",
      paperCount: 3,
      totalQuestions: 240,
      papers: [
        {
          id: "paper_bup_fst",
          folderId: "qb_bup",
          title: "BUP FST (Science & Tech)",
          subtitle: "Math, ICT & English speed drills",
          unitCode: "FST",
          year: "2024",
          questionCount: 80,
          durationMin: 60,
          sourceTag: "BUP",
          subjectIds: ["sub_math", "sub_econ", "sub_en"],
        },
        {
          id: "paper_bup_fbs",
          folderId: "qb_bup",
          title: "BUP FBS (Business Studies)",
          subtitle: "Analytical, Math & English",
          unitCode: "FBS",
          year: "2024",
          questionCount: 80,
          durationMin: 60,
          sourceTag: "BUP",
          subjectIds: ["sub_math", "sub_en", "sub_econ"],
        },
        {
          id: "paper_bup_fass",
          folderId: "qb_bup",
          title: "BUP FASS (Arts & Social)",
          subtitle: "English, GK & Current Affairs",
          unitCode: "FASS",
          year: "2024",
          questionCount: 80,
          durationMin: 60,
          sourceTag: "BUP",
          subjectIds: ["sub_bd", "sub_en"],
        },
      ],
    },
    {
      id: "qb_ku",
      name: "KU Question Bank",
      shortCode: "KU",
      category: "ADMISSION",
      subtitle: "Khulna University Units A, B, C & D",
      paperCount: 4,
      totalQuestions: 240,
      papers: [
        {
          id: "paper_ku_a",
          folderId: "qb_ku",
          title: "KU Unit A",
          subtitle: "Science, Engineering & Technology",
          unitCode: "Unit A",
          year: "2024",
          questionCount: 60,
          durationMin: 60,
          sourceTag: "KU Unit A",
          subjectIds: ["sub_math", "sub_econ"],
        },
        {
          id: "paper_ku_b",
          folderId: "qb_ku",
          title: "KU Unit B",
          subtitle: "Life Science School",
          unitCode: "Unit B",
          year: "2024",
          questionCount: 60,
          durationMin: 60,
          sourceTag: "KU Unit B",
          subjectIds: ["sub_en", "sub_bd"],
        },
        {
          id: "paper_ku_c",
          folderId: "qb_ku",
          title: "KU Unit C",
          subtitle: "Arts, Humanities & Law",
          unitCode: "Unit C",
          year: "2024",
          questionCount: 60,
          durationMin: 60,
          sourceTag: "KU Unit C",
          subjectIds: ["sub_bn", "sub_en", "sub_bd"],
        },
        {
          id: "paper_ku_d",
          folderId: "qb_ku",
          title: "KU Unit D",
          subtitle: "Management & Business",
          unitCode: "Unit D",
          year: "2024",
          questionCount: 60,
          durationMin: 60,
          sourceTag: "KU Unit D",
          subjectIds: ["sub_econ", "sub_en"],
        },
      ],
    },
    {
      id: "qb_ru",
      name: "RU Question Bank",
      shortCode: "RU",
      category: "ADMISSION",
      subtitle: "Rajshahi University Units A, B & C",
      paperCount: 3,
      totalQuestions: 240,
      papers: [
        {
          id: "paper_ru_a",
          folderId: "qb_ru",
          title: "RU Unit A (Humanities)",
          subtitle: "Bangla, English & General Knowledge",
          unitCode: "Unit A",
          year: "2024",
          questionCount: 80,
          durationMin: 60,
          sourceTag: "RU",
          subjectIds: ["sub_bn", "sub_en", "sub_bd"],
        },
        {
          id: "paper_ru_b",
          folderId: "qb_ru",
          title: "RU Unit B (Commerce)",
          subtitle: "Business, English & ICT",
          unitCode: "Unit B",
          year: "2024",
          questionCount: 80,
          durationMin: 60,
          sourceTag: "RU",
          subjectIds: ["sub_econ", "sub_en"],
        },
        {
          id: "paper_ru_c",
          folderId: "qb_ru",
          title: "RU Unit C (Science)",
          subtitle: "Quantitative & Analytical MCQ",
          unitCode: "Unit C",
          year: "2024",
          questionCount: 80,
          durationMin: 60,
          sourceTag: "RU",
          subjectIds: ["sub_math", "sub_econ"],
        },
      ],
    },
    {
      id: "qb_ju",
      name: "JU Question Bank",
      shortCode: "JU",
      category: "ADMISSION",
      subtitle: "Jahangirnagar University Units A, D & E",
      paperCount: 3,
      totalQuestions: 240,
      papers: [
        {
          id: "paper_ju_a",
          folderId: "qb_ju",
          title: "JU Unit A (Math & Physics)",
          subtitle: "High-speed 80 MCQ paper",
          unitCode: "Unit A",
          year: "2024",
          questionCount: 80,
          durationMin: 55,
          sourceTag: "JU",
          subjectIds: ["sub_math", "sub_econ"],
        },
        {
          id: "paper_ju_d",
          folderId: "qb_ju",
          title: "JU Unit D (Biological Sciences)",
          subtitle: "Science, English & IQ",
          unitCode: "Unit D",
          year: "2024",
          questionCount: 80,
          durationMin: 55,
          sourceTag: "JU",
          subjectIds: ["sub_en", "sub_bd"],
        },
        {
          id: "paper_ju_e",
          folderId: "qb_ju",
          title: "JU Unit E (Business)",
          subtitle: "Math, English & Business GK",
          unitCode: "Unit E",
          year: "2024",
          questionCount: 80,
          durationMin: 55,
          sourceTag: "JU",
          subjectIds: ["sub_econ", "sub_math", "sub_en"],
        },
      ],
    },
    {
      id: "qb_cu",
      name: "CU Question Bank",
      shortCode: "CU",
      category: "ADMISSION",
      subtitle: "Chittagong University Units A, B & C",
      paperCount: 3,
      totalQuestions: 300,
      papers: [
        {
          id: "paper_cu_a",
          folderId: "qb_cu",
          title: "CU Unit A (Science)",
          subtitle: "100 MCQ admission standard",
          unitCode: "Unit A",
          year: "2024",
          questionCount: 100,
          durationMin: 60,
          sourceTag: "CU",
          subjectIds: ["sub_math", "sub_en"],
        },
        {
          id: "paper_cu_b",
          folderId: "qb_cu",
          title: "CU Unit B (Arts)",
          subtitle: "Bangla, English & GK",
          unitCode: "Unit B",
          year: "2024",
          questionCount: 100,
          durationMin: 60,
          sourceTag: "CU",
          subjectIds: ["sub_bn", "sub_en", "sub_bd"],
        },
        {
          id: "paper_cu_c",
          folderId: "qb_cu",
          title: "CU Unit C (Business)",
          subtitle: "Analytical & English",
          unitCode: "Unit C",
          year: "2024",
          questionCount: 100,
          durationMin: 60,
          sourceTag: "CU",
          subjectIds: ["sub_econ", "sub_en"],
        },
      ],
    },
    {
      id: "qb_bank",
      name: "Bank & NTRCA Bank",
      shortCode: "BB",
      category: "BANK",
      subtitle: "Bangladesh Bank AD, Combined 8 Bank & NTRCA",
      paperCount: 3,
      totalQuestions: 300,
      papers: [
        {
          id: "paper_bb_ad",
          folderId: "qb_bank",
          title: "Bangladesh Bank AD 2024",
          subtitle: "Quantitative, Economy, English & ICT",
          unitCode: "BB AD",
          year: "2024",
          questionCount: 100,
          durationMin: 60,
          sourceTag: "Bangladesh Bank",
          subjectIds: ["sub_econ", "sub_math", "sub_en"],
        },
        {
          id: "paper_combined_8",
          folderId: "qb_bank",
          title: "Combined 8 Bank Senior Officer",
          subtitle: "Full 100 MCQ set with shortcuts",
          unitCode: "SO",
          year: "2024",
          questionCount: 100,
          durationMin: 60,
          sourceTag: "Combined Bank",
          subjectIds: ["sub_econ", "sub_math", "sub_bn"],
        },
        {
          id: "paper_ntrca_18",
          folderId: "qb_bank",
          title: "18th NTRCA Preliminary",
          subtitle: "Bangla, English, Math & General Knowledge",
          unitCode: "18th",
          year: "2024",
          questionCount: 100,
          durationMin: 60,
          sourceTag: "NTRCA",
          subjectIds: ["sub_bn", "sub_en", "sub_math", "sub_bd"],
        },
      ],
    },
  ]
}

function createInitialHubState(): HubState {
  const now = Date.now()
  return {
    categories: createInitialCategories(),
    questionBankFolders: createInitialQuestionBankFolders(),
    battleMatches: [
      {
        id: "bat_seed_1",
        userId: "usr_demo_student",
        userName: "Demo Aspirant",
        opponentName: "Baizid Hossen",
        opponentHandle: "@baizid",
        subjectName: "Bangladesh Affairs",
        topicName: "Constitution of Bangladesh",
        questionCount: 10,
        userScore: 8,
        opponentScore: 7,
        outcome: "WIN",
        xpEarned: 45,
        playedAtMs: now - 3 * 3600_000,
      },
      {
        id: "bat_seed_2",
        userId: "usr_demo_student",
        userName: "Demo Aspirant",
        opponentName: "Sourav Sarkar",
        opponentHandle: "@sourav",
        subjectName: "English Grammar & Usage",
        topicName: "Clauses, Conditionals & Prepositions",
        questionCount: 10,
        userScore: 6,
        opponentScore: 7,
        outcome: "LOSS",
        xpEarned: 15,
        playedAtMs: now - 26 * 3600_000,
      },
    ],
    aiSessions: [],
    communityPosts: [
      {
        id: "post_1",
        authorId: "usr_star_1",
        authorName: "Baizid Hossen",
        authorHandle: "@baizid",
        authorBadge: "BCS Top 1%",
        content:
          "সংবিধানের অনুচ্ছেদ ৭, ৭ক ও ৭খ নিয়ে কনফিউশন কাটানোর সহজ টেকনিক:\n• ৭ = সংবিধানের প্রাধান্য\n• ৭ক = বাতিল/স্থগিতকরণ অপরাধ\n• ৭খ = মৌলিক বিধান সংশোধন অযোগ্য\n\nপ্রতিদিন সকালের স্পেসড রিভিউয়ে ৫ মিনিট দেখলেই আর ভুল হবে না।",
        tags: ["bcs", "constitution", "notes"],
        likedBy: ["usr_star_2", "usr_star_3"],
        bookmarkedBy: [],
        comments: [
          {
            id: "cmt_1",
            authorId: "usr_star_2",
            authorName: "Sourav Sarkar",
            content: "দারুণ শর্টকাট! ৪৬তম বিসিএস-এ এই টপিক থেকে প্রশ্ন এসেছিল।",
            createdAtMs: now - 4 * 3600_000,
          },
        ],
        createdAtMs: now - 6 * 3600_000,
      },
      {
        id: "post_2",
        authorId: "usr_star_3",
        authorName: "Safi Rahman",
        authorHandle: "@safi",
        authorBadge: "DU Science",
        content:
          "Quick Bank AD tip: When Repo Rate increases, commercial bank borrowing becomes costlier -> money supply tightens -> inflation slows down. Always pair Repo Rate with CRR/SLR during revision!",
        tags: ["bank", "economy", "vittimul"],
        likedBy: ["usr_star_1"],
        bookmarkedBy: [],
        comments: [],
        createdAtMs: now - 18 * 3600_000,
      },
      {
        id: "post_3",
        authorId: "usr_star_4",
        authorName: "Umme Habiba",
        authorHandle: "@habiba",
        authorBadge: "Explorer",
        content:
          "Just finished a 15-question Fix-It Drill on English Conditionals & Prepositions and pushed my topic mastery from 62% to 88%. Never skip the What-If No-Guess score analysis!",
        tags: ["english", "study-tips", "notes"],
        likedBy: ["usr_star_1", "usr_star_2", "usr_star_3"],
        bookmarkedBy: [],
        comments: [],
        createdAtMs: now - 30 * 3600_000,
      },
    ],
    studyReels: [
      {
        id: "reel_1",
        authorName: "Baizid Hossen",
        subject: "Constitution",
        title: "Articles 7, 7A, 7B in 30s",
        tip: "৭ = প্রাধান্য, ৭ক = ক্যান্সেল অপরাধ, ৭খ = খতম করা যাবে না।",
        durationLabel: "30s read",
        views: 1420,
        createdAtMs: now - 5 * 3600_000,
      },
      {
        id: "reel_2",
        authorName: "Safi Rahman",
        subject: "English",
        title: "No sooner had... than",
        tip: "Always pair 'No sooner had' with 'than', and 'Hardly/Scarcely had' with 'when'.",
        durationLabel: "25s read",
        views: 980,
        createdAtMs: now - 11 * 3600_000,
      },
      {
        id: "reel_3",
        authorName: "Sourav Sarkar",
        subject: "Math Shortcut",
        title: "Successive % Change",
        tip: "Net change = a + b + (ab / 100). For +20% then -20%, net change = -4%.",
        durationLabel: "20s read",
        views: 1185,
        createdAtMs: now - 20 * 3600_000,
      },
      {
        id: "reel_4",
        authorName: "Umme Habiba",
        subject: "ICT & DB",
        title: "ACID Properties Trick",
        tip: "A-Atomicity (all/nothing), C-Consistency (valid rules), I-Isolation (no interference), D-Durability (crash-safe).",
        durationLabel: "35s read",
        views: 760,
        createdAtMs: now - 32 * 3600_000,
      },
    ],
    risingStars: [
      {
        id: "usr_star_1",
        name: "Baizid Hossen",
        handle: "@baizid",
        badge: "BCS Top 1%",
        points: 443,
        track: "BCS",
      },
      {
        id: "usr_star_2",
        name: "Sourav Sarkar",
        handle: "@sourav",
        badge: "Bank AD",
        points: 364,
        track: "BANK",
      },
      {
        id: "usr_star_3",
        name: "Safi Rahman",
        handle: "@safi",
        badge: "DU Science",
        points: 308,
        track: "DU Science",
      },
      {
        id: "usr_star_4",
        name: "Umme Habiba",
        handle: "@habiba",
        badge: "Explorer",
        points: 215,
        track: "BCS",
      },
      {
        id: "usr_star_5",
        name: "Mahbub Hasan",
        handle: "@mahbub",
        badge: "Medical",
        points: 190,
        track: "Medical",
      },
    ],
    followsByUser: {},
    chatThreadsByUser: {},
    leaderboardBase: [
      {
        userId: "usr_star_1",
        name: "Baizid Hossen",
        handle: "@baizid",
        track: "BCS",
        points: 443,
        accuracy: 91,
        examsTaken: 34,
        battlesWon: 19,
        streakDays: 21,
      },
      {
        userId: "usr_star_2",
        name: "Sourav Sarkar",
        handle: "@sourav",
        track: "BANK",
        points: 364,
        accuracy: 88,
        examsTaken: 28,
        battlesWon: 14,
        streakDays: 16,
      },
      {
        userId: "usr_star_3",
        name: "Safi Rahman",
        handle: "@safi",
        track: "DU Science",
        points: 308,
        accuracy: 86,
        examsTaken: 24,
        battlesWon: 12,
        streakDays: 12,
      },
      {
        userId: "usr_star_4",
        name: "Mahbub Hasan",
        handle: "@mahbub",
        track: "Medical",
        points: 190,
        accuracy: 84,
        examsTaken: 19,
        battlesWon: 9,
        streakDays: 9,
      },
      {
        userId: "usr_star_5",
        name: "Injamul Haq Sohag",
        handle: "@sohag",
        track: "BCS",
        points: 170,
        accuracy: 82,
        examsTaken: 16,
        battlesWon: 7,
        streakDays: 8,
      },
      {
        userId: "usr_star_6",
        name: "Riazul Karim Badhon",
        handle: "@badhon",
        track: "DU Science",
        points: 132,
        accuracy: 79,
        examsTaken: 13,
        battlesWon: 6,
        streakDays: 7,
      },
      {
        userId: "usr_star_7",
        name: "Asif Ahsan",
        handle: "@asif",
        track: "NTRCA",
        points: 98,
        accuracy: 77,
        examsTaken: 11,
        battlesWon: 4,
        streakDays: 5,
      },
      {
        userId: "usr_star_8",
        name: "Umme Habiba",
        handle: "@habiba",
        track: "BCS",
        points: 84,
        accuracy: 81,
        examsTaken: 9,
        battlesWon: 4,
        streakDays: 6,
      },
      {
        userId: "usr_star_9",
        name: "Vieba Raah",
        handle: "@vieba",
        track: "BANK",
        points: 66,
        accuracy: 75,
        examsTaken: 7,
        battlesWon: 3,
        streakDays: 4,
      },
    ],
    notificationsByUser: {},
    xpBonusByUser: {},
  }
}

const globalForHub = globalThis as unknown as {
  __vittimulHubState?: HubState
}

export function getHubState(): HubState {
  if (!globalForHub.__vittimulHubState) {
    globalForHub.__vittimulHubState = createInitialHubState()
  }
  return globalForHub.__vittimulHubState
}

export function getUserFollows(userId: string): string[] {
  const hub = getHubState()
  if (!hub.followsByUser[userId]) {
    hub.followsByUser[userId] = ["usr_star_1"]
  }
  return hub.followsByUser[userId]
}

export function getUserNotifications(userId: string): WorkspaceNotification[] {
  const hub = getHubState()
  if (!hub.notificationsByUser[userId]) {
    const now = Date.now()
    hub.notificationsByUser[userId] = [
      {
        id: "3",
        type: "REVIEW_DUE",
        category: "STUDY",
        title: "Spaced Review Cards Due",
        body: "You have scheduled FSRS flashcards waiting in your daily deck.",
        href: "/practice",
        read: false,
        readAtMs: null,
        createdAtMs: now - 25 * 60_000,
      },
      {
        id: "2",
        type: "LIVE_EXAM",
        category: "EXAMS",
        title: "47th BCS Live Model Test Open",
        body: "Join the central timed exam with negative marking & analytics.",
        href: "/exams",
        read: false,
        readAtMs: null,
        createdAtMs: now - 2 * 3600_000,
      },
      {
        id: "1",
        type: "BATTLE_RESULT",
        category: "SOCIAL",
        title: "Battle Arena Ready",
        body: "Challenge peers in a 1v1 sprint to climb the weekly leaderboard.",
        href: "/challenges",
        read: true,
        readAtMs: now - 10 * 3600_000,
        createdAtMs: now - 14 * 3600_000,
      },
    ]
  }
  return hub.notificationsByUser[userId]
}

export function pushUserNotification(
  userId: string,
  input: { type?: string; title: string; body: string; href: string }
): WorkspaceNotification {
  const list = getUserNotifications(userId)
  const type = (input.type ?? "SYSTEM").trim().toUpperCase().slice(0, 64)
  const numericMax = list.reduce((max, item) => {
    const parsed = Number(item.id)
    return Number.isFinite(parsed) && parsed > max ? parsed : max
  }, 0)
  const created: WorkspaceNotification = {
    id:
      numericMax > 0
        ? String(numericMax + 1)
        : `ntf_${randomUUID().slice(0, 8)}`,
    type,
    category: getNotificationCategory(type),
    title: input.title.trim().slice(0, 200),
    body: input.body.trim().slice(0, 1000),
    href: sanitizeNotificationHref(input.href),
    read: false,
    readAtMs: null,
    createdAtMs: Date.now(),
  }
  list.unshift(created)
  if (list.length > 50) list.length = 50
  return created
}

export function getUserChatThreads(userId: string): ChatThread[] {
  const hub = getHubState()
  if (!hub.chatThreadsByUser[userId]) {
    const now = Date.now()
    hub.chatThreadsByUser[userId] = [
      {
        id: "thr_bcs_group",
        participantName: "47th BCS Study Room",
        participantHandle: "@bcs-47-circle",
        participantBadge: "Study Group • 48 online",
        online: true,
        isGroup: true,
        lastMessagePreview: "Anyone revising Constitution Articles 26–47 tonight?",
        unreadCount: 2,
        messages: [
          {
            id: "msg_1",
            senderId: "usr_star_1",
            senderName: "Baizid Hossen",
            content:
              "Assalamu Alaikum everyone! Let's share high-yield confusion pairs for the 47th BCS mock tonight.",
            createdAtMs: now - 90 * 60_000,
          },
          {
            id: "msg_2",
            senderId: "usr_star_4",
            senderName: "Umme Habiba",
            content: "Anyone revising Constitution Articles 26–47 tonight?",
            createdAtMs: now - 25 * 60_000,
          },
        ],
      },
      {
        id: "thr_baizid",
        participantName: "Baizid Hossen",
        participantHandle: "@baizid",
        participantBadge: "BCS Top 1%",
        online: true,
        lastMessagePreview: "Good battle earlier! Want a rematch on English?",
        unreadCount: 1,
        messages: [
          {
            id: "msg_3",
            senderId: "usr_star_1",
            senderName: "Baizid Hossen",
            content: "Good battle earlier! Want a rematch on English Grammar?",
            createdAtMs: now - 3 * 3600_000,
          },
        ],
      },
      {
        id: "thr_safi",
        participantName: "Safi Rahman",
        participantHandle: "@safi",
        participantBadge: "DU Science",
        online: true,
        lastMessagePreview: "Check out the KU Unit A archive in Question Bank.",
        unreadCount: 0,
        messages: [
          {
            id: "msg_4",
            senderId: "usr_star_3",
            senderName: "Safi Rahman",
            content:
              "Check out the KU Unit A archive in Question Bank — super helpful for quick revision.",
            createdAtMs: now - 16 * 3600_000,
          },
        ],
      },
      {
        id: "thr_sourav",
        participantName: "Sourav Sarkar",
        participantHandle: "@sourav",
        participantBadge: "Bank AD",
        online: false,
        lastMessagePreview: "Shared a profit-loss mental math formula sheet.",
        unreadCount: 0,
        messages: [
          {
            id: "msg_5",
            senderId: "usr_star_2",
            senderName: "Sourav Sarkar",
            content:
              "For Bank AD quantitative sets, practice successive percentage change and ratio shortcuts daily.",
            createdAtMs: now - 32 * 3600_000,
          },
        ],
      },
    ]
  }
  return hub.chatThreadsByUser[userId]
}

export function buildDailyOutput(userId: string): DailyOutputPoint[] {
  const platform = getPlatformState()
  const hub = getHubState()
  const now = new Date()
  const points: DailyOutputPoint[] = []

  const userAttempts = platform.attempts.filter(
    (a) => a.userId === userId && a.submittedAtMs
  )
  const userBattles = hub.battleMatches.filter((b) => b.userId === userId)

  for (let offset = 6; offset >= 0; offset--) {
    const d = new Date(now)
    d.setHours(0, 0, 0, 0)
    d.setDate(d.getDate() - offset)
    const nextDay = new Date(d)
    nextDay.setDate(nextDay.getDate() + 1)

    const startMs = d.getTime()
    const endMs = nextDay.getTime()

    const dayAttempts = userAttempts.filter(
      (a) => (a.submittedAtMs ?? 0) >= startMs && (a.submittedAtMs ?? 0) < endMs
    )
    const dayBattles = userBattles.filter(
      (b) => b.playedAtMs >= startMs && b.playedAtMs < endMs
    )

    let solved = dayAttempts.reduce(
      (sum, a) => sum + a.totalCorrect + a.totalWrong,
      0
    )
    let correct = dayAttempts.reduce((sum, a) => sum + a.totalCorrect, 0)
    let minutes = Math.round(
      dayAttempts.reduce((sum, a) => sum + a.durationSec, 0) / 60
    )

    for (const b of dayBattles) {
      solved += b.questionCount
      correct += b.userScore
      minutes += Math.max(2, Math.round(b.questionCount * 0.5))
    }

    points.push({
      dayLabel: String(d.getDate()).padStart(2, "0"),
      dateIso: d.toISOString().slice(0, 10),
      questionsSolved: solved,
      accuracy: solved > 0 ? Math.round((correct / solved) * 100) : 0,
      minutesStudied: minutes,
    })
  }

  return points
}

export function buildLeaderboard(
  currentUser: { id: string; name: string | null; email: string },
  trackFilter?: string
): {
  entries: LeaderboardEntry[]
  currentUserRank: number
  currentUserEntry: LeaderboardEntry
} {
  const platform = getPlatformState()
  const hub = getHubState()

  const userAttempts = platform.attempts.filter(
    (a) => a.userId === currentUser.id && a.submittedAtMs
  )
  const userBattles = hub.battleMatches.filter(
    (b) => b.userId === currentUser.id
  )
  const battlesWon = userBattles.filter((b) => b.outcome === "WIN").length
  const battleXp = userBattles.reduce((sum, b) => sum + b.xpEarned, 0)
  const attemptXp = userAttempts.reduce(
    (sum, a) => sum + Math.max(5, Math.round(a.finalScoreCenti / 10)),
    0
  )
  const bonusXp = hub.xpBonusByUser[currentUser.id] ?? 0
  const totalPoints = Math.max(1, battleXp + attemptXp + bonusXp)

  const answered = userAttempts.reduce(
    (sum, a) => sum + a.totalCorrect + a.totalWrong,
    0
  )
  const correct = userAttempts.reduce((sum, a) => sum + a.totalCorrect, 0)
  const accuracy =
    answered > 0
      ? Math.round((correct / answered) * 100)
      : userBattles.length > 0
        ? Math.round(
            (userBattles.reduce((s, b) => s + b.userScore, 0) /
              Math.max(
                1,
                userBattles.reduce((s, b) => s + b.questionCount, 0)
              )) *
              100
          )
        : 0

  const currentUserEntry: LeaderboardEntry = {
    userId: currentUser.id,
    name: currentUser.name || currentUser.email.split("@")[0] || "Aspirant",
    handle: `@${(currentUser.name || currentUser.email.split("@")[0] || "user")
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "")
      .slice(0, 14)}`,
    track: "BCS",
    points: totalPoints,
    accuracy,
    examsTaken: userAttempts.length,
    battlesWon,
    streakDays: Math.max(1, userAttempts.length + userBattles.length),
  }

  let combined = [
    ...hub.leaderboardBase.filter((e) => e.userId !== currentUser.id),
    currentUserEntry,
  ]

  if (trackFilter && trackFilter !== "ALL") {
    const filtered = combined.filter(
      (e) => e.track.toLowerCase() === trackFilter.toLowerCase()
    )
    if (filtered.length > 0) {
      combined = filtered
      if (!combined.some((e) => e.userId === currentUser.id)) {
        combined.push(currentUserEntry)
      }
    }
  }

  combined.sort((a, b) => b.points - a.points || b.accuracy - a.accuracy)
  const currentUserRank =
    combined.findIndex((e) => e.userId === currentUser.id) + 1

  return {
    entries: combined,
    currentUserRank,
    currentUserEntry,
  }
}

export function generateLocalTutorReply(prompt: string): {
  reply: string
  relatedTopic?: string
} {
  const lower = prompt.toLowerCase()
  const state = getPlatformState()

  // Search our real curriculum questions & topics for relevant knowledge
  const matchingQuestion = state.questions.find(
    (q) =>
      q.statement.toLowerCase().includes(lower) ||
      q.explanation.toLowerCase().includes(lower) ||
      lower
        .split(/\s+/)
        .filter((w) => w.length >= 4)
        .some(
          (word) =>
            q.statement.toLowerCase().includes(word) ||
            q.explanation.toLowerCase().includes(word)
        )
  )

  const matchingConfusion = state.confusionGroups.find((cg) =>
    lower
      .split(/\s+/)
      .filter((w) => w.length >= 4)
      .some(
        (word) =>
          cg.title.toLowerCase().includes(word) ||
          cg.comparisonNote.toLowerCase().includes(word)
      )
  )

  if (lower.includes("newton") || lower.includes("physics") || lower.includes("force")) {
    return {
      relatedTopic: "Physics • Laws of Motion",
      reply:
        "Newton's Three Laws of Motion — Exam Quick Guide\n\n" +
        "1. First Law (Inertia): An object stays at rest or uniform motion unless acted upon by a net external force (sum F = 0 => a = 0).\n" +
        "2. Second Law (F = ma): Net force equals mass times acceleration (or rate of change of momentum F = delta p / delta t). SI unit: Newton (1 N = 1 kg·m/s²).\n" +
        "3. Third Law (Action–Reaction): Every action has an equal and opposite reaction acting on two different bodies (they never cancel each other on the same object).\n\n" +
        "MCQ Trap to Watch: Action and reaction forces are equal in magnitude even when masses differ greatly (e.g., Earth pulling an apple vs. apple pulling Earth).",
    }
  }

  if (lower.includes("algebra") || lower.includes("quadratic") || lower.includes("5x^2") || lower.includes("math") || lower.includes("percent")) {
    return {
      relatedTopic: "Mathematics • Rapid Shortcuts",
      reply:
        "Quantitative & Algebra Problem-Solving Guide\n\n" +
        "• Quadratic Formula: For ax² + bx + c = 0, roots are x = (-b ± √(b² - 4ac)) / 2a.\n" +
        "  Sum of roots: α + β = -b/a | Product of roots: αβ = c/a.\n" +
        "• Factoring Shortcut: For 5x² + 5x + 6 = 0, discriminant D = 5² - 4(5)(6) = 25 - 120 = -95 < 0, so roots are complex conjugates.\n" +
        "• Successive Percentage Change: Net change = a + b + (ab / 100).\n\n" +
        "Tip: Head to Quick Practice → Mathematics to run a 10-question speed drill on these shortcuts.",
    }
  }

  if (lower.includes("study") || lower.includes("plan") || lower.includes("tip") || lower.includes("bcs")) {
    return {
      relatedTopic: "Study Strategy • Vittimul Method",
      reply:
        "High-Retention Daily Study Loop (30–45 mins)\n\n" +
        "1. Clear Due FSRS Cards (10 min): Open Spaced Review first to lock in memories right before forgetting.\n" +
        "2. Targeted Weak-Topic Sprint (15 min): Launch a Fix-It Drill or Quick Practice session on your lowest-mastery chapter.\n" +
        "3. Eliminate Guessing Penalty (10 min): Review your What-If No-Guess Score and Second-Thought Loss inside Analytics — cutting wild guesses typically boosts BCS scores by 8–15%.\n" +
        "4. Practice Bot Warmdown (5 min): Play one quick sprint in Battle Arena to build recall speed under clock pressure.",
    }
  }

  if (matchingQuestion) {
    const topic = state.topics.find((t) => t.id === matchingQuestion.topicId)
    const correctOption = matchingQuestion.options.find((o) => o.isCorrect)
    return {
      relatedTopic: topic?.name ?? "Curriculum Knowledge Base",
      reply:
        `From Your Curriculum Study Bank\n\n` +
        `Question: ${matchingQuestion.statement}\n\n` +
        (correctOption
          ? `Correct Answer: (${correctOption.optionKey}) ${correctOption.label}\n\n`
          : "") +
        `Explanation: ${matchingQuestion.explanation}\n\n` +
        (matchingConfusion
          ? `Confusion Watch (${matchingConfusion.title}): ${matchingConfusion.comparisonNote}`
          : "Ask me to quiz you on this topic or generate a mnemonic shortcut!"),
    }
  }

  if (matchingConfusion) {
    return {
      relatedTopic: matchingConfusion.title,
      reply:
        `Confusion Pair Breakdown: ${matchingConfusion.title}\n\n` +
        `${matchingConfusion.comparisonNote}\n\n` +
        "Next Step: Try practicing this chapter in Quick Practice to verify you don't mix these up under timed pressure.",
    }
  }

  return {
    relatedTopic: "General Academic Assistant",
    reply:
      `Great question on "${prompt.trim().slice(0, 80)}"!\n\n` +
      "Here is how I recommend breaking it down for competitive MCQ exams:\n" +
      "1. Core Concept: Identify the primary rule, article, or formula involved and anchor it to one concrete example.\n" +
      "2. Distractor Check: Note the 2 most similar concepts that examiners routinely swap as trap options.\n" +
      "3. Active Recall: Test yourself immediately via Quick Practice or save a 1-line mnemonic in the Community tab.\n\n" +
      "Feel free to paste any MCQ, math equation, grammar rule, or Bangladesh Constitution article and I'll break it down step by step!",
  }
}
