import { computeContentHash } from "../lib/engine/curriculum"

export interface SeedSubjectInput {
  id: string
  name: string
  slug: string
  order: number
}

export interface SeedTopicInput {
  id: string
  subjectId: string
  name: string
  slug: string
  description: string
  order: number
}

export interface SeedQuestionInput {
  id: string
  topicId: string
  statement: string
  explanation: string
  difficulty: number
  confusionGroupId?: string
  videoId?: string
  videoStartSec?: number
  videoEndSec?: number
  isVideoCheckpoint?: boolean
  examSourceNames: string[]
  options: Array<{
    optionKey: "A" | "B" | "C" | "D"
    label: string
    explanation?: string
    isCorrect: boolean
    order: number
  }>
}

export const BANGLA_EXTRA_SUBJECTS: SeedSubjectInput[] = [
  { id: "sub_bd", name: "বাংলাদেশ বিষয়াবলি", slug: "bangladesh-affairs", order: 1 },
  { id: "sub_bn", name: "বাংলা ভাষা ও সাহিত্য", slug: "bangla-literature", order: 2 },
  { id: "sub_en", name: "English Grammar & Usage", slug: "english-grammar", order: 3 },
  { id: "sub_math", name: "গাণিতিক যুক্তি ও দক্ষতা", slug: "mathematics", order: 4 },
  { id: "sub_econ", name: "ব্যাংকিং, অর্থনীতি ও আইসিটি", slug: "banking-economy-ict", order: 5 },
  { id: "sub_phys", name: "পদার্থবিজ্ঞান (Physics)", slug: "physics", order: 6 },
  { id: "sub_chem", name: "রসায়ন (Chemistry)", slug: "chemistry", order: 7 },
  { id: "sub_bio", name: "জীববিজ্ঞান (Biology)", slug: "biology", order: 8 },
]

export const BANGLA_EXTRA_TOPICS: SeedTopicInput[] = [
  {
    id: "top_const",
    subjectId: "sub_bd",
    name: "বাংলাদেশের সংবিধান ও অনুচ্ছেদ",
    slug: "constitution-of-bangladesh",
    description: "মৌলিক অধিকার, অনুচ্ছেদ ৭/৭ক/৭খ, সংসদীয় ব্যবস্থা ও গুরুত্বপূর্ণ সংশোধনীসমূহ।",
    order: 1,
  },
  {
    id: "top_lib",
    subjectId: "sub_bd",
    name: "মুক্তিযুদ্ধ ও ভাষা আন্দোলন",
    slug: "liberation-war-1971",
    description: "১৯৫২ ভাষা আন্দোলন, ৬ দফা দাবি, মুজিবনগর সরকার, ১১টি সেক্টর ও বীরশ্রেষ্ঠগণ।",
    order: 2,
  },
  {
    id: "top_bn_gram",
    subjectId: "sub_bn",
    name: "সন্ধি, সমাস, কারক ও বানান শুদ্ধি",
    slug: "bangla-grammar-core",
    description: "বিসিএস, ঢাবি ও এনটিআরসিএ-তে বারবার আসা বাংলা ব্যাকরণের গুরুত্বপূর্ণ নিয়মাবলি।",
    order: 3,
  },
  {
    id: "top_bn_lit",
    subjectId: "sub_bn",
    name: "বাংলা সাহিত্যের প্রাচীন ও আধুনিক যুগ",
    slug: "bangla-literature-eras",
    description: "চর্যাপদ, রবীন্দ্রনাথ ঠাকুর, কাজী নজরুল ইসলাম, জসীমউদ্‌দীন ও আধুনিক সাহিত্য।",
    order: 4,
  },
  {
    id: "top_en_gram",
    subjectId: "sub_en",
    name: "Clauses, Conditionals & Prepositions",
    slug: "english-clauses-conditionals",
    description: "বিসিএস ও ব্যাংক পরীক্ষায় সর্বোচ্চ পুনরাবৃত্ত Sentence Correction ও Appropriate Prepositions।",
    order: 5,
  },
  {
    id: "top_en_vocab",
    subjectId: "sub_en",
    name: "Idioms, Phrases & One-Word Substitution",
    slug: "english-idioms-substitution",
    description: "ঢাবি, বিসিএস ও ব্যাংক এডি পরীক্ষার গুরুত্বপূর্ণ বাগধারা ও এক কথায় প্রকাশ।",
    order: 6,
  },
  {
    id: "top_math_pct",
    subjectId: "sub_math",
    name: "শতকরা, লাভ-ক্ষতি ও অনুপাত",
    slug: "percentage-profit-loss",
    description: "দ্রুত সমাধানের মানসিক অংক ও শর্টকাট সূত্রসমূহ।",
    order: 7,
  },
  {
    id: "top_math_alg",
    subjectId: "sub_math",
    name: "বীজগণিত, ধারা ও জ্যামিতি",
    slug: "algebra-series-geometry",
    description: "দ্বিঘাত সমীকরণ, সমান্তর-গুণোত্তর ধারা, ত্রিভুজ ও বৃত্তের জ্যামিতিক সূত্র।",
    order: 8,
  },
  {
    id: "top_bank_mon",
    subjectId: "sub_econ",
    name: "মুদ্রানীতি ও কেন্দ্রীয় ব্যাংকিং",
    slug: "monetary-policy-bb",
    description: "রেপো রেট, রিভার্স রেপো, CRR, SLR এবং বাংলাদেশ ব্যাংকের মুদ্রানীতির হাতিয়ার।",
    order: 9,
  },
  {
    id: "top_ict_net",
    subjectId: "sub_econ",
    name: "নেটওয়ার্কিং, ডাটাবেজ ও সাইবার নিরাপত্তা",
    slug: "ict-networking-db",
    description: "OSI মডেল, SQL ACID প্রপার্টি, HTTP স্ট্যাটাস কোড ও ক্রিপ্টোগ্রাফি।",
    order: 10,
  },
  {
    id: "top_phys_mech",
    subjectId: "sub_phys",
    name: "নিউটনের গতিসূত্র, কাজ, ক্ষমতা ও শক্তি",
    slug: "physics-mechanics",
    description: "ভরবেগের সংরক্ষণ, অভিকর্ষ, মহাকর্ষ ও শক্তির রূপান্তর সংক্রান্ত গাণিতিক MCQ।",
    order: 11,
  },
  {
    id: "top_phys_elec",
    subjectId: "sub_phys",
    name: "চল তড়িৎ, চুম্বকত্ব ও আলোকবিজ্ঞান",
    slug: "physics-electricity-optics",
    description: "ওহমের সূত্র, রোধের সমবায়, প্রতিসরণ ও লেন্সের ক্ষমতা।",
    order: 12,
  },
  {
    id: "top_chem_bond",
    subjectId: "sub_chem",
    name: "পর্যায় সারণি, রাসায়নিক বন্ধন ও pH",
    slug: "chemistry-periodic-bonding",
    description: "সংকরায়ন (sp, sp2, sp3), হাইড্রোজেন বন্ধন, অম্ল-ক্ষারক ও বাফার দ্রবণ।",
    order: 13,
  },
  {
    id: "top_chem_org",
    subjectId: "sub_chem",
    name: "জৈব রসায়ন ও কার্যকরী মূলক",
    slug: "chemistry-organic",
    description: "অ্যালকেন, অ্যালকিন, বেনজিন বলয় ও জৈব যৌগের শনাক্তকরণ বিক্রিয়া।",
    order: 14,
  },
  {
    id: "top_bio_cell",
    subjectId: "sub_bio",
    name: "কোষ ও কোষের গঠন (Cell Biology)",
    slug: "biology-cell-structure",
    description: "মাইটোকন্ড্রিয়া, রাইবোজোম, ক্লোরোপ্লাস্ট, DNA প্রতিলিপন ও কোষ বিভাজন।",
    order: 15,
  },
  {
    id: "top_bio_human",
    subjectId: "sub_bio",
    name: "মানব শারীরতত্ত্ব ও রক্ত সংবহন",
    slug: "biology-human-physiology",
    description: "হৃৎপিণ্ড, রক্তকণিকা, এনজাইম, পরিপাক ও স্নায়ুতন্ত্র।",
    order: 16,
  },
]

