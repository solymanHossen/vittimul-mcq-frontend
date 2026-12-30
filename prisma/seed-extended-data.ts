import { prisma } from "../lib/server/prisma"
import { hashPassword } from "../lib/server/crypto"
import type { SeedQuestionInput } from "./seed-bangla-data"
import type {
  ContentStatus,
  ExamType,
  ExamVisibility,
  TargetTrack,
  UserRole,
} from "../lib/generated/prisma/client"

export interface SeedStaffUser {
  email: string
  phone: string
  name: string
  role: UserRole
  targetTrack: TargetTrack
  defaultPassword: string
  envPasswordKey: string
  contributorPoints: number
  streakDays: number
}

export const EXTENDED_STAFF_USERS: SeedStaffUser[] = [
  {
    email: "teacher@vittimul.com",
    phone: "+8801700000003",
    name: "Prof. Rafiqul Islam",
    role: "TEACHER",
    targetTrack: "BCS",
    defaultPassword: "Teacher123!",
    envPasswordKey: "SEED_TEACHER_PASSWORD",
    contributorPoints: 520,
    streakDays: 19,
  },
  {
    email: "moderator@vittimul.com",
    phone: "+8801700000004",
    name: "Nusrat Jahan (Moderator)",
    role: "MODERATOR",
    targetTrack: "BANK",
    defaultPassword: "Moderator123!",
    envPasswordKey: "SEED_MODERATOR_PASSWORD",
    contributorPoints: 410,
    streakDays: 14,
  },
  {
    email: "superadmin@vittimul.com",
    phone: "+8801700000005",
    name: "Super Administrator",
    role: "SUPER_ADMIN",
    targetTrack: "BCS",
    defaultPassword: "SuperAdmin123!",
    envPasswordKey: "SEED_SUPERADMIN_PASSWORD",
    contributorPoints: 650,
    streakDays: 30,
  },
]

