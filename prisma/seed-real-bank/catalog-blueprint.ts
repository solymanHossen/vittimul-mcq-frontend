import type { ExamType, TargetTrack } from "../../lib/generated/prisma/client"

export interface BlueprintPaper {
  id: string
  title: string
  subtitle: string
  unitCode: string
  year: string
  questionCount: number
  durationMin: number
  sourceTag: string
  subjectIds: string[]
  topicIds?: string[]
  examMode?: "ARCHIVE" | "PRACTICE"
  negativeMarkCenti?: number
  yearNum?: number
}

export interface BlueprintFolder {
  id: string
  parentId: string | null
  slug: string
  name: string
  shortCode: string
  category: string
  subtitle: string
  order: number
  papers: BlueprintPaper[]
}

export interface BlueprintScheduledExam {
  id: string
  title: string
  slug: string
  categoryCode: string
  targetTrack: TargetTrack
  type: ExamType
  window: "LIVE" | "SCHEDULED" | "PUBLISHED"
  offsetStartHours?: number
  offsetEndHours?: number
  durationMin: number
  questionCount: number
  negativeMarkCenti: number
  difficulty: number
  subjectIds: string[]
  topicIds?: string[]
  videoLessonId?: string
  requireVideoBeforeExam?: boolean
  minVideoWatchPercent?: number
  batchLabel?: string
}

const BCS_ALL_SUBS = ["sub_bd", "sub_bn", "sub_en", "sub_math", "sub_intl", "sub_sci", "sub_econ", "sub_mental", "sub_ethics", "sub_en_lit"]
const BANK_SUBS = ["sub_econ", "sub_math", "sub_en", "sub_bd", "sub_intl", "sub_ped", "sub_mental"]
const NTRCA_SUBS = ["sub_bn", "sub_en", "sub_math", "sub_bd", "sub_intl", "sub_ped", "sub_sci"]
const GRADE11_SUBS = ["sub_ped", "sub_bn", "sub_en", "sub_math", "sub_bd", "sub_intl", "sub_econ", "sub_sci"]
const PRIMARY_SUBS = ["sub_bn", "sub_en", "sub_math", "sub_bd", "sub_sci", "sub_ped"]
const SCI_SUBS = ["sub_phys", "sub_chem", "sub_bio", "sub_math"]
const ARTS_SUBS = ["sub_bn", "sub_en", "sub_bd", "sub_intl", "sub_en_lit"]