export const BANGLA_REAL_QUESTIONS: SeedQuestionInput[] = [
  // বাংলাদেশ বিষয়াবলি — সংবিধান ও মুক্তিযুদ্ধ
  {
    id: "q_bn_real_01",
    topicId: "top_const",
    statement: "বাংলাদেশের সংবিধানের কোন অনুচ্ছেদে 'আইনের দৃষ্টিতে সমতা' নিশ্চিত করা হয়েছে?",
    explanation: "সংবিধানের ২৭ নং অনুচ্ছেদে বলা হয়েছে, 'সকল নাগরিক আইনের দৃষ্টিতে সমান এবং আইনের সমান আশ্রয় লাভের অধিকারী।' ২৮ নং অনুচ্ছেদে ধর্ম-বর্ণ-লিঙ্গভেদে বৈষম্য নিষিদ্ধ করা হয়েছে।",
    difficulty: 2,
    examSourceNames: ["৪৬তম বিসিএস", "৪৪তম বিসিএস"],
    options: [
      { optionKey: "A", label: "অনুচ্ছেদ ২৬", isCorrect: false, order: 1 },
      { optionKey: "B", label: "অনুচ্ছেদ ২৭", isCorrect: true, order: 2 },
      { optionKey: "C", label: "অনুচ্ছেদ ২৮", isCorrect: false, order: 3 },
      { optionKey: "D", label: "অনুচ্ছেদ ৩১", isCorrect: false, order: 4 },
    ],
  },
  {
    id: "q_bn_real_02",
    topicId: "top_const",
    statement: "বাংলাদেশের সংবিধান গণপরিষদে গৃহীত হয় কবে এবং কার্যকর হয় কবে?",
    explanation: "১৯৭২ সালের ৪ নভেম্বর গণপরিষদে সংবিধান গৃহীত হয় এবং ১৬ ডিসেম্বর ১৯৭২ থেকে কার্যকর হয়। এজন্য ৪ নভেম্বর 'জাতীয় সংবিধান দিবস' পালিত হয়।",
    difficulty: 1,
    examSourceNames: ["৪৫তম বিসিএস", "১৮তম এনটিআরসিএ"],
    options: [
      { optionKey: "A", label: "গৃহীত ৪ নভেম্বর ১৯৭২, কার্যকর ১৬ ডিসেম্বর ১৯৭২", isCorrect: true, order: 1 },
      { optionKey: "B", label: "গৃহীত ১৬ ডিসেম্বর ১৯৭২, কার্যকর ২৬ মার্চ ১৯৭৩", isCorrect: false, order: 2 },
      { optionKey: "C", label: "গৃহীত ১০ এপ্রিল ১৯৭২, কার্যকর ৪ নভেম্বর ১৯৭২", isCorrect: false, order: 3 },
      { optionKey: "D", label: "গৃহীত ১৭ এপ্রিল ১৯৭২, কার্যকর ১৬ ডিসেম্বর ১৯৭২", isCorrect: false, order: 4 },
    ],
  },
  {
    id: "q_bn_real_03",
    topicId: "top_lib",
    statement: "১৯৭১ সালের মুক্তিযুদ্ধে কোন সেক্টরে কোনো নিয়মিত সেক্টর কমান্ডার ছিলেন না?",
    explanation: "১০ নম্বর সেক্টর ছিল নৌ-কমান্ডোদের নিয়ে গঠিত এবং এটি সরাসরি মুক্তিবাহিনীর প্রধান সেনাপতির অধীনে পরিচালিত হতো; এতে কোনো নির্দিষ্ট সেক্টর কমান্ডার ছিলেন না।",
    difficulty: 2,
    examSourceNames: ["৪৬তম বিসিএস", "ঢাবি 'খ' ইউনিট ২০২৪"],
    options: [
      { optionKey: "A", label: "৮ নম্বর সেক্টর", isCorrect: false, order: 1 },
      { optionKey: "B", label: "৯ নম্বর সেক্টর", isCorrect: false, order: 2 },
      { optionKey: "C", label: "১০ নম্বর সেক্টর", isCorrect: true, order: 3 },
      { optionKey: "D", label: "১১ নম্বর সেক্টর", isCorrect: false, order: 4 },
    ],
  },
  {
    id: "q_bn_real_04",
    topicId: "top_lib",
    statement: "ঐতিহাসিক ছয় দফা দাবি কোথায় এবং কবে আনুষ্ঠানিকভাবে ঘোষণা করা হয়?",
    explanation: "১৯৬৬ সালের ৫-৬ ফেব্রুয়ারি লাহোরে অনুষ্ঠিত বিরোধী দলগুলোর সম্মেলনে বঙ্গবন্ধু শেখ মুজিবুর রহমান বাঙালির মুক্তির সনদ ছয় দফা পেশ করেন।",
    difficulty: 2,
    examSourceNames: ["৪৩তম বিসিএস", "গুচ্ছ 'খ' ইউনিট"],
    options: [
      { optionKey: "A", label: "ঢাকায়, ৭ জুন ১৯৬৬", isCorrect: false, order: 1 },
      { optionKey: "B", label: "লাহোরে, ৫ ফেব্রুয়ারি ১৯৬৬", isCorrect: true, order: 2 },
      { optionKey: "C", label: "করাচিতে, ২৩ মার্চ ১৯৬৬", isCorrect: false, order: 3 },
      { optionKey: "D", label: "চট্টগ্রামে, ২১ ফেব্রুয়ারি ১৯৬৬", isCorrect: false, order: 4 },
    ],
  },

  // বাংলা ভাষা ও সাহিত্য
  {
    id: "q_bn_real_05",
    topicId: "top_bn_gram",
    statement: "'গবেষণা' শব্দের সঠিক সন্ধি বিচ্ছেদ কোনটি?",
    explanation: "নিপাতনে সিদ্ধ স্বরসন্ধির নিয়মে গো + এষণা = গবেষণা। এখানে ও-কারের পর এ-কার এসে 'অব্' আদেশ হয়।",
    difficulty: 2,
    examSourceNames: ["৪৫তম বিসিএস", "ঢাবি 'খ' ইউনিট ২০২৪"],
    options: [
      { optionKey: "A", label: "গব + এষণা", isCorrect: false, order: 1 },
      { optionKey: "B", label: "গো + এষণা", isCorrect: true, order: 2 },
      { optionKey: "C", label: "গৌ + এষণা", isCorrect: false, order: 3 },
      { optionKey: "D", label: "গবে + ষণা", isCorrect: false, order: 4 },
    ],
  },
  {
    id: "q_bn_real_06",
    topicId: "top_bn_gram",
    statement: "'উপকূল' কোন সমাসের উদাহরণ?",
    explanation: "কূলের সমীপে = উপকূল। পূর্বপদে 'উপ' অব্যয় (সামীপ্য অর্থে) প্রধান থাকায় এটি অব্যয়ীভাব সমাস।",
    difficulty: 2,
    examSourceNames: ["৪৪তম বিসিএস", "১৮তম এনটিআরসিএ"],
    options: [
      { optionKey: "A", label: "বহুব্রীহি সমাস", isCorrect: false, order: 1 },
      { optionKey: "B", label: "তৎপুরুষ সমাস", isCorrect: false, order: 2 },
      { optionKey: "C", label: "অব্যয়ীভাব সমাস", isCorrect: true, order: 3 },
      { optionKey: "D", label: "কর্মধারয় সমাস", isCorrect: false, order: 4 },
    ],
  },
  {
    id: "q_bn_real_07",
    topicId: "top_bn_gram",
    statement: "নিচের কোন বানানগুচ্ছটি সম্পূর্ণ শুদ্ধ?",
    explanation: "সঠিক বানান হলো 'মুমূর্ষু' (প্রথম উ-কার হ্রস্ব, দ্বিতীয় ঊ-কার দীর্ঘ, তৃতীয় উ-কার হ্রস্ব) এবং 'পিপীলিকা' (প্রথম ই হ্রস্ব, দ্বিতীয় ঈ দীর্ঘ, তৃতীয় ই হ্রস্ব)।",
    difficulty: 3,
    examSourceNames: ["৪৬তম বিসিএস", "বাংলাদেশ ব্যাংক এডি"],
    options: [
      { optionKey: "A", label: "মুমূর্ষু, পিপীলিকা", isCorrect: true, order: 1 },
      { optionKey: "B", label: "মুমুর্ষু, পিপিলীকা", isCorrect: false, order: 2 },
      { optionKey: "C", label: "মূমুর্ষু, পিপীলিকা", isCorrect: false, order: 3 },
      { optionKey: "D", label: "মুমূর্ষূ, পীপিলিকা", isCorrect: false, order: 4 },
    ],
  },
  {
    id: "q_bn_real_08",
    topicId: "top_bn_lit",
    statement: "বাংলা সাহিত্যের আদি নিদর্শন 'চর্যাপদ' কে এবং কোথা থেকে আবিষ্কার করেন?",
    explanation: "১৯০৭ সালে মহামহোপাধ্যায় হরপ্রসাদ শাস্ত্রী নেপালের রাজদরবারের গ্রন্থাগার থেকে চর্যাপদের পুঁথি আবিষ্কার করেন এবং ১৯১৬ সালে বঙ্গীয় সাহিত্য পরিষদ থেকে প্রকাশ করেন।",
    difficulty: 1,
    examSourceNames: ["৪৫তম বিসিএস", "গুচ্ছ 'খ' ইউনিট"],
    options: [
      { optionKey: "A", label: "সুনীতিকুমার চট্টোপাধ্যায়, কলকাতা", isCorrect: false, order: 1 },
      { optionKey: "B", label: "হরপ্রসাদ শাস্ত্রী, নেপালের রাজদরবার", isCorrect: true, order: 2 },
      { optionKey: "C", label: "মুহম্মদ শহীদুল্লাহ, ঢাকা", isCorrect: false, order: 3 },
      { optionKey: "D", label: "প্রবোধচন্দ্র বাগচী, তিব্বত", isCorrect: false, order: 4 },
    ],
  },
  {
    id: "q_bn_real_09",
    topicId: "top_bn_lit",
    statement: "কাজী নজরুল ইসলামের 'বিদ্রোহী' কবিতা প্রথম কোন পত্রিকায় প্রকাশিত হয়?",
    explanation: "১৯২২ সালের ৬ জানুয়ারি সাপ্তাহিক 'বিজলী' পত্রিকায় বিদ্রোহী কবিতাটি প্রথম প্রকাশিত হয়; পরে এটি 'অগ্নিবীণা' কাব্যগ্রন্থে স্থান পায়।",
    difficulty: 2,
    examSourceNames: ["৪৬তম বিসিএস", "খুলনা বিশ্ববিদ্যালয় 'গ'"],
    options: [
      { optionKey: "A", label: "ধূমকেতু", isCorrect: false, order: 1 },
      { optionKey: "B", label: "সাপ্তাহিক বিজলী", isCorrect: true, order: 2 },
      { optionKey: "C", label: "মোসলেম ভারত", isCorrect: false, order: 3 },
      { optionKey: "D", label: "সবুজপত্র", isCorrect: false, order: 4 },
    ],
  },

  // English Grammar & Vocabulary
  {
    id: "q_bn_real_10",
    topicId: "top_en_gram",
    statement: "No sooner had the bell rung _____ the students rushed out of the hall.",
    explanation: "Correlative conjunction নিয়ম অনুযায়ী 'No sooner had' এর সাথে সবসময় 'than' বসে (whereas 'Hardly/Scarcely had' এর সাথে 'when' বসে)।",
    difficulty: 2,
    examSourceNames: ["৪৬তম বিসিএস", "ঢাবি 'ক' ইউনিট ২০২৪"],
    options: [
      { optionKey: "A", label: "when", isCorrect: false, order: 1 },
      { optionKey: "B", label: "then", isCorrect: false, order: 2 },
      { optionKey: "C", label: "than", isCorrect: true, order: 3 },
      { optionKey: "D", label: "before", isCorrect: false, order: 4 },
    ],
  },
  {
    id: "q_bn_real_11",
    topicId: "top_en_gram",
    statement: "He is devoid _____ common sense. Choose the correct preposition.",
    explanation: "'Devoid of' একটি fixed appropriate preposition যার অর্থ 'বর্জিত বা শূন্য'।",
    difficulty: 1,
    examSourceNames: ["৪৫তম বিসিএস", "মেডিকেল ভর্তি ২০২৪"],
    options: [
      { optionKey: "A", label: "from", isCorrect: false, order: 1 },
      { optionKey: "B", label: "of", isCorrect: true, order: 2 },
      { optionKey: "C", label: "with", isCorrect: false, order: 3 },
      { optionKey: "D", label: "by", isCorrect: false, order: 4 },
    ],
  },
  {
    id: "q_bn_real_12",
    topicId: "top_en_vocab",
    statement: "What does the idiom 'Once in a blue moon' mean?",
    explanation: "'Once in a blue moon' একটি জনপ্রিয় ইংরেজি বাগধারা যার অর্থ কদাচিৎ বা খুব কমই (very rarely)।",
    difficulty: 1,
    examSourceNames: ["৪৪তম বিসিএস", "বাংলাদেশ ব্যাংক এডি"],
    options: [
      { optionKey: "A", label: "Every full moon night", isCorrect: false, order: 1 },
      { optionKey: "B", label: "Very rarely", isCorrect: true, order: 2 },
      { optionKey: "C", label: "Without any warning", isCorrect: false, order: 3 },
      { optionKey: "D", label: "Always on time", isCorrect: false, order: 4 },
    ],
  },
  {
    id: "q_bn_real_13",
    topicId: "top_en_vocab",
    statement: "A person who writes dictionaries is called a _____.",
    explanation: "Lexicographer = অভিধান প্রণেতা (a compiler of dictionaries); Cartographer = মানচিত্র অঙ্কনকারী; Calligrapher = সুন্দর হস্তাক্ষর শিল্পী।",
    difficulty: 2,
    examSourceNames: ["৪৬তম বিসিএস", "BUP FST"],
    options: [
      { optionKey: "A", label: "Cartographer", isCorrect: false, order: 1 },
      { optionKey: "B", label: "Calligrapher", isCorrect: false, order: 2 },
      { optionKey: "C", label: "Lexicographer", isCorrect: true, order: 3 },
      { optionKey: "D", label: "Choreographer", isCorrect: false, order: 4 },
    ],
  },

  // গাণিতিক যুক্তি ও দক্ষতা
  {
    id: "q_bn_real_14",
    topicId: "top_math_pct",
    statement: "চিনির মূল্য ২৫% বৃদ্ধি পাওয়ায় একটি পরিবার চিনি খাওয়া শতকরা কত কমালে খরচ অপরিবর্তিত থাকবে?",
    explanation: "শর্টকাট সূত্র: শতকরা হ্রাস = (R / (100 + R)) × 100 = (25 / 125) × 100 = ২০%।",
    difficulty: 2,
    examSourceNames: ["৪৫তম বিসিএস", "বাংলাদেশ ব্যাংক এডি"],
    options: [
      { optionKey: "A", label: "১৫%", isCorrect: false, order: 1 },
      { optionKey: "B", label: "২০%", isCorrect: true, order: 2 },
      { optionKey: "C", label: "২৫%", isCorrect: false, order: 3 },
      { optionKey: "D", label: "৩০%", isCorrect: false, order: 4 },
    ],
  },
  {
    id: "q_bn_real_15",
    topicId: "top_math_pct",
    statement: "একটি আয়তক্ষেত্রের দৈর্ঘ্য ২০% বৃদ্ধি এবং প্রস্থ ২০% হ্রাস করলে ক্ষেত্রফলের শতকরা কী পরিবর্তন হবে?",
    explanation: "ক্রমিক পরিবর্তনের সূত্র: a + b + (ab/100) = (+20) + (-20) + ((20 × -20)/100) = -৪%। অর্থাৎ ক্ষেত্রফল ৪% হ্রাস পাবে।",
    difficulty: 2,
    examSourceNames: ["৪৬তম বিসিএস", "১৮তম এনটিআরসিএ"],
    options: [
      { optionKey: "A", label: "অপরিবর্তিত থাকবে", isCorrect: false, order: 1 },
      { optionKey: "B", label: "৪% বৃদ্ধি পাবে", isCorrect: false, order: 2 },
      { optionKey: "C", label: "৪% হ্রাস পাবে", isCorrect: true, order: 3 },
      { optionKey: "D", label: "৮% হ্রাস পাবে", isCorrect: false, order: 4 },
    ],
  },
  {
    id: "q_bn_real_16",
    topicId: "top_math_alg",
    statement: "যদি x + 1/x = 4 হয়, তবে x² + 1/x² এর মান কত?",
    explanation: "অনুসিদ্ধান্ত: x² + 1/x² = (x + 1/x)² - 2 = 4² - 2 = 16 - 2 = ১৪।",
    difficulty: 1,
    examSourceNames: ["৪৪তম বিসিএস", "ঢাবি 'ক' ইউনিট ২০২৪"],
    options: [
      { optionKey: "A", label: "১২", isCorrect: false, order: 1 },
      { optionKey: "B", label: "১৪", isCorrect: true, order: 2 },
      { optionKey: "C", label: "১৬", isCorrect: false, order: 3 },
      { optionKey: "D", label: "১৮", isCorrect: false, order: 4 },
    ],
  },
  {
    id: "q_bn_real_17",
    topicId: "top_math_alg",
    statement: "১ + ২ + ৩ + ... + ৫০ ধারাটির যোগফল কত?",
    explanation: "প্রথম n সংখ্যক স্বাভাবিক সংখ্যার যোগফল = n(n + 1)/2 = 50 × 51 / 2 = ১২৭৫।",
    difficulty: 1,
    examSourceNames: ["৪৩তম বিসিএস", "কম্বাইন্ড ৮ ব্যাংক"],
    options: [
      { optionKey: "A", label: "১২২৫", isCorrect: false, order: 1 },
      { optionKey: "B", label: "১২৫০", isCorrect: false, order: 2 },
      { optionKey: "C", label: "১২৭৫", isCorrect: true, order: 3 },
      { optionKey: "D", label: "১৩০০", isCorrect: false, order: 4 },
    ],
  },

  // ব্যাংকিং, অর্থনীতি ও আইসিটি
  {
    id: "q_bn_real_18",
    topicId: "top_bank_mon",
    statement: "মুদ্রাস্ফীতি নিয়ন্ত্রণের জন্য বাংলাদেশ ব্যাংক রেপো রেট (Repo Rate) বাড়ালে বাজারে অর্থের সরবরাহে কী প্রভাব পড়ে?",
    explanation: "রেপো রেট বাড়লে বাণিজ্যিক ব্যাংকগুলোর কেন্দ্রীয় ব্যাংক থেকে ঋণ নেওয়া ব্যয়বহুল হয়; ফলে ঋণের সুদ বাড়ে এবং বাজারে অর্থের প্রবাহ কমে গিয়ে মুদ্রাস্ফীতি নিয়ন্ত্রিত হয়।",
    difficulty: 3,
    examSourceNames: ["বাংলাদেশ ব্যাংক এডি", "কম্বাইন্ড ৮ ব্যাংক"],
    options: [
      { optionKey: "A", label: "অর্থের সরবরাহ কমে এবং মুদ্রাস্ফীতি নিয়ন্ত্রিত হয়", isCorrect: true, order: 1 },
      { optionKey: "B", label: "অর্থের সরবরাহ দ্রুত বৃদ্ধি পায়", isCorrect: false, order: 2 },
      { optionKey: "C", label: "ব্যাংক ঋণের সুদের হার কমে যায়", isCorrect: false, order: 3 },
      { optionKey: "D", label: "বৈদেশিক মুদ্রার রিজার্ভ সরাসরি দ্বিগুণ হয়", isCorrect: false, order: 4 },
    ],
  },
  {
    id: "q_bn_real_19",
    topicId: "top_ict_net",
    statement: "OSI মডেলের কোন স্তরে (Layer) রাউটার (Router) এবং IP অ্যাড্রেসিং কাজ করে?",
    explanation: "OSI মডেলের ৩য় স্তর অর্থাৎ Network Layer-এ IP অ্যাড্রেসিং ও রাউটিং (Router) পরিচালিত হয়। Switch কাজ করে Data Link Layer (Layer 2)-এ।",
    difficulty: 2,
    examSourceNames: ["৪৬তম বিসিএস", "বাংলাদেশ ব্যাংক এডি"],
    options: [
      { optionKey: "A", label: "Data Link Layer (Layer 2)", isCorrect: false, order: 1 },
      { optionKey: "B", label: "Network Layer (Layer 3)", isCorrect: true, order: 2 },
      { optionKey: "C", label: "Transport Layer (Layer 4)", isCorrect: false, order: 3 },
      { optionKey: "D", label: "Session Layer (Layer 5)", isCorrect: false, order: 4 },
    ],
  },

  // পদার্থবিজ্ঞান (Physics — DU Science / GST / Medical)
  {
    id: "q_bn_real_20",
    topicId: "top_phys_mech",
    statement: "নিউটনের গতির কোন সূত্র থেকে বলের পরিমাপ (F = ma) পাওয়া যায়?",
    explanation: "নিউটনের দ্বিতীয় সূত্র অনুযায়ী, বস্তুর ভরবেগের পরিবর্তনের হার প্রযুক্ত বলের সমানুপাতিক (F = Δp/Δt = ma)। প্রথম সূত্র থেকে জড়তা ও বলের গুণগত ধারণা পাওয়া যায়।",
    difficulty: 1,
    examSourceNames: ["ঢাবি 'ক' ইউনিট ২০২৪", "জিএসটি গুচ্ছ"],
    options: [
      { optionKey: "A", label: "প্রথম সূত্র", isCorrect: false, order: 1 },
      { optionKey: "B", label: "দ্বিতীয় সূত্র", isCorrect: true, order: 2 },
      { optionKey: "C", label: "তৃতীয় সূত্র", isCorrect: false, order: 3 },
      { optionKey: "D", label: "মহাকর্ষ সূত্র", isCorrect: false, order: 4 },
    ],
  },
  {
    id: "q_bn_real_21",
    topicId: "top_phys_mech",
    statement: "পৃথিবী পৃষ্ঠে মুক্তিবেগের (Escape Velocity) মান কত?",
    explanation: "মুক্তিবেগ v_e = √(2gR) ≈ ১১.২ কিমি/সেকেন্ড। এই বেগে কোনো বস্তুকে খাড়া উপরের দিকে নিক্ষেপ করলে তা পৃথিবীর আকর্ষণ কাটিয়ে মহাশূন্যে চলে যায়।",
    difficulty: 2,
    examSourceNames: ["ঢাবি 'ক' ইউনিট ২০২৪", "খুলনা বিশ্ববিদ্যালয় 'ক'"],
    options: [
      { optionKey: "A", label: "৭.৯ কিমি/সেকেন্ড", isCorrect: false, order: 1 },
      { optionKey: "B", label: "৯.৮ কিমি/সেকেন্ড", isCorrect: false, order: 2 },
      { optionKey: "C", label: "১১.২ কিমি/সেকেন্ড", isCorrect: true, order: 3 },
      { optionKey: "D", label: "১৪.৫ কিমি/সেকেন্ড", isCorrect: false, order: 4 },
    ],
  },
  {
    id: "q_bn_real_22",
    topicId: "top_phys_elec",
    statement: "৬ ওহম এবং ৩ ওহম মানের দুটি রোধকে সমান্তরাল (Parallel) সমবায়ে যুক্ত করলে তুল্য রোধ কত হবে?",
    explanation: "সমান্তরাল সমবায়ে 1/R_p = 1/6 + 1/3 = 3/6 = 1/2 ⇒ R_p = ২ ওহম।",
    difficulty: 2,
    examSourceNames: ["জিএসটি গুচ্ছ", "মেডিকেল ভর্তি ২০২৪"],
    options: [
      { optionKey: "A", label: "২ ওহম", isCorrect: true, order: 1 },
      { optionKey: "B", label: "৪.৫ ওহম", isCorrect: false, order: 2 },
      { optionKey: "C", label: "৯ ওহম", isCorrect: false, order: 3 },
      { optionKey: "D", label: "১৮ ওহম", isCorrect: false, order: 4 },
    ],
  },
  {
    id: "q_bn_real_23",
    topicId: "top_phys_elec",
    statement: "মরীচিকা (Mirage) সৃষ্টির মূল কারণ আলোর কোন ধর্ম?",
    explanation: "মরুভূমিতে বা গ্রীষ্মের পিচঢালা রাস্তায় বায়ুর বিভিন্ন স্তরের ঘনত্ব ভিন্ন হওয়ায় আলোর পূর্ণ অভ্যন্তরীণ প্রতিফলন (Total Internal Reflection) ঘটে, যা মরীচিকা সৃষ্টি করে।",
    difficulty: 1,
    examSourceNames: ["৪৫তম বিসিএস", "মেডিকেল ভর্তি ২০২৪"],
    options: [
      { optionKey: "A", label: "আলোর ব্যতিচার", isCorrect: false, order: 1 },
      { optionKey: "B", label: "আলোর অপবর্তন", isCorrect: false, order: 2 },
      { optionKey: "C", label: "পূর্ণ অভ্যন্তরীণ প্রতিফলন", isCorrect: true, order: 3 },
      { optionKey: "D", label: "আলোর সমবর্তন", isCorrect: false, order: 4 },
    ],
  },

  // রসায়ন (Chemistry)
  {
    id: "q_bn_real_24",
    topicId: "top_chem_bond",
    statement: "০.০০১ M HCl (হাইড্রোক্লোরিক এসিড) দ্রবণের pH মান কত?",
    explanation: "HCl একটি তীব্র এসিড। [H⁺] = 0.001 M = 10⁻³ M। সুতরাং pH = -log₁₀(10⁻³) = ৩।",
    difficulty: 2,
    examSourceNames: ["ঢাবি 'ক' ইউনিট ২০২৪", "মেডিকেল ভর্তি ২০২৪"],
    options: [
      { optionKey: "A", label: "১", isCorrect: false, order: 1 },
      { optionKey: "B", label: "২", isCorrect: false, order: 2 },
      { optionKey: "C", label: "৩", isCorrect: true, order: 3 },
      { optionKey: "D", label: "১১", isCorrect: false, order: 4 },
    ],
  },
  {
    id: "q_bn_real_25",
    topicId: "top_chem_bond",
    statement: "পানি (H₂O) অণুতে অক্সিজেন পরমাণুর সংকরায়ন (Hybridization) এবং বন্ধন কোণ কত?",
    explanation: "H₂O অণুতে অক্সিজেন sp³ সংকরিত হয়, কিন্তু ২ জোড়া মুক্তজোড় (lone pair) ইলেকট্রনের বিকর্ষণের কারণে বন্ধন কোণ ১০৯.৫° থেকে কমে ১০৪.৫° হয়।",
    difficulty: 2,
    examSourceNames: ["ঢাবি 'ক' ইউনিট ২০২৪", "জিএসটি গুচ্ছ"],
    options: [
      { optionKey: "A", label: "sp² এবং ১২০°", isCorrect: false, order: 1 },
      { optionKey: "B", label: "sp³ এবং ১০৯.৫°", isCorrect: false, order: 2 },
      { optionKey: "C", label: "sp³ এবং ১০৪.৫°", isCorrect: true, order: 3 },
      { optionKey: "D", label: "sp এবং ১৮০°", isCorrect: false, order: 4 },
    ],
  },
  {
    id: "q_bn_real_26",
    topicId: "top_chem_org",
    statement: "অ্যালডিহাইড (-CHO) এবং কিটোন (-CO-) পার্থক্য করতে কোন বিকারক ব্যবহার করা হয়?",
    explanation: "টলেন বিকারক (অ্যামোনিয়াক্যাল সিলভার নাইট্রেট) অ্যালডিহাইডের সাথে বিক্রিয়া করে সিলভার দর্পণ (Silver Mirror) সৃষ্টি করে, কিন্তু কিটোন এই পরীক্ষা দেয় না।",
    difficulty: 3,
    examSourceNames: ["মেডিকেল ভর্তি ২০২৪", "খুলনা বিশ্ববিদ্যালয় 'ক'"],
    options: [
      { optionKey: "A", label: "টলেন বিকারক (Tollen's Reagent)", isCorrect: true, order: 1 },
      { optionKey: "B", label: "লুকাস বিকারক", isCorrect: false, order: 2 },
      { optionKey: "C", label: "গ্রিগনার্ড বিকারক", isCorrect: false, order: 3 },
      { optionKey: "D", label: "নেসলার বিকারক", isCorrect: false, order: 4 },
    ],
  },

  // জীববিজ্ঞান (Biology — Medical / DU / KU)
  {
    id: "q_bn_real_27",
    topicId: "top_bio_cell",
    statement: "কোষের কোন অঙ্গাণুটিকে 'কোষের শক্তিঘর' (Powerhouse of the Cell) বলা হয়?",
    explanation: "মাইটোকন্ড্রিয়াতে ক্রেবস চক্র ও ইলেকট্রন ট্রান্সপোর্ট চেইনের মাধ্যমে সর্বাধিক ATP (শক্তি) উৎপন্ন হয়, তাই একে কোষের শক্তিঘর বলা হয়।",
    difficulty: 1,
    examSourceNames: ["মেডিকেল ভর্তি ২০২৪", "ঢাবি 'ক' ইউনিট ২০২৪", "৪৫তম বিসিএস"],
    options: [
      { optionKey: "A", label: "নিউক্লিয়াস (Nucleus)", isCorrect: false, order: 1 },
      { optionKey: "B", label: "মাইটোকন্ড্রিয়া (Mitochondria)", isCorrect: true, order: 2 },
      { optionKey: "C", label: "রাইবোজোম (Ribosome)", isCorrect: false, order: 3 },
      { optionKey: "D", label: "গলগি বডি (Golgi Body)", isCorrect: false, order: 4 },
    ],
  },
  {
    id: "q_bn_real_28",
    topicId: "top_bio_cell",
    statement: "কোষে প্রোটিন সংশ্লেষণের (Protein Synthesis) কারখানা হিসেবে কোন অঙ্গাণু কাজ করে?",
    explanation: "রাইবোজোম mRNA এর কোডন পাঠ করে অ্যামিনো এসিড যুক্ত করে প্রোটিন তৈরি করে (Translation); এজন্য একে প্রোটিন ফ্যাক্টরি বলা হয়।",
    difficulty: 1,
    examSourceNames: ["মেডিকেল ভর্তি ২০২৪", "জিএসটি গুচ্ছ"],
    options: [
      { optionKey: "A", label: "লাইসোজোম", isCorrect: false, order: 1 },
      { optionKey: "B", label: "রাইবোজোম", isCorrect: true, order: 2 },
      { optionKey: "C", label: "সেন্ট্রিওল", isCorrect: false, order: 3 },
      { optionKey: "D", label: "পারঅক্সিজোম", isCorrect: false, order: 4 },
    ],
  },
  {
    id: "q_bn_real_29",
    topicId: "top_bio_human",
    statement: "মানবদেহের রক্তের স্বাভাবিক pH মান কত?",
    explanation: "মানুষের রক্ত সামান্য ক্ষারীয়, যার স্বাভাবিক pH পরিসর ৭.৩৫ থেকে ৭.৪৫ (গড়ে প্রায় ৭.৪০)। বাইকার্বোনেট বাফার সিস্টেম এটি নিয়ন্ত্রণ করে।",
    difficulty: 1,
    examSourceNames: ["মেডিকেল ভর্তি ২০২৪", "৪৬তম বিসিএস"],
    options: [
      { optionKey: "A", label: "৬.৩৫ – ৬.৪৫", isCorrect: false, order: 1 },
      { optionKey: "B", label: "৭.০০ (সম্পূর্ণ নিরপেক্ষ)", isCorrect: false, order: 2 },
      { optionKey: "C", label: "৭.৩৫ – ৭.৪৫", isCorrect: true, order: 3 },
      { optionKey: "D", label: "৮.২০ – ৮.৪০", isCorrect: false, order: 4 },
    ],
  },
  {
    id: "q_bn_real_30",
    topicId: "top_bio_human",
    statement: "কোন রক্তের গ্রুপকে 'সর্বজনীন দাতা' (Universal Donor) বলা হয়?",
    explanation: "O নেগেটিভ (O-) রক্তে A, B বা Rh কোনো অ্যান্টিজেন থাকে না; ফলে জরুরি অবস্থায় যেকোনো গ্রুপের গ্রহীতাকে এটি দেওয়া যায়।",
    difficulty: 1,
    examSourceNames: ["মেডিকেল ভর্তি ২০২৪", "খুলনা বিশ্ববিদ্যালয় 'খ'"],
    options: [
      { optionKey: "A", label: "AB+", isCorrect: false, order: 1 },
      { optionKey: "B", label: "O-", isCorrect: true, order: 2 },
      { optionKey: "C", label: "A+", isCorrect: false, order: 3 },
      { optionKey: "D", label: "B-", isCorrect: false, order: 4 },
    ],
  },
]

export function getSeedQuestionHash(q: SeedQuestionInput): string {
  return computeContentHash(
    q.statement,
    q.options.map((o) => o.label)
  )
}