export const EXTENDED_BANGLA_QUESTIONS: SeedQuestionInput[] = [
  {
    id: "q_bn_ext_01",
    topicId: "top_const",
    statement: "বাংলাদেশের সংবিধানের কোন অনুচ্ছেদে 'মৌলিক অধিকার বলবৎকরণ' (রিট এখতিয়ার) বর্ণিত হয়েছে?",
    explanation: "সংবিধানের ৪৪ নং অনুচ্ছেদে মৌলিক অধিকার বলবৎকরণের অধিকার দেওয়া হয়েছে এবং ১০২ নং অনুচ্ছেদে হাইকোর্ট বিভাগের রিট এখতিয়ার বর্ণিত আছে।",
    difficulty: 2,
    examSourceNames: ["৪৬তম বিসিএস", "৪৩তম বিসিএস"],
    options: [
      { optionKey: "A", label: "অনুচ্ছেদ ৩২", isCorrect: false, order: 1 },
      { optionKey: "B", label: "অনুচ্ছেদ ৪৪", isCorrect: true, order: 2 },
      { optionKey: "C", label: "অনুচ্ছেদ ৭০", isCorrect: false, order: 3 },
      { optionKey: "D", label: "অনুচ্ছেদ ১১৮", isCorrect: false, order: 4 },
    ],
  },
  {
    id: "q_bn_ext_02",
    topicId: "top_const",
    statement: "বাংলাদেশের সংবিধানের কোন অনুচ্ছেদ অনুযায়ী নির্বাচন কমিশন গঠিত হয়?",
    explanation: "সংবিধানের ১১৮ নং অনুচ্ছেদে প্রধান নির্বাচন কমিশনার ও অন্যান্য নির্বাচন কমিশনার নিয়ে নির্বাচন কমিশন গঠনের বিধান রয়েছে।",
    difficulty: 1,
    examSourceNames: ["৪৫তম বিসিএস", "প্রাথমিক শিক্ষক নিয়োগ ২০২৪"],
    options: [
      { optionKey: "A", label: "অনুচ্ছেদ ১১৭", isCorrect: false, order: 1 },
      { optionKey: "B", label: "অনুচ্ছেদ ১১৮", isCorrect: true, order: 2 },
      { optionKey: "C", label: "অনুচ্ছেদ ১২৭", isCorrect: false, order: 3 },
      { optionKey: "D", label: "অনুচ্ছেদ ১৩৭", isCorrect: false, order: 4 },
    ],
  },
  {
    id: "q_bn_ext_03",
    topicId: "top_lib",
    statement: "মুজিবনগর সরকার কবে গঠিত হয় এবং কবে শপথ গ্রহণ করে?",
    explanation: "১৯৭১ সালের ১০ এপ্রিল মুজিবনগর সরকার (অস্থায়ী বাংলাদেশ সরকার) গঠিত হয় এবং ১৭ এপ্রিল মেহেরপুরের বৈদ্যনাথতলায় শপথ গ্রহণ করে।",
    difficulty: 1,
    examSourceNames: ["৪৪তম বিসিএস", "১৮তম এনটিআরসিএ"],
    options: [
      { optionKey: "A", label: "গঠিত ১০ এপ্রিল ১৯৭১, শপথ ১৭ এপ্রিল ১৯৭১", isCorrect: true, order: 1 },
      { optionKey: "B", label: "গঠিত ২৬ মার্চ ১৯৭১, শপথ ১০ এপ্রিল ১৯৭১", isCorrect: false, order: 2 },
      { optionKey: "C", label: "গঠিত ৭ মার্চ ১৯৭১, শপথ ১৭ এপ্রিল ১৯৭১", isCorrect: false, order: 3 },
      { optionKey: "D", label: "গঠিত ১৭ এপ্রিল ১৯৭১, শপথ ২৬ এপ্রিল ১৯৭১", isCorrect: false, order: 4 },
    ],
  },
  {
    id: "q_bn_ext_04",
    topicId: "top_lib",
    statement: "১৯৭১ সালের মুক্তিযুদ্ধে বীরশ্রেষ্ঠ খেতাবপ্রাপ্ত মোট মুক্তিযোদ্ধার সংখ্যা কতজন?",
    explanation: "মুক্তিযুদ্ধে সর্বোচ্চ বীরত্বসূচক খেতাব 'বীরশ্রেষ্ঠ' লাভ করেন ৭ জন মুক্তিযোদ্ধা। এছাড়া বীর উত্তম ৬৮ জন (সংশোধিত), বীর বিক্রম ১৭৫ জন এবং বীর প্রতীক ৪২৬ জন।",
    difficulty: 1,
    examSourceNames: ["প্রাথমিক শিক্ষক নিয়োগ ২০২৪", "৪৩তম বিসিএস"],
    options: [
      { optionKey: "A", label: "৫ জন", isCorrect: false, order: 1 },
      { optionKey: "B", label: "৭ জন", isCorrect: true, order: 2 },
      { optionKey: "C", label: "৯ জন", isCorrect: false, order: 3 },
      { optionKey: "D", label: "১১ জন", isCorrect: false, order: 4 },
    ],
  },
  {
    id: "q_bn_ext_05",
    topicId: "top_bn_gram",
    statement: "'নীলকণ্ঠ' শব্দটি কোন সমাসের উদাহরণ?",
    explanation: "'নীল কণ্ঠ যার' = নীলকণ্ঠ (মহাদেব/পাখি)। পূর্বপদ বা পরপদ কোনোটির অর্থ প্রাধান্য না পেয়ে তৃতীয় অর্থ প্রকাশ করায় এটি বহুব্রীহি সমাস।",
    difficulty: 2,
    confusionGroupId: "cg_bn_shondhi_shomash",
    examSourceNames: ["৪৬তম বিসিএস", "ঢাবি 'খ' ইউনিট ২০২৪"],
    options: [
      { optionKey: "A", label: "কর্মধারয় সমাস", isCorrect: false, order: 1 },
      { optionKey: "B", label: "তৎপুরুষ সমাস", isCorrect: false, order: 2 },
      { optionKey: "C", label: "অব্যয়ীভাব সমাস", isCorrect: false, order: 3 },
      { optionKey: "D", label: "বহুব্রীহি সমাস", isCorrect: true, order: 4 },
    ],
  },
  {
    id: "q_bn_ext_06",
    topicId: "top_bn_gram",
    statement: "'সন্ধি' শব্দের সঠিক সন্ধি বিচ্ছেদ কোনটি?",
    explanation: "সম্ + ধি = সন্ধি। ব্যঞ্জনসন্ধির নিয়ম অনুযায়ী ম্-এর পর স্পর্শধ্বনি থাকলে ম্ স্থানে ঐ বর্গের নাসিক্য ধ্বনি (ন্) হয়।",
    difficulty: 2,
    examSourceNames: ["৪৫তম বিসিএস", "প্রাথমিক শিক্ষক নিয়োগ ২০২৪"],
    options: [
      { optionKey: "A", label: "সন্ + ধি", isCorrect: false, order: 1 },
      { optionKey: "B", label: "সম্ + ধি", isCorrect: true, order: 2 },
      { optionKey: "C", label: "সং + ধি", isCorrect: false, order: 3 },
      { optionKey: "D", label: "সৎ + ধি", isCorrect: false, order: 4 },
    ],
  },
  {
    id: "q_bn_ext_07",
    topicId: "top_bn_lit",
    statement: "'লালসালু' উপন্যাসটি কোন লেখকের অমর সৃষ্টি?",
    explanation: "সৈয়দ ওয়ালীউল্লাহ ১৯৪৮ সালে 'লালসালু' উপন্যাসটি রচনা করেন। গ্রামীণ সমাজে ধর্মব্যবসায়ী মজিদের চরিত্রের মাধ্যমে কুসংস্কার ও শোষণের চিত্র ফুটে উঠেছে।",
    difficulty: 1,
    examSourceNames: ["৪৪তম বিসিএস", "১৮তম এনটিআরসিএ"],
    options: [
      { optionKey: "A", label: "শওকত ওসমান", isCorrect: false, order: 1 },
      { optionKey: "B", label: "সৈয়দ ওয়ালীউল্লাহ", isCorrect: true, order: 2 },
      { optionKey: "C", label: "আখতারুজ্জামান ইলিয়াস", isCorrect: false, order: 3 },
      { optionKey: "D", label: "মানিক বন্দ্যোপাধ্যায়", isCorrect: false, order: 4 },
    ],
  },
  {
    id: "q_bn_ext_08",
    topicId: "top_bn_lit",
    statement: "কাজী নজরুল ইসলামের প্রথম প্রকাশিত কাব্যগ্রন্থ কোনটি?",
    explanation: "'অগ্নিবীণা' (১৯২২) কাজী নজরুল ইসলামের প্রথম প্রকাশিত কাব্যগ্রন্থ। এর প্রথম কবিতা 'প্রলয়োল্লাস' এবং বিখ্যাত কবিতা 'বিদ্রোহী'।",
    difficulty: 1,
    examSourceNames: ["৪৫তম বিসিএস", "ঢাবি 'খ' ইউনিট ২০২৪"],
    options: [
      { optionKey: "A", label: "বিষের বাঁশী", isCorrect: false, order: 1 },
      { optionKey: "B", label: "অগ্নিবীণা", isCorrect: true, order: 2 },
      { optionKey: "C", label: "সঞ্চিতা", isCorrect: false, order: 3 },
      { optionKey: "D", label: "সাম্যবাদী", isCorrect: false, order: 4 },
    ],
  },
  {
    id: "q_bn_ext_09",
    topicId: "top_en_gram",
    statement: "Choose the correct sentence using the Third Conditional:",
    explanation: "Third Conditional follows: If + Past Perfect (had + V3), subject + would have + V3. 'Had I known' is the inverted form of 'If I had known'.",
    difficulty: 2,
    examSourceNames: ["৪৬তম বিসিএস", "বাংলাদেশ ব্যাংক AD ২০২৪"],
    options: [
      { optionKey: "A", label: "Had I known the answer, I would tell you.", isCorrect: false, order: 1 },
      { optionKey: "B", label: "Had I known the answer, I would have told you.", isCorrect: true, order: 2 },
      { optionKey: "C", label: "If I would know the answer, I had told you.", isCorrect: false, order: 3 },
      { optionKey: "D", label: "If I knew the answer, I would have told you.", isCorrect: false, order: 4 },
    ],
  },
  {
    id: "q_bn_ext_10",
    topicId: "top_en_gram",
    statement: "She prefers reading books ___ watching television. Choose the correct preposition.",
    explanation: "'Prefer + gerund/noun + to + gerund/noun' is the correct grammatical pattern (never 'than').",
    difficulty: 1,
    examSourceNames: ["৪৫তম বিসিএস", "বাংলাদেশ ব্যাংক AD ২০২৪"],
    options: [
      { optionKey: "A", label: "than", isCorrect: false, order: 1 },
      { optionKey: "B", label: "over", isCorrect: false, order: 2 },
      { optionKey: "C", label: "to", isCorrect: true, order: 3 },
      { optionKey: "D", label: "from", isCorrect: false, order: 4 },
    ],
  },
  {
    id: "q_bn_ext_11",
    topicId: "top_en_vocab",
    statement: "What does the idiom 'To spill the beans' mean?",
    explanation: "'Spill the beans' means to accidentally or prematurely reveal a secret or confidential information.",
    difficulty: 1,
    examSourceNames: ["৪৪তম বিসিএস", "প্রাথমিক শিক্ষক নিয়োগ ২০২৪"],
    options: [
      { optionKey: "A", label: "To waste food", isCorrect: false, order: 1 },
      { optionKey: "B", label: "To reveal a secret", isCorrect: true, order: 2 },
      { optionKey: "C", label: "To cook carefully", isCorrect: false, order: 3 },
      { optionKey: "D", label: "To leave early", isCorrect: false, order: 4 },
    ],
  },
  {
    id: "q_bn_ext_12",
    topicId: "top_en_vocab",
    statement: "One who knows everything is called —",
    explanation: "Omniscient = সর্বজ্ঞ (all-knowing). Omnipotent = সর্বশক্তিমান (all-powerful), Omnipresent = সর্বব্যাপী (present everywhere).",
    difficulty: 2,
    examSourceNames: ["বাংলাদেশ ব্যাংক AD ২০২৪", "ঢাবি 'খ' ইউনিট ২০২৪"],
    options: [
      { optionKey: "A", label: "Omnipotent", isCorrect: false, order: 1 },
      { optionKey: "B", label: "Omnipresent", isCorrect: false, order: 2 },
      { optionKey: "C", label: "Omniscient", isCorrect: true, order: 3 },
      { optionKey: "D", label: "Optimist", isCorrect: false, order: 4 },
    ],
  },
  {
    id: "q_bn_ext_13",
    topicId: "top_math_pct",
    statement: "একটি পরীক্ষায় ৭০% পরীক্ষার্থী ইংরেজিতে, ৮০% গণিতে এবং ৬৫% উভয় বিষয়ে পাস করেছে। কত শতাংশ পরীক্ষার্থী উভয় বিষয়ে ফেল করেছে?",
    explanation: "ন্যূনতম এক বিষয়ে পাস = ৭০% + ৮০% − ৬৫% = ৮৫%। সুতরাং উভয় বিষয়ে ফেল = ১০০% − ৮৫% = ১৫%।",
    difficulty: 2,
    examSourceNames: ["৪৬তম বিসিএস", "বাংলাদেশ ব্যাংক AD ২০২৪"],
    options: [
      { optionKey: "A", label: "১০%", isCorrect: false, order: 1 },
      { optionKey: "B", label: "১২%", isCorrect: false, order: 2 },
      { optionKey: "C", label: "১৫%", isCorrect: true, order: 3 },
      { optionKey: "D", label: "২০%", isCorrect: false, order: 4 },
    ],
  },
  {
    id: "q_bn_ext_14",
    topicId: "top_math_alg",
    statement: "একটি সমান্তর ধারার ১ম পদ ৩ এবং সাধারণ অন্তর ৪ হলে, ধারাটির ১০ম পদ কত?",
    explanation: "n-তম পদ = a + (n − 1)d = 3 + (10 − 1)×4 = 3 + 36 = ৩৯।",
    difficulty: 1,
    examSourceNames: ["৪৫তম বিসিএস", "১৮তম এনটিআরসিএ"],
    options: [
      { optionKey: "A", label: "৩৫", isCorrect: false, order: 1 },
      { optionKey: "B", label: "৩৯", isCorrect: true, order: 2 },
      { optionKey: "C", label: "৪১", isCorrect: false, order: 3 },
      { optionKey: "D", label: "৪৩", isCorrect: false, order: 4 },
    ],
  },
  {
    id: "q_bn_ext_15",
    topicId: "top_bank_mon",
    statement: "কেন্দ্রীয় ব্যাংক বাণিজ্যিক ব্যাংকগুলোকে স্বল্পমেয়াদে যে সুদের হারে ঋণ দেয়, তাকে কী বলে?",
    explanation: "রেপো রেট (Repo Rate / Repurchase Agreement Rate) হলো সেই হার যাতে বাংলাদেশ ব্যাংক বাণিজ্যিক ব্যাংকগুলোকে স্বল্পমেয়াদি তারল্য ধার দেয়। মুদ্রাস্ফীতি নিয়ন্ত্রণে রেপো রেট বাড়ানো হয়।",
    difficulty: 2,
    examSourceNames: ["বাংলাদেশ ব্যাংক AD ২০২৪", "সমন্বিত ৯ ব্যাংক ২০২৪"],
    options: [
      { optionKey: "A", label: "রেপো রেট (Repo Rate)", isCorrect: true, order: 1 },
      { optionKey: "B", label: "রিভার্স রেপো রেট (Reverse Repo)", isCorrect: false, order: 2 },
      { optionKey: "C", label: "কল মানি রেট (Call Money Rate)", isCorrect: false, order: 3 },
      { optionKey: "D", label: "এসএলআর (SLR)", isCorrect: false, order: 4 },
    ],
  },
  {
    id: "q_bn_ext_16",
    topicId: "top_bank_mon",
    statement: "ব্যাংকিং খাতে 'CRR' এর পূর্ণরূপ কী?",
    explanation: "CRR = Cash Reserve Ratio। প্রতিটি তফসিলি ব্যাংককে তার মোট আমানতের একটি নির্দিষ্ট অংশ নগদ আকারে কেন্দ্রীয় ব্যাংকে জমা রাখতে হয়।",
    difficulty: 1,
    examSourceNames: ["বাংলাদেশ ব্যাংক AD ২০২৪", "সমন্বিত ৯ ব্যাংক ২০২৪"],
    options: [
      { optionKey: "A", label: "Credit Risk Ratio", isCorrect: false, order: 1 },
      { optionKey: "B", label: "Cash Reserve Ratio", isCorrect: true, order: 2 },
      { optionKey: "C", label: "Capital Recovery Rate", isCorrect: false, order: 3 },
      { optionKey: "D", label: "Central Revenue Reserve", isCorrect: false, order: 4 },
    ],
  },
  {
    id: "q_bn_ext_17",
    topicId: "top_ict_net",
    statement: "ডেটাবেজ ট্রানজ্যাকশনের ACID প্রপার্টির মধ্যে 'I' দ্বারা কী বোঝানো হয়?",
    explanation: "ACID = Atomicity, Consistency, Isolation, Durability। Isolation নিশ্চিত করে যে সমসাময়িক (concurrent) একাধিক ট্রানজ্যাকশন পরস্পরের মধ্যবর্তী অবস্থায় হস্তক্ষেপ করবে না।",
    difficulty: 2,
    examSourceNames: ["৪৬তম বিসিএস", "বাংলাদেশ ব্যাংক AD ২০২৪"],
    options: [
      { optionKey: "A", label: "Integrity", isCorrect: false, order: 1 },
      { optionKey: "B", label: "Isolation", isCorrect: true, order: 2 },
      { optionKey: "C", label: "Indexing", isCorrect: false, order: 3 },
      { optionKey: "D", label: "Inheritance", isCorrect: false, order: 4 },
    ],
  },
  {
    id: "q_bn_ext_18",
    topicId: "top_ict_net",
    statement: "HTTPS প্রোটোকলের ডিফল্ট পোর্ট নম্বর কোনটি?",
    explanation: "HTTP ব্যবহার করে পোর্ট 80, আর নিরাপদ TLS/SSL এনক্রিপ্টেড HTTPS ব্যবহার করে ডিফল্ট পোর্ট 443।",
    difficulty: 1,
    examSourceNames: ["৪৫তম বিসিএস", "সমন্বিত ৯ ব্যাংক ২০২৪"],
    options: [
      { optionKey: "A", label: "21", isCorrect: false, order: 1 },
      { optionKey: "B", label: "80", isCorrect: false, order: 2 },
      { optionKey: "C", label: "443", isCorrect: true, order: 3 },
      { optionKey: "D", label: "3306", isCorrect: false, order: 4 },
    ],
  },
  {
    id: "q_bn_ext_19",
    topicId: "top_phys_mech",
    statement: "অভিকর্ষজ ত্বরণ (g) এর মান পৃথিবীর কোথায় সর্বাধিক হয়?",
    explanation: "মেরু অঞ্চলে পৃথিবীর ব্যাসার্ধ সবচেয়ে কম হওয়ায় (g = GM/R²) অভিকর্ষজ ত্বরণ g এর মান সর্বাধিক (প্রায় ৯.৮৩ m/s²) এবং বিষুবীয় অঞ্চলে সর্বনিম্ন।",
    difficulty: 1,
    examSourceNames: ["ঢাবি 'ক' ইউনিট ২০২৪", "মেডিকেল ভর্তি ২০২৪"],
    options: [
      { optionKey: "A", label: "বিষুবীয় অঞ্চলে", isCorrect: false, order: 1 },
      { optionKey: "B", label: "পৃথিবীর কেন্দ্রে", isCorrect: false, order: 2 },
      { optionKey: "C", label: "মেরু অঞ্চলে", isCorrect: true, order: 3 },
      { optionKey: "D", label: "পর্বতের চূড়ায়", isCorrect: false, order: 4 },
    ],
  },
  {
    id: "q_bn_ext_20",
    topicId: "top_phys_elec",
    confusionGroupId: "cg_resistors",
    statement: "৬ ওহম এবং ৩ ওহম মানের দুটি রোধ শ্রেণি (Series) সমবায়ে যুক্ত করলে তুল্য রোধ কত হবে?",
    explanation: "শ্রেণি সমবায়ে তুল্য রোধ R_s = R₁ + R₂ = ৬ + ৩ = ৯ ওহম। (সমান্তরাল সমবায়ে তুল্য রোধ হতো ২ ওহম।)",
    difficulty: 1,
    examSourceNames: ["ঢাবি 'ক' ইউনিট ২০২৪", "জিএসটি গুচ্ছ"],
    options: [
      { optionKey: "A", label: "২ ওহম", explanation: "সমান্তরাল (Parallel) সমবায়ে ২ ওহম হয়।", isCorrect: false, order: 1 },
      { optionKey: "B", label: "৪.৫ ওহম", isCorrect: false, order: 2 },
      { optionKey: "C", label: "৯ ওহম", explanation: "সঠিক — শ্রেণি সমবায়ে R₁ + R₂ = ৯ ওহম।", isCorrect: true, order: 3 },
      { optionKey: "D", label: "১৮ ওহম", isCorrect: false, order: 4 },
    ],
  },
  {
    id: "q_bn_ext_21",
    topicId: "top_chem_bond",
    statement: "0.01 M NaOH (তীব্র ক্ষার) জলীয় দ্রবণের pH মান কত?",
    explanation: "NaOH তীব্র ক্ষার, তাই [OH⁻] = 0.01 M = 10⁻² M ⇒ pOH = 2। সুতরাং pH = 14 − 2 = ১২।",
    difficulty: 2,
    examSourceNames: ["ঢাবি 'ক' ইউনিট ২০২৪", "মেডিকেল ভর্তি ২০২৪"],
    options: [
      { optionKey: "A", label: "২", explanation: "২ হলো pOH এর মান, pH নয়।", isCorrect: false, order: 1 },
      { optionKey: "B", label: "৭", isCorrect: false, order: 2 },
      { optionKey: "C", label: "১২", explanation: "সঠিক — pH = 14 − pOH = 14 − 2 = ১২।", isCorrect: true, order: 3 },
      { optionKey: "D", label: "১৪", isCorrect: false, order: 4 },
    ],
  },
  {
    id: "q_bn_ext_22",
    topicId: "top_chem_org",
    statement: "মিথেন (CH₄) অণুতে কার্বন পরমাণুর সংকরায়ন (Hybridization) কোন ধরনের?",
    explanation: "মিথেন অণুতে কার্বনের ৪টি সিগমা বন্ধন থাকে; তাই এর সংকরায়ন sp³ এবং জ্যামিতিক আকৃতি চতুস্তলকীয় (বন্ধন কোণ ১০৯°২৮′)।",
    difficulty: 1,
    examSourceNames: ["ঢাবি 'ক' ইউনিট ২০২৪", "মেডিকেল ভর্তি ২০২৪"],
    options: [
      { optionKey: "A", label: "sp", isCorrect: false, order: 1 },
      { optionKey: "B", label: "sp²", isCorrect: false, order: 2 },
      { optionKey: "C", label: "sp³", isCorrect: true, order: 3 },
      { optionKey: "D", label: "sp³d", isCorrect: false, order: 4 },
    ],
  },
  {
    id: "q_bn_ext_23",
    topicId: "top_bio_cell",
    statement: "কোষের কোন অঙ্গাণুটিকে 'আত্মঘাতী থলিকা' (Suicidal Bag) বলা হয়?",
    explanation: "লাইসোজোমে থাকা হাইড্রোলাইটিক এনজাইম ক্ষতিগ্রস্ত কোষকে ধ্বংস (Autolysis) করে, তাই একে কোষের আত্মঘাতী থলিকা বলা হয়।",
    difficulty: 1,
    confusionGroupId: "cg_bio_mito_ribo",
    examSourceNames: ["মেডিকেল ভর্তি ২০২৪", "জিএসটি গুচ্ছ"],
    options: [
      { optionKey: "A", label: "লাইসোজোম", isCorrect: true, order: 1 },
      { optionKey: "B", label: "রাইবোজোম", isCorrect: false, order: 2 },
      { optionKey: "C", label: "ক্লোরোপ্লাস্ট", isCorrect: false, order: 3 },
      { optionKey: "D", label: "গলগি বডি", isCorrect: false, order: 4 },
    ],
  },
  {
    id: "q_bn_ext_24",
    topicId: "top_bio_human",
    statement: "মানবদেহের হৃৎপিণ্ডের কোন প্রকোষ্ঠের প্রাচীর সবচেয়ে পুরু?",
    explanation: "বাম নিলয় (Left Ventricle) মহাধমনীর (Aorta) মাধ্যমে সারা দেহে উচ্চ চাপে অক্সিজেনযুক্ত রক্ত পাম্প করে, তাই এর পেশিপ্রাচীর সবচেয়ে পুরু।",
    difficulty: 2,
    examSourceNames: ["মেডিকেল ভর্তি ২০২৪", "ঢাবি 'ক' ইউনিট ২০২৪"],
    options: [
      { optionKey: "A", label: "ডান অলিন্দ", isCorrect: false, order: 1 },
      { optionKey: "B", label: "বাম অলিন্দ", isCorrect: false, order: 2 },
      { optionKey: "C", label: "ডান নিলয়", isCorrect: false, order: 3 },
      { optionKey: "D", label: "বাম নিলয়", isCorrect: true, order: 4 },
    ],
  },
]