export const QUESTION_BANK_BLUEPRINT: BlueprintFolder[] = [
  // ── 1. BCS ────────────────────────────────────────────────────────────────
  {
    id: "qb_bcs",
    parentId: null,
    slug: "bcs-question-bank",
    name: "BCS Preliminary Archive",
    shortCode: "BCS",
    category: "BCS",
    subtitle: "৩৫তম–৪৬তম বিসিএস প্রিলিমিনারি বিগত বছরের প্রশ্নপত্র ও সমাধান",
    order: 1,
    papers: [
      { id: "p_bcs_46", title: "46th BCS Preliminary", subtitle: "২০০ নম্বরের পূর্ণাঙ্গ বিসিএস প্রিলিমিনারি সিলেবাস সেট", unitCode: "46th", year: "2024", yearNum: 2024, questionCount: 60, durationMin: 60, sourceTag: "৪৬তম বিসিএস", subjectIds: BCS_ALL_SUBS, examMode: "ARCHIVE" },
      { id: "p_bcs_45", title: "45th BCS Preliminary", subtitle: "বাংলা, ইংরেজি, বাংলাদেশ, আন্তর্জাতিক, গণিত ও বিজ্ঞান", unitCode: "45th", year: "2023", yearNum: 2023, questionCount: 60, durationMin: 60, sourceTag: "৪৫তম বিসিএস", subjectIds: BCS_ALL_SUBS, examMode: "ARCHIVE" },
      { id: "p_bcs_44", title: "44th BCS Preliminary", subtitle: "ব্যাখ্যাসহ প্রিলিমিনারি প্রশ্ন সমাধান", unitCode: "44th", year: "2022", yearNum: 2022, questionCount: 50, durationMin: 50, sourceTag: "৪৪তম বিসিএস", subjectIds: BCS_ALL_SUBS, examMode: "ARCHIVE" },
      { id: "p_bcs_43", title: "43rd BCS Preliminary", subtitle: "বিসিএস ক্যাডার প্রিলিমিনারি আর্কাইভ সেট", unitCode: "43rd", year: "2021", yearNum: 2021, questionCount: 50, durationMin: 50, sourceTag: "৪৩তম বিসিএস", subjectIds: BCS_ALL_SUBS, examMode: "ARCHIVE" },
      { id: "p_bcs_41", title: "41st BCS Preliminary", subtitle: "হাই-ইয়েল্ড রিভিশন ও নেগেটিভ মার্কিং প্র্যাকটিস", unitCode: "41st", year: "2021", yearNum: 2021, questionCount: 50, durationMin: 50, sourceTag: "৪১তম বিসিএস", subjectIds: BCS_ALL_SUBS, examMode: "ARCHIVE" },
      { id: "p_bcs_40", title: "40th BCS Preliminary", subtitle: "সকল বিষয়ের সমন্বিত প্রিলিমিনারি সেট", unitCode: "40th", year: "2019", yearNum: 2019, questionCount: 45, durationMin: 45, sourceTag: "৪০তম বিসিএস", subjectIds: BCS_ALL_SUBS, examMode: "ARCHIVE" },
      { id: "p_bcs_38", title: "38th BCS Preliminary", subtitle: "বাংলা ও ইংরেজি সাহিত্যসমৃদ্ধ বিসিএস সেট", unitCode: "38th", year: "2017", yearNum: 2017, questionCount: 40, durationMin: 40, sourceTag: "৩৮তম বিসিএস", subjectIds: BCS_ALL_SUBS, examMode: "ARCHIVE" },
      { id: "p_bcs_37", title: "37th BCS Preliminary", subtitle: "বিসিএস আর্কাইভ পূর্ণাঙ্গ মডেল", unitCode: "37th", year: "2016", yearNum: 2016, questionCount: 40, durationMin: 40, sourceTag: "৩৭তম বিসিএস", subjectIds: BCS_ALL_SUBS, examMode: "ARCHIVE" },
      { id: "p_bcs_36", title: "36th BCS Preliminary", subtitle: "প্রাচীন সাহিত্য, সংবিধান ও আন্তর্জাতিক", unitCode: "36th", year: "2016", yearNum: 2016, questionCount: 40, durationMin: 40, sourceTag: "৩৬তম বিসিএস", subjectIds: BCS_ALL_SUBS, examMode: "ARCHIVE" },
      { id: "p_bcs_35", title: "35th BCS Preliminary", subtitle: "নতুন ২০০ নম্বরের সিলেবাসের প্রথম পরীক্ষা", unitCode: "35th", year: "2015", yearNum: 2015, questionCount: 40, durationMin: 40, sourceTag: "৩৫তম বিসিএস", subjectIds: BCS_ALL_SUBS, examMode: "ARCHIVE" },
    ],
  },
  {
    id: "qb_bcs_sub",
    parentId: "qb_bcs",
    slug: "bcs-subject-wise",
    name: "Subject-Wise BCS Archive",
    shortCode: "BCS-SUB",
    category: "BCS",
    subtitle: "বিষয়ভিত্তিক বিসিএস বাছাইকৃত প্রশ্নব্যাংক (ব্যাখ্যাসহ)",
    order: 2,
    papers: [
      { id: "p_bcs_bn", title: "BCS বাংলা ভাষা ও সাহিত্য", subtitle: "ধ্বনি, ব্যাকরণ, মধ্যযুগ ও আধুনিক সাহিত্য", unitCode: "বাংলা", year: "10th-46th", questionCount: 45, durationMin: 40, sourceTag: "BCS Bangla", subjectIds: ["sub_bn"] },
      { id: "p_bcs_bd", title: "BCS বাংলাদেশ বিষয়াবলি", subtitle: "সংবিধান, মুক্তিযুদ্ধ, ভূগোল ও ইতিহাস", unitCode: "বাংলাদেশ", year: "10th-46th", questionCount: 45, durationMin: 40, sourceTag: "BCS BD", subjectIds: ["sub_bd"] },
      { id: "p_bcs_intl", title: "BCS আন্তর্জাতিক বিষয়াবলি", subtitle: "জাতিসংঘ, ভূগোল, চুক্তি ও বিশ্ব ইতিহাস", unitCode: "আন্তর্জাতিক", year: "10th-46th", questionCount: 40, durationMin: 35, sourceTag: "BCS Intl", subjectIds: ["sub_intl"] },
      { id: "p_bcs_en", title: "BCS English Language & Literature", subtitle: "Grammar, Usage, Vocabulary ও Literature", unitCode: "English", year: "10th-46th", questionCount: 45, durationMin: 40, sourceTag: "BCS English", subjectIds: ["sub_en", "sub_en_lit"] },
      { id: "p_bcs_math", title: "BCS গাণিতিক যুক্তি ও মানসিক দক্ষতা", subtitle: "পাটিগণিত, বীজগণিত, জ্যামিতি, ঘড়ি ও ধারা", unitCode: "গণিত", year: "10th-46th", questionCount: 40, durationMin: 45, sourceTag: "BCS Math", subjectIds: ["sub_math", "sub_mental"] },
      { id: "p_bcs_sci", title: "BCS দৈনন্দিন বিজ্ঞান ও ICT", subtitle: "সাধারণ বিজ্ঞান, পদার্থ-রসায়ন-জীববিজ্ঞান ও কম্পিউটার", unitCode: "বিজ্ঞান", year: "10th-46th", questionCount: 40, durationMin: 35, sourceTag: "BCS Science", subjectIds: ["sub_sci", "sub_econ"], topicIds: ["top_sci_daily", "top_sci_health", "top_sci_space", "top_ict_hw", "top_ict_net"] },
      { id: "p_bcs_ethics", title: "BCS নৈতিকতা, মূল্যবোধ ও সুশাসন", subtitle: "সুশাসনের উপাদান, মানবাধিকার ও দার্শনিক মতবাদ", unitCode: "সুশাসন", year: "35th-46th", questionCount: 30, durationMin: 25, sourceTag: "BCS Ethics", subjectIds: ["sub_ethics"] },
    ],
  },

  // ── 2. Bank & Financial ───────────────────────────────────────────────────
  {
    id: "qb_bank",
    parentId: null,
    slug: "bank-question-bank",
    name: "Bank & Financial Jobs",
    shortCode: "BANK",
    category: "BANK",
    subtitle: "বাংলাদেশ ব্যাংক AD, সমন্বিত ব্যাংক অফিসার, সোনালী, জনতা ও রূপালী ব্যাংক",
    order: 3,
    papers: [
      { id: "p_bb_ad_24", title: "Bangladesh Bank AD 2024", subtitle: "ম্যাথ, ইংরেজি, ব্যাংকিং, অর্থনীতি ও ICT", unitCode: "BB-AD", year: "2024", yearNum: 2024, questionCount: 50, durationMin: 50, sourceTag: "বাংলাদেশ ব্যাংক এডি", subjectIds: BANK_SUBS, examMode: "ARCHIVE" },
      { id: "p_bb_ad_23", title: "Bangladesh Bank AD 2023", subtitle: "মুদ্রানীতি, সেন্ট্রাল ব্যাংকিং ও অ্যানালিটিক্যাল ম্যাথ", unitCode: "BB-AD", year: "2023", yearNum: 2023, questionCount: 50, durationMin: 50, sourceTag: "বাংলাদেশ ব্যাংক এডি", subjectIds: BANK_SUBS, examMode: "ARCHIVE" },
      { id: "p_bb_off_24", title: "Bangladesh Bank Officer (General)", subtitle: "বাংলাদেশ ব্যাংক অফিসার প্রিলিমিনারি সেট", unitCode: "BB-OFF", year: "2024", yearNum: 2024, questionCount: 45, durationMin: 45, sourceTag: "বাংলাদেশ ব্যাংক অফিসার", subjectIds: BANK_SUBS, examMode: "ARCHIVE" },
      { id: "p_comb_so_24", title: "Combined Bank Senior Officer 2024", subtitle: "সমন্বিত ৯ ব্যাংক সিনিয়র অফিসার প্রিলিমিনারি", unitCode: "SO", year: "2024", yearNum: 2024, questionCount: 50, durationMin: 50, sourceTag: "সমন্বিত ব্যাংক অফিসার", subjectIds: BANK_SUBS, examMode: "ARCHIVE" },
      { id: "p_comb_off_23", title: "Combined Bank Officer (Cash) 2023", subtitle: "ব্যাংকিং আইন, লাভ-ক্ষতি, সুদকষা ও ইংরেজি", unitCode: "Cash", year: "2023", yearNum: 2023, questionCount: 45, durationMin: 45, sourceTag: "সমন্বিত ব্যাংক ক্যাশ", subjectIds: BANK_SUBS, examMode: "ARCHIVE" },
      { id: "p_sonali_23", title: "Sonali Bank Officer 2023", subtitle: "সোনালী ব্যাংক লিমিটেড নিয়োগ প্রিলিমিনারি", unitCode: "Sonali", year: "2023", yearNum: 2023, questionCount: 40, durationMin: 40, sourceTag: "সোনালী ব্যাংক", subjectIds: BANK_SUBS, examMode: "ARCHIVE" },
      { id: "p_janata_22", title: "Janata Bank Executive Officer", subtitle: "জনতা ব্যাংক প্রিলিমিনারি সলভড পেপার", unitCode: "Janata", year: "2022", yearNum: 2022, questionCount: 40, durationMin: 40, sourceTag: "জনতা ব্যাংক", subjectIds: BANK_SUBS, examMode: "ARCHIVE" },
      { id: "p_bank_it", title: "Bank IT / Assistant Programmer", subtitle: "বাইনারি-হেক্সা, নেটওয়ার্কিং, DBMS ও সাইবার নিরাপত্তা", unitCode: "IT", year: "2024", yearNum: 2024, questionCount: 40, durationMin: 40, sourceTag: "ব্যাংক আইটি অফিসার", subjectIds: ["sub_econ", "sub_math", "sub_en"], topicIds: ["top_ict_hw", "top_ict_net", "top_math_alg", "top_en_gram"] },
    ],
  },
  {
    id: "qb_bank_sub",
    parentId: "qb_bank",
    slug: "bank-topic-wise",
    name: "Bank Special Topic Sets",
    shortCode: "BANK-SUB",
    category: "BANK",
    subtitle: "ব্যাংকিং অর্থনীতি, হিসাববিজ্ঞান ও ম্যাথ স্পেশাল ড্রিল",
    order: 4,
    papers: [
      { id: "p_bank_mon", title: "Monetary Policy & Banking Law", subtitle: "CRR, SLR, Repo, L/C ও Negotiable Instruments", unitCode: "Banking", year: "2025", questionCount: 35, durationMin: 30, sourceTag: "Bank Banking", subjectIds: ["sub_econ"], topicIds: ["top_bank_mon", "top_bank_fin"] },
      { id: "p_bank_acc", title: "Accounting & Financial Ratios", subtitle: "হিসাব সমীকরণ, রেওয়ামিল, অবচয় ও অডিটিং", unitCode: "Accounting", year: "2025", questionCount: 30, durationMin: 30, sourceTag: "Bank Accounting", subjectIds: ["sub_ped"], topicIds: ["top_ped_acc"] },
      { id: "p_bank_math", title: "Bank Math & Speed Drills", subtitle: "শতকরা, চক্রবৃদ্ধি সুদ, কাজ-সময় ও ট্রেন", unitCode: "Math", year: "2025", questionCount: 40, durationMin: 45, sourceTag: "Bank Math", subjectIds: ["sub_math"] },
    ],
  },

  // ── 3. NTRCA ──────────────────────────────────────────────────────────────
  {
    id: "qb_ntrca",
    parentId: null,
    slug: "ntrca-question-bank",
    name: "NTRCA Teacher Registration",
    shortCode: "NTRCA",
    category: "NTRCA",
    subtitle: "১২তম–১৮তম বেসরকারি শিক্ষক নিবন্ধন (স্কুল, স্কুল-২ ও কলেজ পর্যায়)",
    order: 5,
    papers: [
      { id: "p_ntrca_18_col", title: "18th NTRCA (College Level)", subtitle: "বাংলা, ইংরেজি, সাধারণ গণিত ও সাধারণ জ্ঞান", unitCode: "College", year: "2024", yearNum: 2024, questionCount: 50, durationMin: 45, sourceTag: "১৮তম এনটিআরসিএ", subjectIds: NTRCA_SUBS, examMode: "ARCHIVE" },
      { id: "p_ntrca_18_sch", title: "18th NTRCA (School Level)", subtitle: "স্কুল পর্যায় প্রিলিমিনারি পূর্ণাঙ্গ সেট", unitCode: "School", year: "2024", yearNum: 2024, questionCount: 50, durationMin: 45, sourceTag: "১৮তম এনটিআরসিএ", subjectIds: NTRCA_SUBS, examMode: "ARCHIVE" },
      { id: "p_ntrca_17_col", title: "17th NTRCA (College Level)", subtitle: "কলেজ পর্যায় বিগত প্রশ্ন ও ব্যাখ্যা", unitCode: "College", year: "2022", yearNum: 2022, questionCount: 45, durationMin: 40, sourceTag: "১৭তম এনটিআরসিএ", subjectIds: NTRCA_SUBS, examMode: "ARCHIVE" },
      { id: "p_ntrca_17_sch", title: "17th NTRCA (School Level)", subtitle: "স্কুল পর্যায় বিগত প্রশ্ন ও সমাধান", unitCode: "School", year: "2022", yearNum: 2022, questionCount: 45, durationMin: 40, sourceTag: "১৭তম এনটিআরসিএ", subjectIds: NTRCA_SUBS, examMode: "ARCHIVE" },
      { id: "p_ntrca_16", title: "16th NTRCA Preliminary", subtitle: "সমন্বিত ১৬তম শিক্ষক নিবন্ধন আর্কাইভ", unitCode: "16th", year: "2019", yearNum: 2019, questionCount: 40, durationMin: 40, sourceTag: "১৬তম এনটিআরসিএ", subjectIds: NTRCA_SUBS, examMode: "ARCHIVE" },
      { id: "p_ntrca_15", title: "15th NTRCA Preliminary", subtitle: "১৫তম নিবন্ধন প্রিলিমিনারি সেট", unitCode: "15th", year: "2019", yearNum: 2019, questionCount: 40, durationMin: 40, sourceTag: "১৫তম এনটিআরসিএ", subjectIds: NTRCA_SUBS, examMode: "ARCHIVE" },
      { id: "p_ntrca_14", title: "14th NTRCA Preliminary", subtitle: "১৪তম শিক্ষক নিবন্ধন বিগত প্রশ্ন", unitCode: "14th", year: "2017", yearNum: 2017, questionCount: 35, durationMin: 35, sourceTag: "১৪তম এনটিআরসিএ", subjectIds: NTRCA_SUBS, examMode: "ARCHIVE" },
      { id: "p_ntrca_ped", title: "NTRCA Pedagogy & Education Policy", subtitle: "জাতীয় শিক্ষানীতি, ব্লুমস ট্যাক্সোনমি ও শিখন তত্ত্ব", unitCode: "Pedagogy", year: "2025", questionCount: 30, durationMin: 25, sourceTag: "NTRCA Pedagogy", subjectIds: ["sub_ped"], topicIds: ["top_ped_edu"] },
    ],
  },

  // ── 4. ১১তম গ্রেড ও ১১–২০তম গ্রেড ─────────────────────────────────────────
  {
    id: "qb_grade11",
    parentId: null,
    slug: "grade-11-20-question-bank",
    name: "১১তম গ্রেড ও ১১–২০তম গ্রেড",
    shortCode: "G11-20",
    category: "GRADE_11_20",
    subtitle: "অডিটর, উপ-সহকারী প্রকৌশলী, SI, খাদ্য পরিদর্শক, সাব-রেজিস্ট্রার ও মন্ত্রণালয় নিয়োগ",
    order: 6,
    papers: [
      { id: "p_g11_auditor_24", title: "Auditor (CGDF / CAG) ১১তম গ্রেড", subtitle: "হিসাববিজ্ঞান, অডিটিং, সংবিধান, বাংলা ও গণিত", unitCode: "Auditor", year: "2024", yearNum: 2024, questionCount: 50, durationMin: 45, sourceTag: "অডিটর নিয়োগ (১১তম গ্রেড)", subjectIds: GRADE11_SUBS, examMode: "ARCHIVE" },
      { id: "p_g11_si_24", title: "Sub-Inspector (SI) নিয়োগ", subtitle: "সাধারণ জ্ঞান, বাংলা, ইংরেজি, গণিত, দণ্ডবিধি ও মানসিক দক্ষতা", unitCode: "SI", year: "2024", yearNum: 2024, questionCount: 50, durationMin: 50, sourceTag: "সাব-ইন্সপেক্টর (SI) নিয়োগ", subjectIds: ["sub_ped", "sub_bd", "sub_bn", "sub_en", "sub_math", "sub_mental"], examMode: "ARCHIVE" },
      { id: "p_g11_food_23", title: "Food Inspector (খাদ্য পরিদর্শক)", subtitle: "খাদ্য অধিদপ্তর ১১তম গ্রেড নিয়োগ পরীক্ষা", unitCode: "Food", year: "2023", yearNum: 2023, questionCount: 45, durationMin: 45, sourceTag: "খাদ্য পরিদর্শক (১১তম গ্রেড)", subjectIds: GRADE11_SUBS, examMode: "ARCHIVE" },
      { id: "p_g11_sae_24", title: "উপ-সহকারী প্রকৌশলী (১১তম গ্রেড)", subtitle: "পদার্থবিজ্ঞান, গণিত, ICT, বাংলা, ইংরেজি ও সাধারণ জ্ঞান", unitCode: "SAE", year: "2024", yearNum: 2024, questionCount: 45, durationMin: 45, sourceTag: "উপ-সহকারী প্রকৌশলী (১১তম গ্রেড)", subjectIds: ["sub_phys", "sub_math", "sub_econ", "sub_bn", "sub_en", "sub_bd"], examMode: "ARCHIVE" },
      { id: "p_g11_office_24", title: "মন্ত্রণালয় ও অধিদপ্তর (১১–১৬তম গ্রেড)", subtitle: "সরকারি চাকরি বিধি, সচিবালয় নির্দেশমালা ও অফিস প্রশাসন", unitCode: "Ministry", year: "2024", yearNum: 2024, questionCount: 45, durationMin: 45, sourceTag: "১১তম গ্রেড নিয়োগ", subjectIds: GRADE11_SUBS, examMode: "ARCHIVE" },
      { id: "p_g11_comp_24", title: "কম্পিউটার অপারেটর / ডাটা এন্ট্রি", subtitle: "হার্ডওয়্যার, সফটওয়্যার, নেটওয়ার্কিং, বাংলা ও ইংরেজি", unitCode: "Computer", year: "2024", yearNum: 2024, questionCount: 40, durationMin: 40, sourceTag: "১১তম গ্রেড কম্পিউটার অপারেটর", subjectIds: ["sub_econ", "sub_bn", "sub_en", "sub_math"], topicIds: ["top_ict_hw", "top_ict_net", "top_bn_phon", "top_en_gram", "top_math_pct"] },
    ],
  },
  {
    id: "qb_grade11_sub",
    parentId: "qb_grade11",
    slug: "grade-11-law-admin-special",
    name: "১১তম গ্রেড আইন ও অফিস প্রশাসন স্পেশাল",
    shortCode: "G11-LAW",
    category: "GRADE_11_20",
    subtitle: "সার্ভিস রুলস, দাপ্তরিক পত্র, দণ্ডবিধি ও অডিট প্র্যাকটিস",
    order: 7,
    papers: [
      { id: "p_g11_bsr", title: "সরকারি চাকরি আইন, BSR ও দাপ্তরিক পত্র", subtitle: "নোট, স্মারক, প্রজ্ঞাপন, পরিপত্র ও ছুটি বিধিমালা", unitCode: "BSR", year: "2025", questionCount: 40, durationMin: 35, sourceTag: "Grade 11 Law", subjectIds: ["sub_ped"], topicIds: ["top_ped_admin"] },
      { id: "p_g11_audit", title: "অডিট ও CAG অনুচ্ছেদ ১২৭–১২৮ স্পেশাল", subtitle: "হিসাব সমীকরণ, রেওয়ামিল ও সরকারি নিরীক্ষা", unitCode: "Audit", year: "2025", questionCount: 30, durationMin: 30, sourceTag: "Grade 11 Audit", subjectIds: ["sub_ped", "sub_bd"], topicIds: ["top_ped_acc", "top_const"] },
    ],
  },

  // ── 5. Primary Teacher ────────────────────────────────────────────────────
  {
    id: "qb_primary",
    parentId: null,
    slug: "primary-govt-job",
    name: "Primary Teacher & ATEO",
    shortCode: "PRI",
    category: "PRIMARY",
    subtitle: "সরকারি প্রাথমিক বিদ্যালয় সহকারী শিক্ষক (২০১৮–২০২৪ সকল ধাপ)",
    order: 8,
    papers: [
      { id: "p_pri_24_1", title: "Primary Teacher 2024 (Phase 1)", subtitle: "বাংলা, ইংরেজি, গণিত ও সাধারণ জ্ঞান", unitCode: "Phase-1", year: "2024", yearNum: 2024, questionCount: 45, durationMin: 40, sourceTag: "প্রাথমিক শিক্ষক নিয়োগ ২০২৪", subjectIds: PRIMARY_SUBS, examMode: "ARCHIVE" },
      { id: "p_pri_24_2", title: "Primary Teacher 2024 (Phase 2)", subtitle: "দ্বিতীয় ধাপ প্রিলিমিনারি সলভড সেট", unitCode: "Phase-2", year: "2024", yearNum: 2024, questionCount: 45, durationMin: 40, sourceTag: "প্রাথমিক শিক্ষক নিয়োগ ২০২৪", subjectIds: PRIMARY_SUBS, examMode: "ARCHIVE" },
      { id: "p_pri_24_3", title: "Primary Teacher 2024 (Phase 3)", subtitle: "তৃতীয় ধাপ (ঢাকা ও চট্টগ্রাম বিভাগ)", unitCode: "Phase-3", year: "2024", yearNum: 2024, questionCount: 45, durationMin: 40, sourceTag: "প্রাথমিক শিক্ষক নিয়োগ ২০২৪", subjectIds: PRIMARY_SUBS, examMode: "ARCHIVE" },
      { id: "p_pri_22", title: "Primary Teacher 2022", subtitle: "বিগত বছরের হাই-ইয়েল্ড প্রশ্নপত্র", unitCode: "2022", year: "2022", yearNum: 2022, questionCount: 40, durationMin: 35, sourceTag: "প্রাথমিক শিক্ষক ২০২২", subjectIds: PRIMARY_SUBS, examMode: "ARCHIVE" },
      { id: "p_ateo_23", title: "ATEO (সহকারী উপজেলা শিক্ষা অফিসার)", subtitle: "প্রাথমিক শিক্ষানীতি, প্রশাসন ও সাধারণ বিষয়", unitCode: "ATEO", year: "2023", yearNum: 2023, questionCount: 40, durationMin: 40, sourceTag: "ATEO", subjectIds: PRIMARY_SUBS, examMode: "ARCHIVE" },
    ],
  },

  // ── 6. PSC Non-Cadre & Ministry ───────────────────────────────────────────
  {
    id: "qb_noncadre",
    parentId: null,
    slug: "psc-non-cadre-ministry",
    name: "PSC Non-Cadre & Ministries",
    shortCode: "NON-C",
    category: "NON_CADRE",
    subtitle: "পিএসসি নন-ক্যাডার, দুদক, NSI, বাংলাদেশ রেলওয়ে ও স্বায়ত্তশাসিত প্রতিষ্ঠান",
    order: 9,
    papers: [
      { id: "p_nc_acc_24", title: "দুদক সহকারী পরিচালক (AD)", subtitle: "দুদক আইন, সুশাসন, অর্থনীতি ও সাধারণ জ্ঞান", unitCode: "ACC", year: "2024", yearNum: 2024, questionCount: 45, durationMin: 45, sourceTag: "দুদক নিয়োগ", subjectIds: ["sub_ethics", "sub_bd", "sub_intl", "sub_econ", "sub_en"], examMode: "ARCHIVE" },
      { id: "p_nc_nsi_24", title: "NSI Assistant Director", subtitle: "ভূ-রাজনীতি, আন্তর্জাতিক সংস্থা, সংবিধান ও ইংরেজি", unitCode: "NSI", year: "2024", yearNum: 2024, questionCount: 45, durationMin: 45, sourceTag: "NSI নিয়োগ", subjectIds: ["sub_intl", "sub_bd", "sub_en", "sub_math", "sub_econ"], examMode: "ARCHIVE" },
      { id: "p_nc_rail_23", title: "বাংলাদেশ রেলওয়ে সহকারী স্টেশন মাস্টার", subtitle: "বাংলা, ইংরেজি, গণিত ও বাংলাদেশ বিষয়াবলি", unitCode: "Railway", year: "2023", yearNum: 2023, questionCount: 40, durationMin: 40, sourceTag: "বাংলাদেশ রেলওয়ে", subjectIds: ["sub_bn", "sub_en", "sub_math", "sub_bd"], examMode: "ARCHIVE" },
      { id: "p_nc_psc_24", title: "PSC Non-Cadre 9th-10th Grade", subtitle: "সমন্বিত নন-ক্যাডার প্রিলিমিনারি সেট", unitCode: "PSC-NC", year: "2024", yearNum: 2024, questionCount: 50, durationMin: 45, sourceTag: "পিএসসি নন-ক্যাডার", subjectIds: BCS_ALL_SUBS, examMode: "ARCHIVE" },
    ],
  },

  // ── 7. University Admission ───────────────────────────────────────────────
  {
    id: "qb_du",
    parentId: null,
    slug: "university-admission-bank",
    name: "University Admission (DU / GST)",
    shortCode: "ADM",
    category: "ADMISSION",
    subtitle: "ঢাকা বিশ্ববিদ্যালয় ক, খ, গ ইউনিট ও GST গুচ্ছ ভর্তি প্রশ্নব্যাংক",
    order: 10,
    papers: [
      { id: "p_du_a_24", title: "DU Unit A (Science) 2024-25", subtitle: "পদার্থবিজ্ঞান, রসায়ন, জীববিজ্ঞান ও গণিত", unitCode: "DU-A", year: "2024-25", yearNum: 2024, questionCount: 45, durationMin: 45, sourceTag: "ঢাবি 'ক' ইউনিট", subjectIds: SCI_SUBS, examMode: "ARCHIVE" },
      { id: "p_du_b_24", title: "DU Unit B (Arts & Law) 2024-25", subtitle: "বাংলা, ইংরেজি ও সাধারণ জ্ঞান", unitCode: "DU-B", year: "2024-25", yearNum: 2024, questionCount: 45, durationMin: 45, sourceTag: "ঢাবি 'খ' ইউনিট", subjectIds: ARTS_SUBS, examMode: "ARCHIVE" },
      { id: "p_du_b_23", title: "DU Unit B (Arts & Law) 2023-24", subtitle: "কলা, আইন ও সামাজিক বিজ্ঞান অনুষদ", unitCode: "DU-B", year: "2023-24", yearNum: 2023, questionCount: 40, durationMin: 40, sourceTag: "ঢাবি 'খ' ইউনিট", subjectIds: ARTS_SUBS, examMode: "ARCHIVE" },
      { id: "p_du_c_24", title: "DU Unit C (Business) 2024-25", subtitle: "হিসাববিজ্ঞান, ব্যাংকিং, ইংরেজি ও বাংলা", unitCode: "DU-C", year: "2024-25", yearNum: 2024, questionCount: 40, durationMin: 40, sourceTag: "ঢাবি 'গ' ইউনিট", subjectIds: ["sub_ped", "sub_econ", "sub_en", "sub_bn"], examMode: "ARCHIVE" },
      { id: "p_gst_24", title: "GST Cluster Admission 2024", subtitle: "গুচ্ছ সমন্বিত বিজ্ঞান ও মানবিক মডেল সেট", unitCode: "GST", year: "2024", yearNum: 2024, questionCount: 45, durationMin: 45, sourceTag: "GST গুচ্ছ", subjectIds: [...SCI_SUBS, "sub_en", "sub_bn"], examMode: "ARCHIVE" },
    ],
  },

  // ── 8. Medical & Dental ───────────────────────────────────────────────────
  {
    id: "qb_medical",
    parentId: null,
    slug: "medical-dental-bank",
    name: "Medical & Dental (MBBS/BDS)",
    shortCode: "MED",
    category: "MEDICAL",
    subtitle: "মেডিকেল ও ডেন্টাল ভর্তি পরীক্ষার বিগত বছরের প্রশ্ন ও ব্যাখ্যা",
    order: 11,
    papers: [
      { id: "p_med_24", title: "MBBS Medical Admission 2024-25", subtitle: "জীববিজ্ঞান, রসায়ন, পদার্থবিজ্ঞান, ইংরেজি ও GK", unitCode: "MBBS", year: "2024-25", yearNum: 2024, questionCount: 45, durationMin: 45, sourceTag: "মেডিকেল ভর্তি", subjectIds: ["sub_bio", "sub_chem", "sub_phys", "sub_en", "sub_sci"], examMode: "ARCHIVE" },
      { id: "p_med_23", title: "MBBS Medical Admission 2023-24", subtitle: "হাই-ইয়েল্ড মেডিকেল প্রিলিমিনারি সেট", unitCode: "MBBS", year: "2023-24", yearNum: 2023, questionCount: 45, durationMin: 45, sourceTag: "মেডিকেল ভর্তি", subjectIds: ["sub_bio", "sub_chem", "sub_phys", "sub_en", "sub_sci"], examMode: "ARCHIVE" },
      { id: "p_bds_24", title: "BDS Dental Admission 2024-25", subtitle: "ডেন্টাল ভর্তি পরীক্ষা প্রশ্ন সমাধান", unitCode: "BDS", year: "2024-25", yearNum: 2024, questionCount: 40, durationMin: 40, sourceTag: "ডেন্টাল ভর্তি", subjectIds: ["sub_bio", "sub_chem", "sub_phys", "sub_en"], examMode: "ARCHIVE" },
      { id: "p_bds_23", title: "BDS Dental Admission 2023-24", subtitle: "কোষ, মানবদেহ, জৈব রসায়ন ও আলো", unitCode: "BDS", year: "2023-24", yearNum: 2023, questionCount: 40, durationMin: 40, sourceTag: "ডেন্টাল ভর্তি", subjectIds: ["sub_bio", "sub_chem", "sub_phys"], examMode: "ARCHIVE" },
    ],
  },

  // ── 9. Engineering & HSC ──────────────────────────────────────────────────
  {
    id: "qb_eng",
    parentId: null,
    slug: "engineering-admission-bank",
    name: "Engineering (BUET / CKRUET)",
    shortCode: "ENG",
    category: "ENGINEERING",
    subtitle: "পদার্থবিজ্ঞান, রসায়ন, গণিত ও ICT প্রিলিমিনারি প্রশ্নব্যাংক",
    order: 12,
    papers: [
      { id: "p_buet_24", title: "BUET Preliminary 2024", subtitle: "পদার্থবিজ্ঞান, রসায়ন ও উচ্চতর গণিত", unitCode: "BUET", year: "2024", yearNum: 2024, questionCount: 40, durationMin: 45, sourceTag: "BUET প্রিলিমিনারি", subjectIds: ["sub_phys", "sub_chem", "sub_math"], examMode: "ARCHIVE" },
      { id: "p_ckruet_24", title: "CKRUET Combined 2024", subtitle: "CUET, KUET ও RUET সমন্বিত প্র্যাকটিস সেট", unitCode: "CKRUET", year: "2024", yearNum: 2024, questionCount: 40, durationMin: 45, sourceTag: "CKRUET", subjectIds: ["sub_phys", "sub_chem", "sub_math", "sub_en"], examMode: "ARCHIVE" },
    ],
  },
  {
    id: "qb_hsc",
    parentId: null,
    slug: "hsc-academic-bank",
    name: "HSC & Academic Board Prep",
    shortCode: "HSC",
    category: "HSC_ACADEMIC",
    subtitle: "HSC ICT, বাংলা, ইংরেজি, পদার্থ, রসায়ন ও জীববিজ্ঞান বোর্ড MCQ",
    order: 13,
    papers: [
      { id: "p_hsc_ict", title: "HSC ICT Board Special", subtitle: "সংখ্যা পদ্ধতি, লজিক গেট, নেটওয়ার্কিং ও ডাটাবেজ", unitCode: "ICT", year: "2024", questionCount: 35, durationMin: 30, sourceTag: "HSC ICT বোর্ড", subjectIds: ["sub_econ"], topicIds: ["top_ict_hw", "top_ict_net"] },
      { id: "p_hsc_sci", title: "HSC Physics, Chem & Bio MCQ", subtitle: "বিজ্ঞান বিভাগের অধ্যায়ভিত্তিক মডেল টেস্ট", unitCode: "Science", year: "2024", questionCount: 40, durationMin: 35, sourceTag: "HSC Science", subjectIds: ["sub_phys", "sub_chem", "sub_bio"] },
      { id: "p_hsc_bn_en", title: "HSC বাংলা ও English বোর্ড", subtitle: "ব্যাকরণ, সাহিত্য ও ইংরেজি ২য় পত্র", unitCode: "BN-EN", year: "2024", questionCount: 40, durationMin: 35, sourceTag: "HSC Board", subjectIds: ["sub_bn", "sub_en"] },
    ],
  },
]