export interface ExtendedExamDef {
  id: string
  title: string
  slug: string
  type: ExamType
  targetTrack: TargetTrack
  categoryCode: string
  visibility: ExamVisibility
  status: ContentStatus
  latestVersion: number
  durationMin: number
  marksPerCorrectCenti: number
  negativeMarkCenti: number
  shuffleQuestions: boolean
  shuffleOptions: boolean
  startsAt?: Date
  questionIds: string[]
}

export const EXTENDED_EXAMS: ExtendedExamDef[] = [
  {
    id: "exam_bank_ad_live",
    title: "বাংলাদেশ ব্যাংক AD — লাইভ মডেল টেস্ট #০১",
    slug: "bangladesh-bank-ad-live-01",
    type: "LIVE_MODEL_TEST",
    targetTrack: "BANK",
    categoryCode: "BANK",
    visibility: "PUBLIC",
    status: "PUBLISHED",
    latestVersion: 1,
    durationMin: 25,
    marksPerCorrectCenti: 100,
    negativeMarkCenti: 25,
    shuffleQuestions: true,
    shuffleOptions: true,
    questionIds: [
      "q_bn_ext_15",
      "q_bn_ext_16",
      "q_bn_ext_17",
      "q_bn_ext_18",
      "q_bn_ext_09",
      "q_bn_ext_10",
      "q_bn_ext_12",
      "q_bn_ext_13",
    ],
  },
  {
    id: "exam_primary_practice",
    title: "সরকারি প্রাথমিক সহকারী শিক্ষক — পূর্ণাঙ্গ প্র্যাকটিস সেট",
    slug: "primary-assistant-teacher-practice-01",
    type: "PRACTICE",
    targetTrack: "PRIMARY",
    categoryCode: "PRIMARY",
    visibility: "PUBLIC",
    status: "PUBLISHED",
    latestVersion: 1,
    durationMin: 20,
    marksPerCorrectCenti: 100,
    negativeMarkCenti: 25,
    shuffleQuestions: true,
    shuffleOptions: true,
    questionIds: [
      "q_bn_ext_02",
      "q_bn_ext_04",
      "q_bn_ext_06",
      "q_bn_ext_07",
      "q_bn_ext_08",
      "q_bn_ext_11",
      "q_bn_ext_13",
      "q_bn_ext_14",
    ],
  },
  {
    id: "exam_daily_micro_drill",
    title: "ডেইলি ৫ মিনিট মাইক্রো-ড্রিল: সংবিধান ও বাংলা ব্যাকরণ",
    slug: "daily-micro-drill-constitution-bangla",
    type: "MICRO_DRILL",
    targetTrack: "BCS",
    categoryCode: "BCS",
    visibility: "PUBLIC",
    status: "PUBLISHED",
    latestVersion: 1,
    durationMin: 5,
    marksPerCorrectCenti: 100,
    negativeMarkCenti: 50,
    shuffleQuestions: true,
    shuffleOptions: true,
    questionIds: [
      "q_bn_ext_01",
      "q_bn_ext_02",
      "q_bn_ext_05",
      "q_bn_ext_06",
      "q_bn_real_01",
    ],
  },
]