export const LIVE_AND_ROUTINE_EXAMS: BlueprintScheduledExam[] = [
  // LIVE Right Now (visible immediately in Live Exams & Dashboard status bar!)
  {
    id: "exam_bcs_47_live",
    title: "৪৭তম বিসিএস ফ্রি লাইভ মডেল টেস্ট — পূর্ণাঙ্গ সিলেবাস",
    slug: "47th-bcs-live-model-test-01",
    categoryCode: "BCS",
    targetTrack: "BCS",
    type: "LIVE_MODEL_TEST",
    window: "LIVE",
    offsetStartHours: -3,
    offsetEndHours: 24,
    durationMin: 45,
    questionCount: 50,
    negativeMarkCenti: 50,
    difficulty: 2,
    subjectIds: BCS_ALL_SUBS,
    batchLabel: "Batch 47-A",
  },
  {
    id: "exam_g11_live",
    title: "১১তম গ্রেড ও অডিটর লাইভ মডেল টেস্ট — আইন, হিসাব ও GK",
    slug: "grade-11-auditor-live-test-01",
    categoryCode: "GRADE_11_20",
    targetTrack: "GENERAL",
    type: "LIVE_MODEL_TEST",
    window: "LIVE",
    offsetStartHours: -2,
    offsetEndHours: 20,
    durationMin: 40,
    questionCount: 45,
    negativeMarkCenti: 25,
    difficulty: 2,
    subjectIds: GRADE11_SUBS,
    batchLabel: "G11-2026",
  },
  {
    id: "exam_bank_live",
    title: "সমন্বিত ব্যাংক অফিসার ও বাংলাদেশ ব্যাংক AD লাইভ টেস্ট",
    slug: "combined-bank-live-model-test-01",
    categoryCode: "BANK",
    targetTrack: "BANK",
    type: "LIVE_MODEL_TEST",
    window: "LIVE",
    offsetStartHours: -1,
    offsetEndHours: 18,
    durationMin: 45,
    questionCount: 45,
    negativeMarkCenti: 25,
    difficulty: 3,
    subjectIds: BANK_SUBS,
    batchLabel: "BB-AD-01",
  },
  {
    id: "exam_ntrca_live",
    title: "১৯তম NTRCA শিক্ষক নিবন্ধন লাইভ প্রস্তুতি টেস্ট",
    slug: "19th-ntrca-live-prep-test-01",
    categoryCode: "NTRCA",
    targetTrack: "NTRCA",
    type: "LIVE_MODEL_TEST",
    window: "LIVE",
    offsetStartHours: -2,
    offsetEndHours: 36,
    durationMin: 40,
    questionCount: 40,
    negativeMarkCenti: 25,
    difficulty: 2,
    subjectIds: NTRCA_SUBS,
    batchLabel: "NTRCA-19",
  },
  {
    id: "exam_bhit_drama_live",
    title: "ভিত্তিমূল বাংলা নাটক স্পেশাল — নবান্ন, মরক্কোর জাদুকর ও সেনাপতি",
    slug: "bhittimul-bangla-drama-special-01",
    categoryCode: "BCS",
    targetTrack: "BCS",
    type: "LIVE_MODEL_TEST",
    window: "LIVE",
    offsetStartHours: -4,
    offsetEndHours: 48,
    durationMin: 20,
    questionCount: 25,
    negativeMarkCenti: 25,
    difficulty: 2,
    subjectIds: ["sub_bn"],
    videoLessonId: "vid_bhit_nabanna",
    requireVideoBeforeExam: false,
    minVideoWatchPercent: 70,
    batchLabel: "Drama-01",
  },

  // SCHEDULED Upcoming Routine Exams
  {
    id: "exam_sched_bcs_wk",
    title: "সাপ্তাহিক বিসিএস সাবজেক্ট টেস্ট — সংবিধান ও মুক্তিযুদ্ধ",
    slug: "weekly-bcs-constitution-liberation",
    categoryCode: "BCS",
    targetTrack: "BCS",
    type: "LIVE_MODEL_TEST",
    window: "SCHEDULED",
    offsetStartHours: 24,
    offsetEndHours: 48,
    durationMin: 30,
    questionCount: 35,
    negativeMarkCenti: 50,
    difficulty: 2,
    subjectIds: ["sub_bd"],
    topicIds: ["top_const", "top_lib"],
    batchLabel: "WK-BCS-02",
  },
  {
    id: "exam_sched_pri_wk",
    title: "প্রাথমিক শিক্ষক নিয়োগ ফ্রি লাইভ মডেল টেস্ট ২০২৬",
    slug: "primary-teacher-live-routine-2026",
    categoryCode: "PRIMARY",
    targetTrack: "PRIMARY",
    type: "LIVE_MODEL_TEST",
    window: "SCHEDULED",
    offsetStartHours: 36,
    offsetEndHours: 60,
    durationMin: 35,
    questionCount: 40,
    negativeMarkCenti: 25,
    difficulty: 1,
    subjectIds: PRIMARY_SUBS,
    batchLabel: "PRI-2026",
  },
  {
    id: "exam_sched_g11_si",
    title: "সাব-ইন্সপেক্টর (SI) ও ১১তম গ্রেড স্পেশাল রুটিন টেস্ট",
    slug: "si-grade11-routine-test",
    categoryCode: "GRADE_11_20",
    targetTrack: "GENERAL",
    type: "LIVE_MODEL_TEST",
    window: "SCHEDULED",
    offsetStartHours: 48,
    offsetEndHours: 72,
    durationMin: 40,
    questionCount: 40,
    negativeMarkCenti: 25,
    difficulty: 2,
    subjectIds: ["sub_ped", "sub_bd", "sub_mental", "sub_en", "sub_math"],
    batchLabel: "SI-G11",
  },
  {
    id: "exam_sched_bank_math",
    title: "ব্যাংক ম্যাথ ও মুদ্রানীতি স্পিড চ্যালেঞ্জ",
    slug: "bank-math-monetary-speed-challenge",
    categoryCode: "BANK",
    targetTrack: "BANK",
    type: "LIVE_MODEL_TEST",
    window: "SCHEDULED",
    offsetStartHours: 72,
    offsetEndHours: 96,
    durationMin: 35,
    questionCount: 35,
    negativeMarkCenti: 25,
    difficulty: 3,
    subjectIds: ["sub_math", "sub_econ"],
    batchLabel: "BANK-M",
  },
  {
    id: "exam_sched_med_bio",
    title: "মেডিকেল ভর্তি জীববিজ্ঞান ও রসায়ন মডেল টেস্ট",
    slug: "medical-bio-chem-routine-test",
    categoryCode: "MEDICAL",
    targetTrack: "GENERAL",
    type: "LIVE_MODEL_TEST",
    window: "SCHEDULED",
    offsetStartHours: 96,
    offsetEndHours: 120,
    durationMin: 35,
    questionCount: 40,
    negativeMarkCenti: 25,
    difficulty: 3,
    subjectIds: ["sub_bio", "sub_chem"],
    batchLabel: "MED-01",
  },

  // PUBLISHED Daily Practice & Micro Drills
  {
    id: "exam_prac_daily_mix",
    title: "দৈনিক মিশ্র অনুশীলন সেট (সকল পরীক্ষা)",
    slug: "daily-mixed-practice-set",
    categoryCode: "GENERAL",
    targetTrack: "GENERAL",
    type: "PRACTICE",
    window: "PUBLISHED",
    durationMin: 20,
    questionCount: 25,
    negativeMarkCenti: 25,
    difficulty: 2,
    subjectIds: BCS_ALL_SUBS,
  },
  {
    id: "exam_prac_en_sprint",
    title: "English Grammar & Vocabulary Sprint",
    slug: "english-grammar-vocab-sprint",
    categoryCode: "BCS",
    targetTrack: "BCS",
    type: "MICRO_DRILL",
    window: "PUBLISHED",
    durationMin: 15,
    questionCount: 25,
    negativeMarkCenti: 25,
    difficulty: 2,
    subjectIds: ["sub_en", "sub_en_lit"],
  },
  {
    id: "exam_prac_math_sprint",
    title: "গণিত ও মানসিক দক্ষতা শর্টকাট ড্রিল",
    slug: "math-mental-shortcut-drill",
    categoryCode: "BANK",
    targetTrack: "BANK",
    type: "MICRO_DRILL",
    window: "PUBLISHED",
    durationMin: 20,
    questionCount: 25,
    negativeMarkCenti: 25,
    difficulty: 2,
    subjectIds: ["sub_math", "sub_mental"],
  },
  {
    id: "exam_prac_g11_law",
    title: "১১তম গ্রেড আইন, BSR ও অফিস প্রশাসন প্র্যাকটিস",
    slug: "grade11-law-bsr-practice",
    categoryCode: "GRADE_11_20",
    targetTrack: "GENERAL",
    type: "PRACTICE",
    window: "PUBLISHED",
    durationMin: 20,
    questionCount: 30,
    negativeMarkCenti: 25,
    difficulty: 2,
    subjectIds: ["sub_ped"],
    topicIds: ["top_ped_admin", "top_ped_acc"],
  },
  {
    id: "exam_prac_ict",
    title: "ICT, বাইনারি রূপান্তর ও নেটওয়ার্কিং ড্রিল",
    slug: "ict-binary-networking-drill",
    categoryCode: "HSC_ACADEMIC",
    targetTrack: "GENERAL",
    type: "MICRO_DRILL",
    window: "PUBLISHED",
    durationMin: 20,
    questionCount: 25,
    negativeMarkCenti: 0,
    difficulty: 2,
    subjectIds: ["sub_econ"],
    topicIds: ["top_ict_hw", "top_ict_net"],
  },
]