export interface ExtendedSeedContext {
  studentId: string
  adminId: string
  peerUsers: Map<string, string>
  examRevisionIds: Map<string, string>
  categoryIdByCode: Map<string, string>
}

export async function seedExtendedPlatformData(ctx: ExtendedSeedContext) {
  const { studentId, adminId, peerUsers, examRevisionIds, categoryIdByCode } = ctx

  // 1. Seed Staff Role Accounts (TEACHER, MODERATOR, SUPER_ADMIN)
  const staffIds = new Map<string, string>()
  const isProd = process.env.NODE_ENV === "production"
  for (const staff of EXTENDED_STAFF_USERS) {
    const envPass = process.env[staff.envPasswordKey]?.trim()
    if (isProd && (!envPass || envPass.length < 12)) {
      throw new Error(
        `Refusing to seed ${staff.email} with weak default password in production. Set ${staff.envPasswordKey} (min 12 chars).`
      )
    }
    const rawPassword = envPass || staff.defaultPassword
    const passwordHash = await hashPassword(rawPassword)
    const categoryId = categoryIdByCode.get(staff.targetTrack) ?? null
    const user = await prisma.user.upsert({
      where: { email: staff.email },
      update: {
        name: staff.name,
        phone: staff.phone,
        role: staff.role,
        passwordHash,
        targetTrack: staff.targetTrack,
        categoryId,
        contributorPoints: staff.contributorPoints,
        streakDays: staff.streakDays,
        isActive: true,
        emailVerified: true,
        failedLoginAttempts: 0,
        lockedUntil: null,
      },
      create: {
        email: staff.email,
        phone: staff.phone,
        name: staff.name,
        role: staff.role,
        passwordHash,
        targetTrack: staff.targetTrack,
        categoryId,
        contributorPoints: staff.contributorPoints,
        streakDays: staff.streakDays,
        isActive: true,
        emailVerified: true,
      },
    })
    staffIds.set(staff.email, user.id)
  }

  const teacherId = staffIds.get("teacher@vittimul.com") ?? adminId
  const moderatorId = staffIds.get("moderator@vittimul.com") ?? adminId
  const baizidId = peerUsers.get("baizid@vittimul.com") ?? adminId
  const souravId = peerUsers.get("sourav@vittimul.com") ?? adminId
  const safiId = peerUsers.get("safi@vittimul.com") ?? adminId
  const habibaId = peerUsers.get("habiba@vittimul.com") ?? adminId
  const mahbubId = peerUsers.get("mahbub@vittimul.com") ?? adminId
  const sohagId = peerUsers.get("sohag@vittimul.com") ?? adminId

  // 2. Seed Realistic UserTopicMastery across all 16 topics for Demo Student
  // Mix of strong (>80%), moderate (60-79%), and weak (<55%) topics for Fix-It & Analytics
  const topicMasterySeeds: Array<{
    topicId: string
    totalAnswered: number
    totalCorrect: number
    totalTimeSec: number
    masteryScore: number
  }> = [
    { topicId: "top_const", totalAnswered: 24, totalCorrect: 21, totalTimeSec: 540, masteryScore: 87.5 },
    { topicId: "top_lib", totalAnswered: 18, totalCorrect: 16, totalTimeSec: 390, masteryScore: 88.9 },
    { topicId: "top_bn_gram", totalAnswered: 22, totalCorrect: 11, totalTimeSec: 680, masteryScore: 50.0 },
    { topicId: "top_bn_lit", totalAnswered: 16, totalCorrect: 13, totalTimeSec: 360, masteryScore: 81.3 },
    { topicId: "top_en_gram", totalAnswered: 20, totalCorrect: 10, totalTimeSec: 640, masteryScore: 50.0 },
    { topicId: "top_en_vocab", totalAnswered: 15, totalCorrect: 11, totalTimeSec: 330, masteryScore: 73.3 },
    { topicId: "top_math_pct", totalAnswered: 18, totalCorrect: 9, totalTimeSec: 720, masteryScore: 50.0 },
    { topicId: "top_math_alg", totalAnswered: 14, totalCorrect: 10, totalTimeSec: 490, masteryScore: 71.4 },
    { topicId: "top_bank_mon", totalAnswered: 12, totalCorrect: 6, totalTimeSec: 380, masteryScore: 50.0 },
    { topicId: "top_ict_net", totalAnswered: 16, totalCorrect: 14, totalTimeSec: 320, masteryScore: 87.5 },
    { topicId: "top_phys_mech", totalAnswered: 14, totalCorrect: 10, totalTimeSec: 460, masteryScore: 71.4 },
    { topicId: "top_phys_elec", totalAnswered: 10, totalCorrect: 4, totalTimeSec: 410, masteryScore: 40.0 },
    { topicId: "top_chem_bond", totalAnswered: 15, totalCorrect: 12, totalTimeSec: 390, masteryScore: 80.0 },
    { topicId: "top_chem_org", totalAnswered: 12, totalCorrect: 6, totalTimeSec: 430, masteryScore: 50.0 },
    { topicId: "top_bio_cell", totalAnswered: 18, totalCorrect: 17, totalTimeSec: 340, masteryScore: 94.4 },
    { topicId: "top_bio_human", totalAnswered: 14, totalCorrect: 11, totalTimeSec: 350, masteryScore: 78.6 },
  ]

  for (const tm of topicMasterySeeds) {
    await prisma.userTopicMastery.upsert({
      where: { userId_topicId: { userId: studentId, topicId: tm.topicId } },
      update: {
        totalAnswered: tm.totalAnswered,
        totalCorrect: tm.totalCorrect,
        totalTimeSec: tm.totalTimeSec,
        masteryScore: tm.masteryScore,
      },
      create: {
        userId: studentId,
        topicId: tm.topicId,
        totalAnswered: tm.totalAnswered,
        totalCorrect: tm.totalCorrect,
        totalTimeSec: tm.totalTimeSec,
        masteryScore: tm.masteryScore,
      },
    })
  }

  // 3. Seed Ranked Multi-User Exam Attempts + AttemptQuestions for Live Leaderboards & Analytics
  const leaderboardExamConfigs = [
    {
      examId: "exam_du_science_live",
      entries: [
        { userId: baizidId, correct: 8, wrong: 0, skipped: 0, durationSec: 310, score: 800, noGuess: 800, secondLoss: 0 },
        { userId: safiId, correct: 7, wrong: 1, skipped: 0, durationSec: 345, score: 675, noGuess: 700, secondLoss: 25 },
        { userId: studentId, correct: 6, wrong: 1, skipped: 1, durationSec: 390, score: 575, noGuess: 600, secondLoss: 125 },
        { userId: souravId, correct: 6, wrong: 2, skipped: 0, durationSec: 420, score: 550, noGuess: 600, secondLoss: 50 },
        { userId: habibaId, correct: 5, wrong: 2, skipped: 1, durationSec: 455, score: 450, noGuess: 500, secondLoss: 0 },
      ],
    },
    {
      examId: "exam_bank_ad_live",
      entries: [
        { userId: souravId, correct: 8, wrong: 0, skipped: 0, durationSec: 380, score: 800, noGuess: 800, secondLoss: 0 },
        { userId: baizidId, correct: 7, wrong: 1, skipped: 0, durationSec: 410, score: 675, noGuess: 700, secondLoss: 0 },
        { userId: studentId, correct: 6, wrong: 2, skipped: 0, durationSec: 465, score: 550, noGuess: 600, secondLoss: 125 },
        { userId: mahbubId, correct: 5, wrong: 1, skipped: 2, durationSec: 510, score: 475, noGuess: 500, secondLoss: 25 },
        { userId: sohagId, correct: 5, wrong: 3, skipped: 0, durationSec: 530, score: 425, noGuess: 500, secondLoss: 50 },
      ],
    },
    {
      examId: "exam_medical_live",
      entries: [
        { userId: habibaId, correct: 7, wrong: 1, skipped: 0, durationSec: 295, score: 675, noGuess: 700, secondLoss: 0 },
        { userId: safiId, correct: 7, wrong: 1, skipped: 0, durationSec: 325, score: 675, noGuess: 700, secondLoss: 25 },
        { userId: baizidId, correct: 6, wrong: 1, skipped: 1, durationSec: 350, score: 575, noGuess: 600, secondLoss: 0 },
      ],
    },
  ]

  for (const cfg of leaderboardExamConfigs) {
    const revId = examRevisionIds.get(cfg.examId)
    if (!revId) continue

    const revQuestions = await prisma.examRevisionQuestion.findMany({
      where: { examRevisionId: revId },
      include: { questionRevision: true },
      orderBy: { position: "asc" },
    })

    for (let idx = 0; idx < cfg.entries.length; idx++) {
      const entry = cfg.entries[idx]!
      const startedAt = new Date(Date.now() - (idx + 2) * 3600_000)
      const submittedAt = new Date(startedAt.getTime() + entry.durationSec * 1000)
      const expiresAt = new Date(startedAt.getTime() + 30 * 60_000)

      const attempt = await prisma.examAttempt.upsert({
        where: {
          userId_examId_attemptNumber: {
            userId: entry.userId,
            examId: cfg.examId,
            attemptNumber: 1,
          },
        },
        update: {},
        create: {
          userId: entry.userId,
          examId: cfg.examId,
          examRevisionId: revId,
          attemptNumber: 1,
          isRanked: true,
          status: "SUBMITTED",
          startedAt,
          expiresAt,
          submittedAt,
          durationSec: entry.durationSec,
          totalCorrect: entry.correct,
          totalWrong: entry.wrong,
          totalSkipped: entry.skipped,
          finalScoreCenti: entry.score,
          whatIfNoGuessScoreCenti: entry.noGuess,
          secondThoughtLossCenti: entry.secondLoss,
          tabSwitchCount: 0,
        },
      })

      // Populate full AttemptQuestion breakdown for Demo Student so Review & What-If UI works richly
      if (entry.userId === studentId && revQuestions.length > 0) {
        const existingAqCount = await prisma.attemptQuestion.count({
          where: { attemptId: attempt.id },
        })
        if (existingAqCount === 0) {
          for (let qIdx = 0; qIdx < revQuestions.length; qIdx++) {
            const rq = revQuestions[qIdx]!
            const opts = Array.isArray(rq.questionRevision.options)
              ? (rq.questionRevision.options as Array<{
                  optionKey: string
                  isCorrect: boolean
                }>)
              : []
            const correctOpt = opts.find((o) => o.isCorrect)?.optionKey ?? "A"
            const wrongOpt = opts.find((o) => !o.isCorrect)?.optionKey ?? "B"

            const isCorrectItem = qIdx < entry.correct
            const isWrongItem =
              qIdx >= entry.correct && qIdx < entry.correct + entry.wrong
            const selectedKey = isCorrectItem
              ? correctOpt
              : isWrongItem
                ? wrongOpt
                : null

            // Make the first wrong item a "second-thought loss" (initially selected right, changed to wrong!)
            const isSecondThought = isWrongItem && qIdx === entry.correct
            await prisma.attemptQuestion.create({
              data: {
                attemptId: attempt.id,
                revisionQuestionId: rq.id,
                position: qIdx + 1,
                optionOrder: ["A", "B", "C", "D"],
                selectedOptionKey: selectedKey,
                firstSelectedOptionKey: isSecondThought
                  ? correctOpt
                  : selectedKey,
                confidence: isWrongItem ? "GUESSED" : "SURE",
                isCorrect: selectedKey ? isCorrectItem : null,
                awardedMarksCenti: isCorrectItem ? 100 : isWrongItem ? -25 : 0,
                timeSpentSec: 28 + qIdx * 6,
                changedCount: isSecondThought ? 1 : 0,
              },
            })
          }
        }
      }
    }
  }

  // 4. Seed Extra Friend Challenges with Multiple Participants
  const challengeDefs = [
    {
      inviteCode: "DU2025PRO",
      hostId: safiId,
      examId: "exam_du_science_live",
      participants: [safiId, studentId, baizidId],
    },
    {
      inviteCode: "BANKAD99",
      hostId: souravId,
      examId: "exam_bank_ad_live",
      participants: [souravId, studentId, mahbubId],
    },
  ]

  for (const ch of challengeDefs) {
    const revId = examRevisionIds.get(ch.examId)
    if (!revId) continue
    const created = await prisma.friendChallenge.upsert({
      where: { inviteCode: ch.inviteCode },
      update: {
        status: "OPEN",
        expiresAt: new Date(Date.now() + 7 * 24 * 3600_000),
      },
      create: {
        hostId: ch.hostId,
        examId: ch.examId,
        examRevisionId: revId,
        inviteCode: ch.inviteCode,
        status: "OPEN",
        expiresAt: new Date(Date.now() + 7 * 24 * 3600_000),
      },
    })
    for (const uid of ch.participants) {
      await prisma.challengeParticipant.upsert({
        where: { challengeId_userId: { challengeId: created.id, userId: uid } },
        update: {},
        create: { challengeId: created.id, userId: uid },
      })
    }
  }

  // 5. Seed Extra Question Mnemonics & Votes
  const extraMnemonics = [
    {
      id: "mne_ext_01",
      questionId: "q_bn_ext_15",
      userId: souravId,
      content:
        "রেপো বনাম রিভার্স রেপো: Repo = কেন্দ্রীয় ব্যাংক থেকে বাণিজ্যিক ব্যাংক ঋণ নেয় (তারল্য ঢোকে)। Reverse Repo = কেন্দ্রীয় ব্যাংক অতিরিক্ত টাকা তুলে নেয় (মুদ্রাস্ফীতি কমাতে)।",
      upvotesCount: 44,
    },
    {
      id: "mne_ext_02",
      questionId: "q_bn_real_19",
      userId: baizidId,
      content:
        "OSI ৭ লেয়ার মনে রাখার শর্টকাট (নিচ থেকে উপরে): Please Do Not Throw Sausage Pizza Away (Physical, Data Link, Network, Transport, Session, Presentation, Application)।",
      upvotesCount: 52,
    },
    {
      id: "mne_ext_03",
      questionId: "q_bn_real_24",
      userId: safiId,
      content:
        "তীব্র এসিড (HCl/HNO₃)-এর ঘনমাত্রায় দশমিকের পর যত ঘর, pH ঠিক তত! যেমন 0.001 M ⇒ ৩ ঘর ⇒ pH = 3। আর তীব্র ক্ষারে (NaOH) pH = 14 − (দশমিকের পর ঘর সংখ্যা)!",
      upvotesCount: 36,
    },
  ]

  for (const mn of extraMnemonics) {
    await prisma.questionMnemonic.upsert({
      where: { id: mn.id },
      update: { content: mn.content, status: "PUBLISHED" },
      create: {
        id: mn.id,
        questionId: mn.questionId,
        userId: mn.userId,
        content: mn.content,
        upvotesCount: mn.upvotesCount,
        status: "PUBLISHED",
      },
    })
    await prisma.questionMnemonicVote.upsert({
      where: {
        mnemonicId_userId: { mnemonicId: mn.id, userId: studentId },
      },
      update: {},
      create: { mnemonicId: mn.id, userId: studentId },
    })
  }

  // 6. Seed Diverse Question Reports (PENDING, RESOLVED, REJECTED) for Admin Moderation Queue
  const existingReportCount = await prisma.questionReport.count()
  if (existingReportCount < 3) {
    await prisma.questionReport.createMany({
      data: [
        {
          questionId: "q_bn_real_06",
          reportedById: habibaId,
          reason: "UNCLEAR_EXPLANATION",
          details: "অব্যয়ীভাব সমাসের আরও দুটি উদাহরণ (যেমন: প্রতিদিন, যথারীতি) ব্যাখ্যায় যোগ করলে ভালো হয়।",
          status: "PENDING",
        },
        {
          questionId: "q_bn_ext_15",
          reportedById: studentId,
          resolvedById: moderatorId,
          reason: "OUTDATED_INFO",
          details: "বাংলাদেশ ব্যাংকের সাম্প্রতিক পলিসি রেট (Repo Rate) উল্লেখ করে ব্যাখ্যা আপডেট করার অনুরোধ।",
          status: "RESOLVED",
          resolutionNote: "ব্যাখ্যায় সর্বশেষ মুদ্রানীতির রেপো রেট কনসেপ্ট স্পষ্ট করা হয়েছে।",
          resolvedAt: new Date(Date.now() - 12 * 3600_000),
        },
        {
          questionId: "q_bn_real_22",
          reportedById: mahbubId,
          resolvedById: teacherId,
          reason: "WRONG_ANSWER",
          details: "তুল্য রোধ ৯ ওহম হওয়ার কথা না?",
          status: "REJECTED",
          resolutionNote: "সমান্তরাল সমবায়ে 1/R = 1/6 + 1/3 = 1/2 ⇒ R = 2 ওহম। শ্রেণি সমবায়ে ৯ ওহম হয়। উত্তর সঠিক।",
          resolvedAt: new Date(Date.now() - 24 * 3600_000),
        },
      ],
    })
  }

  // 7. Seed Notifications for Demo Student & Admin
  const existingNotifs = await prisma.notification.count({
    where: { userId: studentId },
  })
  if (existingNotifs === 0) {
    await prisma.notification.createMany({
      data: [
        {
          userId: studentId,
          type: "LIVE_EXAM_REMINDER",
          title: "৪৮তম বিসিএস গ্র্যান্ড লাইভ টেস্ট আগামীকাল!",
          body: "আগামীকালের ৬০ মিনিটের গ্র্যান্ড লাইভ মডেল টেস্টের জন্য আপনার আসন নিশ্চিত হয়েছে। সময়মতো পরীক্ষা রুমে প্রবেশ করুন।",
          data: { examId: "exam_bcs_48_upcoming" },
        },
        {
          userId: studentId,
          type: "CHALLENGE_INVITE",
          title: "Safi Rahman আপনাকে DU Science চ্যালেঞ্জে আমন্ত্রণ জানিয়েছেন",
          body: "ইনভাইট কোড DU2025PRO ব্যবহার করে ঢাবি 'ক' ইউনিট লাইভ চ্যালেঞ্জে অংশ নিন।",
          data: { inviteCode: "DU2025PRO" },
        },
        {
          userId: studentId,
          type: "REPORT_RESOLVED",
          title: "আপনার প্রশ্ন রিপোর্টটি সমাধান হয়েছে",
          body: "বাংলাদেশ ব্যাংক রেপো রেট প্রশ্নের ব্যাখ্যা মডারেটর দ্বারা আপডেট করা হয়েছে। অবদানের জন্য +১০ পয়েন্ট যোগ হয়েছে।",
          data: { questionId: "q_bn_ext_15" },
          readAt: new Date(Date.now() - 6 * 3600_000),
        },
        {
          userId: studentId,
          type: "STREAK_MILESTONE",
          title: "৫ দিনের টানা স্টাডি স্ট্রিক সম্পন্ন!",
          body: "অভিনন্দন! আজকের স্পেসড রিভিউ শেষ করে আপনার ৬ দিনের স্ট্রিক ধরে রাখুন।",
          data: { streakDays: 5 },
          readAt: new Date(Date.now() - 18 * 3600_000),
        },
        {
          userId: adminId,
          type: "MODERATION_QUEUE",
          title: "নতুন প্রশ্ন রিপোর্ট পেন্ডিং আছে",
          body: "মডারেশন কিউতে ২টি নতুন প্রশ্ন রিপোর্ট পর্যালোচনার জন্য অপেক্ষা করছে।",
          data: { pendingCount: 2 },
        },
      ],
    })
  }

  // 8. Seed Study Chat Threads & Messages (1-on-1 & Group)
  const existingThreads = await prisma.chatThread.count({
    where: { ownerId: studentId },
  })
  if (existingThreads === 0) {
    await prisma.chatThread.create({
      data: {
        ownerId: studentId,
        participantName: "Baizid Hossen",
        participantHandle: "@baizid",
        participantBadge: "BCS Top 1%",
        online: true,
        isGroup: false,
        lastMessagePreview: "আজ রাত ১০টায় সংবিধানের অনুচ্ছেদ ১–৪৭ কুইজ ব্যাটল দিবি নাকি?",
        unreadCount: 1,
        messages: {
          create: [
            {
              senderId: baizidId,
              senderName: "Baizid Hossen",
              content: "ভাই, তোর DU Science লাইভ টেস্টে ৫.৭৫ আসছে দেখলাম! Second-thought loss একটু কমালেই টপ ৩-এ থাকবি।",
              createdAt: new Date(Date.now() - 45 * 60_000),
            },
            {
              senderId: studentId,
              senderName: "Demo Aspirant",
              content: "হ্যাঁ ভাই, একটা ঠিক উত্তর পরে চেঞ্জ করে ভুল করে ফেলছি। আজকের Fix-It সেশনে ওগুলো আবার প্র্যাকটিস করব।",
              createdAt: new Date(Date.now() - 32 * 60_000),
            },
            {
              senderId: baizidId,
              senderName: "Baizid Hossen",
              content: "আজ রাত ১০টায় সংবিধানের অনুচ্ছেদ ১–৪৭ কুইজ ব্যাটল দিবি নাকি?",
              createdAt: new Date(Date.now() - 10 * 60_000),
            },
          ],
        },
      },
    })

    await prisma.chatThread.create({
      data: {
        ownerId: studentId,
        participantName: "৪৭তম বিসিএস প্রিলি স্টাডি গ্রুপ",
        participantHandle: "#bcs47-squad",
        participantBadge: "128 members",
        online: true,
        isGroup: true,
        lastMessagePreview: "Sourav: বাংলাদেশ ব্যাংক AD টেস্টের রেপো রেট প্রশ্নটা দারুণ ছিল!",
        unreadCount: 2,
        messages: {
          create: [
            {
              senderId: habibaId,
              senderName: "Umme Habiba",
              content: "সবাইকে শুভ সকাল! আজকের ডেইলি মাইক্রো-ড্রিলে কে কত পেলেন?",
              createdAt: new Date(Date.now() - 120 * 60_000),
            },
            {
              senderId: souravId,
              senderName: "Sourav Sarkar",
              content: "বাংলাদেশ ব্যাংক AD টেস্টের রেপো রেট প্রশ্নটা দারুণ ছিল! শর্টকাটটা কমিউনিটিতে পোস্ট করেছি।",
              createdAt: new Date(Date.now() - 25 * 60_000),
            },
          ],
        },
      },
    })

    await prisma.chatThread.create({
      data: {
        ownerId: studentId,
        participantName: "Prof. Rafiqul Islam",
        participantHandle: "@prof_rafiq",
        participantBadge: "Mentor",
        online: false,
        isGroup: false,
        lastMessagePreview: "প্রতিদিন অন্তত ১৫টি পুরনো ভুল প্রশ্ন FSRS রিভিউ থেকে সলভ করো।",
        unreadCount: 0,
        messages: {
          create: [
            {
              senderId: teacherId,
              senderName: "Prof. Rafiqul Islam",
              content: "প্রতিদিন অন্তত ১৫টি পুরনো ভুল প্রশ্ন FSRS রিভিউ থেকে সলভ করো। এতে নেগেটিভ মার্কিং অর্ধেকে নেমে আসবে।",
              createdAt: new Date(Date.now() - 24 * 3600_000),
            },
          ],
        },
      },
    })
  }

  // 9. Seed Extra Community Posts, Bookmarks & Study Reels
  const postCount = await prisma.communityPost.count()
  if (postCount < 5) {
    const bankPost = await prisma.communityPost.create({
      data: {
        authorId: souravId,
        authorBadge: "Bank AD Finalist",
        content:
          "ব্যাংক জব প্রিলিমিনারির জন্য ৩টি মাস্ট-রিড টপিক:\n১. বাংলাদেশ ব্যাংকের মুদ্রানীতি (Repo, Reverse Repo, CRR, SLR)\n২. Appropriate Prepositions & Idioms (বিগত ১০ বছর)\n৩. OSI Model + SQL ACID + HTTP Status Codes\n\nভিত্তিমূল-এর Bank AD লাইভ মডেল টেস্টে এই টপিকগুলোর দুর্দান্ত কম্বিনেশন আছে।",
        tags: ["bank", "ict", "english"],
      },
    })

    await prisma.communityComment.create({
      data: {
        postId: bankPost.id,
        authorId: studentId,
        content: "খুব কাজের চেকলিস্ট! বুকমার্ক করে রাখলাম।",
      },
    })

    await prisma.communityPostLike.createMany({
      data: [
        { postId: bankPost.id, userId: studentId },
        { postId: bankPost.id, userId: baizidId },
        { postId: bankPost.id, userId: habibaId },
      ],
      skipDuplicates: true,
    })

    await prisma.communityPostBookmark.upsert({
      where: { postId_userId: { postId: bankPost.id, userId: studentId } },
      update: {},
      create: { postId: bankPost.id, userId: studentId },
    })

    await prisma.communityPost.create({
      data: {
        authorId: teacherId,
        authorBadge: "Senior Mentor",
        content:
          "নেগেটিভ মার্কিং এড়ানোর গোল্ডেন রুল: যে প্রশ্নে আপনি ২টি অপশনও বাদ দিতে পারছেন না, সেটি স্কিপ করুন। আমাদের প্ল্যাটফর্মের 'What-If No-Guess Score' রিপোর্ট দেখলেই বুঝতে পারবেন আন্দাজে দাগানো কতটা মার্কস কমিয়ে দেয়।",
        tags: ["strategy", "bcs", "admission"],
      },
    })
  }

  const reelCount = await prisma.studyReel.count()
  if (reelCount < 8) {
    await prisma.studyReel.createMany({
      data: [
        {
          authorId: souravId,
          subject: "ব্যাংকিং ও অর্থনীতি",
          title: "Repo vs Reverse Repo ১৫ সেকেন্ডে",
          tip: "Repo = ব্যাংক টাকা নেয় (বাজারে টাকা বাড়ে)। Reverse Repo = কেন্দ্রীয় ব্যাংক টাকা তুলে নেয় (মুদ্রাস্ফীতি কমে)।",
          durationLabel: "15s read",
          views: 1840,
        },
        {
          authorId: teacherId,
          subject: "English Grammar",
          title: "3rd Conditional ইনভার্সন ট্রিক",
          tip: "'If I had known' = 'Had I known' + would have + V3। বিসিএস ও ব্যাংক পরীক্ষায় প্রায় প্রতি বছর আসে!",
          durationLabel: "20s read",
          views: 1620,
        },
        {
          authorId: safiId,
          subject: "পদার্থবিজ্ঞান",
          title: "সমান্তরাল রোধের শর্টকাট সূত্র",
          tip: "২টি রোধ সমান্তরালে থাকলে Rp = (R1 × R2) / (R1 + R2)। যেমন ৬ ও ৩ ওহম ⇒ (৬×৩)/(৬+৩) = ২ ওহম!",
          durationLabel: "20s read",
          views: 1380,
        },
        {
          authorId: baizidId,
          subject: "আইসিটি",
          title: "গুরুত্বপূর্ণ Port Number চার্ট",
          tip: "FTP = 21, SSH = 22, HTTP = 80, HTTPS = 443, MySQL = 3306। এক নজরে মনে রাখুন!",
          durationLabel: "15s read",
          views: 1510,
        },
      ],
    })
  }

  // 10. Seed Extra AI Tutor Sessions & Battle Matches
  const aiCount = await prisma.aiTutorSession.count({
    where: { userId: studentId },
  })
  if (aiCount < 3) {
    await prisma.aiTutorSession.create({
      data: {
        userId: studentId,
        title: "ক্রমিক শতকরা ও লাভ-ক্ষতি শর্টকাট",
        messages: {
          create: [
            {
              role: "user",
              content: "কোনো পণ্যের দাম ২০% বেড়ে আবার ২০% কমলে লাভ না ক্ষতি হয়?",
            },
            {
              role: "assistant",
              relatedTopic: "শতকরা, লাভ-ক্ষতি ও অনুপাত",
              content:
                "সবসময় **ক্ষতি** হয়!\n\nশর্টকাট সূত্র: `নীট পরিবর্তন = a + b + (ab / 100)`\nএখানে `a = +20`, `b = -20` ⇒ `20 - 20 + (20 × -20)/100 = -4%`।\nঅর্থাৎ মোট **৪% হ্রাস (ক্ষতি)** হবে।",
            },
          ],
        },
      },
    })

    await prisma.aiTutorSession.create({
      data: {
        userId: studentId,
        title: "লাইসোজোম বনাম রাইবোজোম পার্থক্য",
        messages: {
          create: [
            {
              role: "user",
              content: "মেডিকেল ভর্তি পরীক্ষার জন্য লাইসোজোম ও রাইবোজোমের মূল পার্থক্য কী?",
            },
            {
              role: "assistant",
              relatedTopic: "কোষ ও কোষের গঠন (Cell Biology)",
              content:
                "- **লাইসোজোম (Lysosome):** একস্তরী আবরণীযুক্ত; হাইড্রোলাইটিক এনজাইম থাকে; জীবাণু ধ্বংস ও অটোলাইসিস করে (**আত্মঘাতী থলিকা**)।\n- **রাইবোজোম (Ribosome):** আবরণীবিহীন; rRNA ও প্রোটিন দিয়ে গঠিত; প্রোটিন সংশ্লেষণ করে (**প্রোটিন ফ্যাক্টরি**)।",
            },
          ],
        },
      },
    })
  }

  const battleCount = await prisma.battleMatch.count({
    where: { userId: studentId },
  })
  if (battleCount < 5) {
    await prisma.battleMatch.createMany({
      data: [
        {
          userId: studentId,
          opponentName: "Safi Rahman",
          opponentHandle: "@safi",
          subjectName: "জীববিজ্ঞান (Biology)",
          topicName: "কোষ ও কোষের গঠন (Cell Biology)",
          questionCount: 10,
          userScore: 9,
          opponentScore: 8,
          outcome: "WIN",
          xpEarned: 68,
          playedAt: new Date(Date.now() - 48 * 3600_000),
        },
        {
          userId: studentId,
          opponentName: "Umme Habiba",
          opponentHandle: "@habiba",
          subjectName: "English Grammar & Usage",
          topicName: "Clauses, Conditionals & Prepositions",
          questionCount: 10,
          userScore: 7,
          opponentScore: 7,
          outcome: "DRAW",
          xpEarned: 35,
          playedAt: new Date(Date.now() - 72 * 3600_000),
        },
        {
          userId: studentId,
          opponentName: "Mahbub Hasan",
          opponentHandle: "@mahbub",
          subjectName: "ব্যাংকিং, অর্থনীতি ও আইসিটি",
          topicName: "নেটওয়ার্কিং, ডাটাবেজ ও সাইবার নিরাপত্তা",
          questionCount: 10,
          userScore: 8,
          opponentScore: 6,
          outcome: "WIN",
          xpEarned: 62,
          playedAt: new Date(Date.now() - 96 * 3600_000),
        },
      ],
    })
  }

  // 11. Extend DailyLearningActivity to 14 Days for Rich Trend Charts
  const olderWeekBaseline = [5, 9, 11, 7, 13, 10, 14]
  for (let offset = 13; offset >= 7; offset--) {
    const day = new Date()
    day.setUTCHours(0, 0, 0, 0)
    day.setUTCDate(day.getUTCDate() - offset)
    const count = olderWeekBaseline[13 - offset] ?? 8
    await prisma.dailyLearningActivity.upsert({
      where: { userId_day: { userId: studentId, day } },
      update: {},
      create: {
        userId: studentId,
        day,
        studySec: count * 48,
        questionsAnswered: count,
        reviewsCompleted: Math.floor(count / 2),
      },
    })
  }

  // 12. Seed Security AuditLogs & Content AuditEvents for Admin Dashboard
  const auditLogCount = await prisma.auditLog.count()
  if (auditLogCount === 0) {
    await prisma.auditLog.createMany({
      data: [
        {
          action: "AUTH_LOGIN_SUCCESS",
          severity: "INFO",
          actorUserId: adminId,
          actorEmail: "admin@vittimul.com",
          ip: "127.0.0.1",
          userAgent: "Vittimul-Admin-Console/1.0",
          metadata: { role: "ADMIN", source: "seed" },
          timestamp: new Date(Date.now() - 4 * 3600_000),
        },
        {
          action: "EXAM_PUBLISHED",
          severity: "INFO",
          actorUserId: teacherId,
          actorEmail: "teacher@vittimul.com",
          ip: "127.0.0.1",
          userAgent: "Vittimul-Studio/1.0",
          metadata: { examId: "exam_bank_ad_live", version: 1 },
          timestamp: new Date(Date.now() - 3 * 3600_000),
        },
        {
          action: "REPORT_RESOLVED",
          severity: "INFO",
          actorUserId: moderatorId,
          actorEmail: "moderator@vittimul.com",
          ip: "127.0.0.1",
          userAgent: "Vittimul-Moderation/1.0",
          metadata: { questionId: "q_bn_ext_15", status: "RESOLVED" },
          timestamp: new Date(Date.now() - 2 * 3600_000),
        },
        {
          action: "AUTH_LOGIN_FAILED",
          severity: "WARN",
          actorEmail: "unknown@example.com",
          ip: "192.168.1.42",
          userAgent: "Mozilla/5.0",
          metadata: { reason: "INVALID_CREDENTIALS", attempts: 3 },
          timestamp: new Date(Date.now() - 1 * 3600_000),
        },
      ],
    })
  }

  const auditEventCount = await prisma.auditEvent.count()
  if (auditEventCount === 0) {
    await prisma.auditEvent.createMany({
      data: [
        {
          actorId: adminId,
          action: "SEED_INITIALIZED",
          entityType: "System",
          entityId: "vittimul_v2",
          metadata: { questionsAdded: EXTENDED_BANGLA_QUESTIONS.length, examsAdded: EXTENDED_EXAMS.length },
        },
        {
          actorId: teacherId,
          action: "EXAM_REVISION_FROZEN",
          entityType: "Exam",
          entityId: "exam_bank_ad_live",
          metadata: { version: 1, questionCount: 8 },
        },
        {
          actorId: moderatorId,
          action: "QUESTION_REPORT_RESOLVED",
          entityType: "Question",
          entityId: "q_bn_ext_15",
          metadata: { resolution: "RESOLVED" },
        },
      ],
    })
  }
}
