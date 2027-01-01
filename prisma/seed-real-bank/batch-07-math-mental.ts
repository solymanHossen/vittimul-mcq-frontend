import type { SeedQuestionInput } from "../seed-bangla-data"

type OptKey = "A" | "B" | "C" | "D"
const OPT_KEYS: OptKey[] = ["A", "B", "C", "D"]

const BN_DIGITS = ["০", "১", "২", "৩", "৪", "৫", "৬", "৭", "৮", "৯"]
function toBn(val: number | string): string {
  return String(val).replace(/\d/g, (d) => BN_DIGITS[Number(d)]!)
}

function gcd(a: number, b: number): number {
  let x = Math.abs(a)
  let y = Math.abs(b)
  while (y !== 0) {
    const t = y
    y = x % y
    x = t
  }
  return x
}

function lcm(a: number, b: number): number {
  return Math.abs(a * b) / gcd(a, b)
}

function fact(n: number): number {
  let r = 1
  for (let i = 2; i <= n; i++) r *= i
  return r
}

function makeChoices(
  correctLabel: string,
  distractors: string[],
  seedIdx: number
): SeedQuestionInput["options"] {
  const uniqueWrong: string[] = []
  const seen = new Set<string>([correctLabel.trim()])
  for (const d of distractors) {
    const trimmed = d.trim()
    if (!trimmed || seen.has(trimmed)) continue
    seen.add(trimmed)
    uniqueWrong.push(trimmed)
    if (uniqueWrong.length === 3) break
  }
  // Safe fallback if a numeric distractor collided
  let bump = 1
  while (uniqueWrong.length < 3) {
    const num = Number(correctLabel.replace(/[^\d.-]/g, ""))
    const suffix = correctLabel.replace(/[\d.,-]+/g, "").trim()
    const candidate = Number.isFinite(num)
      ? `${toBn(num + bump * 2)}${suffix ? ` ${suffix}` : ""}`
      : `${correctLabel} (${toBn(bump)})`
    if (!seen.has(candidate)) {
      seen.add(candidate)
      uniqueWrong.push(candidate)
    }
    bump++
  }

  const targetPos = seedIdx % 4
  const ordered = [...uniqueWrong]
  ordered.splice(targetPos, 0, correctLabel)
  return ordered.map((label, i) => ({
    optionKey: OPT_KEYS[i]!,
    label,
    isCorrect: i === targetPos,
    order: i + 1,
  }))
}

const MATH_SOURCES = [
  ["৪৬তম বিসিএস", "বাংলাদেশ ব্যাংক এডি"],
  ["৪৫তম বিসিএস", "সমন্বিত ব্যাংক অফিসার"],
  ["৪৪তম বিসিএস", "১১তম গ্রেড নিয়োগ"],
  ["৪৩তম বিসিএস", "অডিটর নিয়োগ (১১তম গ্রেড)"],
  ["৪১তম বিসিএস", "১৮তম এনটিআরসিএ"],
  ["১৭তম এনটিআরসিএ", "প্রাথমিক শিক্ষক নিয়োগ ২০২৪"],
  ["সোনালী ব্যাংক অফিসার", "খাদ্য পরিদর্শক (১১তম গ্রেড)"],
  ["সাব-ইন্সপেক্টর (SI) নিয়োগ", "ঢাবি 'খ' ইউনিট"],
  ["উপ-সহকারী প্রকৌশলী (১১তম গ্রেড)", "৪০তম বিসিএস"],
  ["জনতা ব্যাংক অফিসার", "১৬তম এনটিআরসিএ"],
]

const ICT_SOURCES = [
  ["৪৫তম বিসিএস", "ব্যাংক আইটি অফিসার"],
  ["৪৪তম বিসিএস", "১১তম গ্রেড কম্পিউটার অপারেটর"],
  ["সমন্বিত ব্যাংক অফিসার", "উপ-সহকারী প্রকৌশলী (১১তম গ্রেড)"],
  ["৪৩তম বিসিএস", "HSC ICT বোর্ড"],
]

const MENTAL_SOURCES = [
  ["৪৬তম বিসিএস (মানসিক দক্ষতা)", "সাব-ইন্সপেক্টর (SI) নিয়োগ"],
  ["৪৫তম বিসিএস (মানসিক দক্ষতা)", "১১তম গ্রেড নিয়োগ"],
  ["৪৪তম বিসিএস (মানসিক দক্ষতা)", "বাংলাদেশ ব্যাংক এডি"],
  ["৪৩তম বিসিএস (মানসিক দক্ষতা)", "১৮তম এনটিআরসিএ"],
]

function buildBatch07(): SeedQuestionInput[] {
  const out: SeedQuestionInput[] = []
  const seenStatements = new Set<string>()
  let seq = 1

  const pushQ = (q: Omit<SeedQuestionInput, "id">) => {
    const key = q.statement.replace(/\s+/g, " ").trim().toLowerCase()
    if (seenStatements.has(key)) return
    seenStatements.add(key)
    out.push({
      ...q,
      id: `qb7_${String(seq++).padStart(3, "0")}`,
    })
  }

  // ── 1. Percentage, Profit-Loss, Interest & Ratio (top_math_pct: ~105 Qs) ──
  // 1a. Profit / Loss selling price (20 Qs)
  const cpList = [200, 250, 300, 400, 500, 600, 750, 800, 900, 1000, 1200, 1500, 1600, 1800, 2000, 2400, 2500, 3000, 3600, 4000]
  const profitRates = [10, 15, 20, 25, 12, 8, 16, 30, 5, 18, 25, 10, 15, 20, 12, 25, 8, 15, 20, 10]
  cpList.forEach((cp, i) => {
    const r = profitRates[i]!
    const isLoss = i % 5 === 4
    const delta = (cp * r) / 100
    const sp = isLoss ? cp - delta : cp + delta
    const mode = isLoss ? "ক্ষতিতে" : "লাভে"
    const signText = isLoss ? "বিয়োগ" : "যোগ"
    pushQ({
      topicId: "top_math_pct",
      statement: `একটি পণ্য ${toBn(cp)} টাকায় কিনে ${toBn(r)}% ${mode} বিক্রি করলে বিক্রয়মূল্য কত টাকা হবে?`,
      explanation: `${toBn(cp)} টাকার ${toBn(r)}% = (${toBn(cp)} × ${toBn(r)}) / ১০০ = ${toBn(delta)} টাকা। ${mode} বিক্রি করায় মূল দাম থেকে ${signText} করলে বিক্রয়মূল্য = ${toBn(sp)} টাকা।`,
      difficulty: r % 5 === 0 ? 1 : 2,
      examSourceNames: MATH_SOURCES[i % MATH_SOURCES.length]!,
      options: makeChoices(
        `${toBn(sp)} টাকা`,
        [
          `${toBn(isLoss ? cp + delta : cp - delta)} টাকা`,
          `${toBn(sp + Math.max(20, Math.round(delta / 2)))} টাকা`,
          `${toBn(sp - Math.max(10, Math.round(cp * 0.05)))} টাকা`,
        ],
        i
      ),
    })
  })

  // 1b. Successive percentage change (15 Qs)
  const succPairs: Array<[number, number]> = [
    [10, 10], [20, 10], [20, 20], [10, -10], [20, -20],
    [25, -20], [30, -10], [15, 20], [10, 20], [40, -25],
    [50, -20], [30, -30], [25, 20], [10, -20], [20, -10],
  ]
  succPairs.forEach(([a, b], i) => {
    const net = a + b + (a * b) / 100
    const aWord = a >= 0 ? `${toBn(a)}% বৃদ্ধি` : `${toBn(-a)}% হ্রাস`
    const bWord = b >= 0 ? `${toBn(b)}% বৃদ্ধি` : `${toBn(-b)}% হ্রাস`
    const ans =
      net === 0
        ? "অপরিবর্তিত থাকবে"
        : net > 0
          ? `${toBn(net)}% বৃদ্ধি`
          : `${toBn(-net)}% হ্রাস`
    pushQ({
      topicId: "top_math_pct",
      statement: `একটি সংখ্যার মান প্রথমে ${aWord} ও পরে ${bWord} পেলে মোটের ওপর কত পরিবর্তন হবে?`,
      explanation: `সূত্র: x + y + (xy)/100 = ${toBn(a)} + (${toBn(b)}) + (${toBn(a)}×${toBn(b)})/100 = ${toBn(net)}%। তাই ফলাফল: ${ans}।`,
      difficulty: 2,
      examSourceNames: MATH_SOURCES[(i + 2) % MATH_SOURCES.length]!,
      options: makeChoices(
        ans,
        [
          net === 0 ? "১০% বৃদ্ধি" : net > 0 ? `${toBn(net + 2)}% বৃদ্ধি` : `${toBn(-net + 2)}% হ্রাস`,
          net === 0 ? "১০% হ্রাস" : net > 0 ? `${toBn(net)}% হ্রাস` : `${toBn(-net)}% বৃদ্ধি`,
          a + b === 0 ? "৪% বৃদ্ধি" : `${toBn(Math.abs(a + b))}% ${a + b > 0 ? "বৃদ্ধি" : "হ্রাস"}`,
        ],
        i + 1
      ),
    })
  })

  // 1c. Simple Interest I = Pnr/100 (20 Qs)
  const siCases: Array<[number, number, number]> = [
    [1000, 5, 2], [2000, 6, 3], [2500, 8, 2], [3000, 10, 3], [4000, 5, 4],
    [5000, 6, 2], [6000, 7, 3], [8000, 5, 3], [10000, 8, 2], [12000, 10, 2],
    [1500, 8, 5], [3500, 6, 2], [4500, 4, 5], [7500, 8, 3], [9000, 5, 4],
    [15000, 6, 2], [20000, 5, 3], [1600, 10, 3], [2400, 5, 5], [3200, 10, 2],
  ]
  siCases.forEach(([p, r, n], i) => {
    const interest = (p * r * n) / 100
    const askTotal = i % 3 === 0
    const correctVal = askTotal ? p + interest : interest
    pushQ({
      topicId: "top_math_pct",
      statement: askTotal
        ? `বার্ষিক ${toBn(r)}% সরল মুনাফায় ${toBn(p)} টাকার ${toBn(n)} বছরের মুনাফা-আসল কত হবে?`
        : `বার্ষিক ${toBn(r)}% সরল মুনাফায় ${toBn(p)} টাকার ${toBn(n)} বছরের মুনাফা কত টাকা?`,
      explanation: `সরল মুনাফা I = Pnr / 100 = (${toBn(p)} × ${toBn(n)} × ${toBn(r)}) / ১০০ = ${toBn(interest)} টাকা।${askTotal ? ` সুতরাং মুনাফা-আসল = ${toBn(p)} + ${toBn(interest)} = ${toBn(correctVal)} টাকা।` : ""}`,
      difficulty: askTotal ? 2 : 1,
      examSourceNames: MATH_SOURCES[(i + 3) % MATH_SOURCES.length]!,
      options: makeChoices(
        `${toBn(correctVal)} টাকা`,
        [
          `${toBn(askTotal ? interest : p + interest)} টাকা`,
          `${toBn(correctVal + (p * r) / 100)} টাকা`,
          `${toBn(Math.max(50, correctVal - (p * r) / 100))} টাকা`,
        ],
        i + 2
      ),
    })
  })

  // 1d. Ratio sharing (15 Qs)
  const ratioCases: Array<[number, number, number, "small" | "large"]> = [
    [500, 2, 3, "large"], [600, 1, 2, "large"], [800, 3, 5, "small"], [900, 4, 5, "large"], [1000, 2, 3, "small"],
    [1200, 5, 7, "small"], [1400, 3, 4, "large"], [1500, 2, 3, "large"], [1800, 4, 5, "small"], [2000, 3, 7, "large"],
    [2100, 2, 5, "large"], [2400, 1, 3, "small"], [2800, 3, 4, "small"], [3000, 2, 3, "small"], [3600, 5, 7, "large"],
  ]
  ratioCases.forEach(([total, r1, r2, which], i) => {
    const unit = total / (r1 + r2)
    const small = unit * Math.min(r1, r2)
    const large = unit * Math.max(r1, r2)
    const ans = which === "large" ? large : small
    const askLabel = which === "large" ? "বড় অংশটি" : "ছোট অংশটি"
    pushQ({
      topicId: "top_math_pct",
      statement: `${toBn(total)} টাকা ${toBn(r1)} : ${toBn(r2)} অনুপাতে দুইজনের মধ্যে ভাগ করে দিলে ${askLabel} কত টাকা হবে?`,
      explanation: `অনুপাতের যোগফল = ${toBn(r1)} + ${toBn(r2)} = ${toBn(r1 + r2)}। ১ ভাগ = ${toBn(total)} / ${toBn(r1 + r2)} = ${toBn(unit)} টাকা। তাই ${askLabel} = ${toBn(ans)} টাকা।`,
      difficulty: 1,
      examSourceNames: MATH_SOURCES[(i + 1) % MATH_SOURCES.length]!,
      options: makeChoices(
        `${toBn(ans)} টাকা`,
        [
          `${toBn(which === "large" ? small : large)} টাকা`,
          `${toBn(ans + unit)} টাকা`,
          `${toBn(Math.max(unit, ans - unit))} টাকা`,
        ],
        i + 3
      ),
    })
  })

  // 1e. Compound interest (15 Qs, exact integer results)
  const ciCases: Array<[number, number, number]> = [
    [1000, 10, 2], [2000, 10, 2], [4000, 10, 2], [5000, 10, 2], [8000, 10, 2],
    [10000, 10, 2], [1000, 20, 2], [2500, 20, 2], [5000, 20, 2], [10000, 5, 2],
    [4000, 5, 2], [8000, 5, 2], [1000, 10, 3], [2000, 10, 3], [10000, 10, 3],
  ]
  ciCases.forEach(([p, r, n], i) => {
    const amount = Math.round(p * Math.pow(1 + r / 100, n))
    const ci = amount - p
    const si = (p * r * n) / 100
    pushQ({
      topicId: "top_math_pct",
      statement: `বার্ষিক ${toBn(r)}% চক্রবৃদ্ধি মুনাফায় ${toBn(p)} টাকার ${toBn(n)} বছরের চক্রবৃদ্ধি মুনাফা কত টাকা?`,
      explanation: `সবৃদ্ধিমূল A = P(1 + r/100)^n = ${toBn(p)} × (1 + ${toBn(r)}/100)^${toBn(n)} = ${toBn(amount)} টাকা। সুতরাং চক্রবৃদ্ধি মুনাফা = ${toBn(amount)} − ${toBn(p)} = ${toBn(ci)} টাকা।`,
      difficulty: n === 3 ? 3 : 2,
      examSourceNames: MATH_SOURCES[(i + 4) % MATH_SOURCES.length]!,
      options: makeChoices(
        `${toBn(ci)} টাকা`,
        [
          `${toBn(si)} টাকা`,
          `${toBn(ci + Math.round((ci - si) / 2) + 10)} টাকা`,
          `${toBn(amount)} টাকা`,
        ],
        i
      ),
    })
  })

  // 1f. Percentage of a number / reverse percentage (20 Qs)
  const pctList: Array<[number, number]> = [
    [12, 250], [15, 400], [20, 350], [25, 640], [30, 450],
    [40, 275], [35, 200], [45, 400], [60, 350], [75, 480],
    [18, 500], [24, 250], [16, 375], [22, 500], [28, 250],
    [8, 625], [14, 350], [32, 250], [44, 250], [65, 200],
  ]
  pctList.forEach(([r, base], i) => {
    const val = (r * base) / 100
    pushQ({
      topicId: "top_math_pct",
      statement: `কোন সংখ্যার ${toBn(r)}% হলো ${toBn(val)}?`,
      explanation: `ধরি সংখ্যাটি x। প্রশ্নমতে, x × (${toBn(r)}/১০০) = ${toBn(val)} ⇒ x = (${toBn(val)} × ১০০) / ${toBn(r)} = ${toBn(base)}।`,
      difficulty: i % 2 === 0 ? 1 : 2,
      examSourceNames: MATH_SOURCES[(i + 5) % MATH_SOURCES.length]!,
      options: makeChoices(
        toBn(base),
        [toBn(base + 25), toBn(base - 25), toBn(base + 50)],
        i + 1
      ),
    })
  })

  // ── 2. Work-Time, Speed-Distance, Boat-Stream, Age, Average (top_math_work: 90 Qs) ──
  // 2a. Combined work (1/a + 1/b) (20 Qs with exact integer answers!)
  const workPairs: Array<[number, number]> = [
    [6, 3], [12, 4], [10, 15], [12, 24], [15, 30],
    [20, 30], [24, 8], [18, 9], [16, 16], [12, 6],
    [14, 14], [20, 5], [30, 6], [40, 10], [28, 28],
    [12, 36], [15, 10], [24, 12], [30, 15], [36, 18],
  ]
  workPairs.forEach(([a, b], i) => {
    const ans = (a * b) / (a + b)
    if (!Number.isInteger(ans)) return
    pushQ({
      topicId: "top_math_work",
      statement: `ক একটি কাজ ${toBn(a)} দিনে এবং খ ওই একই কাজ ${toBn(b)} দিনে করতে পারে। তারা একত্রে কাজটি কত দিনে শেষ করবে?`,
      explanation: `একত্রে ১ দিনে করে = (1/${toBn(a)} + 1/${toBn(b)}) অংশ। সুতরাং সম্পূর্ণ কাজ শেষ হবে = (a×b)/(a+b) = (${toBn(a)}×${toBn(b)})/(${toBn(a + b)}) = ${toBn(ans)} দিনে।`,
      difficulty: 2,
      examSourceNames: MATH_SOURCES[(i + 2) % MATH_SOURCES.length]!,
      options: makeChoices(
        `${toBn(ans)} দিনে`,
        [
          `${toBn(ans + 1)} দিনে`,
          `${toBn(Math.max(1, ans - 1))} দিনে`,
          `${toBn(Math.round((a + b) / 2))} দিনে`,
        ],
        i
      ),
    })
  })

  // 2b. Boat & stream (15 Qs)
  const boatCases: Array<[number, number, "down" | "up" | "still"]> = [
    [12, 4, "down"], [15, 5, "up"], [18, 6, "down"], [20, 4, "up"], [14, 2, "down"],
    [16, 4, "up"], [22, 6, "down"], [24, 8, "up"], [10, 2, "down"], [13, 3, "up"],
    [18, 6, "still"], [20, 10, "still"], [16, 8, "still"], [24, 12, "still"], [30, 14, "still"],
  ]
  boatCases.forEach(([a, b, mode], i) => {
    if (mode === "still") {
      const stillSpeed = (a + b) / 2
      const streamSpeed = (a - b) / 2
      pushQ({
        topicId: "top_math_work",
        statement: `স্রোতের অনুকূলে একটি নৌকার বেগ ঘণ্টায় ${toBn(a)} কি.মি. এবং প্রতিকূলে ${toBn(b)} কি.মি.। স্থির পানিতে নৌকার বেগ কত?`,
        explanation: `স্থির পানিতে নৌকার বেগ = (অনুকূল + প্রতিকূল) / 2 = (${toBn(a)} + ${toBn(b)}) / 2 = ${toBn(stillSpeed)} কি.মি./ঘণ্টা।`,
        difficulty: 2,
        examSourceNames: MATH_SOURCES[(i + 6) % MATH_SOURCES.length]!,
        options: makeChoices(
          `${toBn(stillSpeed)} কি.মি./ঘণ্টা`,
          [
            `${toBn(streamSpeed)} কি.মি./ঘণ্টা`,
            `${toBn(stillSpeed + 2)} কি.মি./ঘণ্টা`,
            `${toBn(stillSpeed - 2)} কি.মি./ঘণ্টা`,
          ],
          i + 2
        ),
      })
    } else {
      const ans = mode === "down" ? a + b : a - b
      const word = mode === "down" ? "অনুকূলে" : "প্রতিকূলে"
      pushQ({
        topicId: "top_math_work",
        statement: `স্থির পানিতে নৌকার বেগ ঘণ্টায় ${toBn(a)} কি.মি. এবং স্রোতের বেগ ঘণ্টায় ${toBn(b)} কি.মি.। স্রোতের ${word} ৩ ঘণ্টায় নৌকাটি কত কি.মি. যাবে?`,
        explanation: `${word} কার্যকর বেগ = ${toBn(a)} ${mode === "down" ? "+" : "−"} ${toBn(b)} = ${toBn(ans)} কি.মি./ঘণ্টা। তাই ৩ ঘণ্টায় দূরত্ব = ${toBn(ans)} × ৩ = ${toBn(ans * 3)} কি.মি.।`,
        difficulty: 1,
        examSourceNames: MATH_SOURCES[(i + 4) % MATH_SOURCES.length]!,
        options: makeChoices(
          `${toBn(ans * 3)} কি.মি.`,
          [
            `${toBn(ans * 2)} কি.মি.`,
            `${toBn((mode === "down" ? a - b : a + b) * 3)} কি.মি.`,
            `${toBn(a * 3)} কি.মি.`,
          ],
          i + 1
        ),
      })
    }
  })

  // 2c. Speed conversions km/h <-> m/s and time-distance (20 Qs)
  const kmhList = [18, 36, 54, 72, 90, 108, 126, 144, 162, 180]
  kmhList.forEach((kmh, i) => {
    const ms = (kmh * 5) / 18
    pushQ({
      topicId: "top_math_work",
      statement: `ঘণ্টায় ${toBn(kmh)} কি.মি. বেগে চলমান একটি ট্রেনের গতিবেগ মিটার/সেকেন্ডে কত?`,
      explanation: `কি.মি./ঘণ্টাকে মি./সে.-এ নিতে ৫/১৮ দিয়ে গুণ করতে হয়: ${toBn(kmh)} × (৫/১৮) = ${toBn(ms)} মি./সে.।`,
      difficulty: 1,
      examSourceNames: MATH_SOURCES[i % MATH_SOURCES.length]!,
      options: makeChoices(
        `${toBn(ms)} মি./সে.`,
        [`${toBn(ms + 5)} মি./সে.`, `${toBn(Math.max(1, ms - 5))} মি./সে.`, `${toBn(ms + 10)} মি./সে.`],
        i
      ),
    })
  })

  const trainCases: Array<[number, number, number]> = [
    [100, 150, 25], [120, 180, 30], [150, 250, 20], [140, 260, 40], [200, 300, 25],
    [180, 220, 20], [160, 240, 20], [130, 170, 15], [110, 190, 15], [250, 350, 30],
  ]
  trainCases.forEach(([len, bridge, speedMs], i) => {
    const t = (len + bridge) / speedMs
    pushQ({
      topicId: "top_math_work",
      statement: `${toBn(len)} মিটার দীর্ঘ একটি ট্রেন সেকেন্ডে ${toBn(speedMs)} মিটার বেগে চলে ${toBn(bridge)} মিটার দীর্ঘ একটি সেতু কত সেকেন্ডে অতিক্রম করবে?`,
      explanation: `মোট অতিক্রান্ত দূরত্ব = ট্রেনের দৈর্ঘ্য + সেতুর দৈর্ঘ্য = ${toBn(len)} + ${toBn(bridge)} = ${toBn(len + bridge)} মিটার। সময় = ${toBn(len + bridge)} / ${toBn(speedMs)} = ${toBn(t)} সেকেন্ড।`,
      difficulty: 2,
      examSourceNames: MATH_SOURCES[(i + 5) % MATH_SOURCES.length]!,
      options: makeChoices(
        `${toBn(t)} সেকেন্ড`,
        [
          `${toBn(Math.round(bridge / speedMs))} সেকেন্ড`,
          `${toBn(t + 4)} সেকেন্ড`,
          `${toBn(Math.max(2, t - 4))} সেকেন্ড`,
        ],
        i + 3
      ),
    })
  })

  // 2d. Average update (20 Qs)
  const avgCases: Array<[number, number, number]> = [
    [4, 20, 30], [5, 18, 30], [5, 24, 36], [6, 15, 29], [4, 25, 40],
    [7, 20, 36], [9, 30, 50], [5, 40, 52], [6, 22, 36], [8, 16, 34],
    [4, 32, 47], [5, 28, 40], [3, 18, 30], [7, 12, 28], [9, 15, 35],
    [4, 42, 57], [5, 35, 47], [6, 28, 42], [8, 25, 43], [10, 20, 42],
  ]
  avgCases.forEach(([n, avg, added], i) => {
    const newAvg = (n * avg + added) / (n + 1)
    if (!Number.isInteger(newAvg)) return
    pushQ({
      topicId: "top_math_work",
      statement: `${toBn(n)}টি সংখ্যার গড় ${toBn(avg)}। এদের সাথে ${toBn(added)} যোগ করা হলে নতুন গড় কত হবে?`,
      explanation: `${toBn(n)}টি সংখ্যার সমষ্টি = ${toBn(n)} × ${toBn(avg)} = ${toBn(n * avg)}। নতুন সমষ্টি = ${toBn(n * avg + added)}। সুতরাং (${toBn(n + 1)})টি সংখ্যার গড় = ${toBn(newAvg)}।`,
      difficulty: 1,
      examSourceNames: MATH_SOURCES[(i + 7) % MATH_SOURCES.length]!,
      options: makeChoices(
        toBn(newAvg),
        [toBn(newAvg + 2), toBn(newAvg - 1), toBn(Math.round((avg + added) / 2))],
        i + 2
      ),
    })
  })

  // 2e. Age ratio problems (15 Qs)
  const ageCases: Array<[number, number, number]> = [
    [3, 5, 10], [2, 3, 12], [1, 4, 9], [2, 5, 8], [3, 4, 7],
    [1, 3, 14], [2, 7, 6], [4, 5, 9], [1, 2, 18], [3, 7, 5],
    [2, 5, 10], [3, 5, 6], [1, 3, 10], [4, 7, 5], [2, 3, 8],
  ]
  ageCases.forEach(([r1, r2, k], i) => {
    const son = r1 * k
    const father = r2 * k
    pushQ({
      topicId: "top_math_work",
      statement: `পিতা ও পুত্রের বয়সের অনুপাত ${toBn(r2)} : ${toBn(r1)} এবং তাদের বয়সের সমষ্টি ${toBn(father + son)} বছর। পুত্রের বয়স কত?`,
      explanation: `মোট ভাগ = ${toBn(r2)} + ${toBn(r1)} = ${toBn(r1 + r2)}। ১ ভাগ = ${toBn(father + son)} / ${toBn(r1 + r2)} = ${toBn(k)} বছর। সুতরাং পুত্রের বয়স = ${toBn(r1)} × ${toBn(k)} = ${toBn(son)} বছর।`,
      difficulty: 1,
      examSourceNames: MATH_SOURCES[(i + 8) % MATH_SOURCES.length]!,
      options: makeChoices(
        `${toBn(son)} বছর`,
        [`${toBn(father)} বছর`, `${toBn(son + k)} বছর`, `${toBn(Math.max(4, son - 4))} বছর`],
        i
      ),
    })
  })

  // ── 3. Algebra, Identities, Series, Logs & HCF/LCM (top_math_alg: ~90 Qs) ──
  // 3a. a + 1/a = k => a^2 + 1/a^2 = k^2 - 2 (15 Qs)
  for (let k = 2; k <= 16; k++) {
    const sq = k * k - 2
    pushQ({
      topicId: "top_math_alg",
      statement: `যদি x + 1/x = ${toBn(k)} হয়, তবে x² + 1/x² এর মান কত?`,
      explanation: `x² + 1/x² = (x + 1/x)² − 2 = ${toBn(k)}² − 2 = ${toBn(k * k)} − 2 = ${toBn(sq)}।`,
      difficulty: 1,
      examSourceNames: MATH_SOURCES[k % MATH_SOURCES.length]!,
      options: makeChoices(
        toBn(sq),
        [toBn(k * k + 2), toBn(k * k), toBn(Math.max(1, sq - 2))],
        k
      ),
    })
  }

  // 3b. x - 1/x = k => x^2 + 1/x^2 = k^2 + 2 (15 Qs)
  for (let k = 1; k <= 15; k++) {
    const sq = k * k + 2
    pushQ({
      topicId: "top_math_alg",
      statement: `যদি x − 1/x = ${toBn(k)} হয়, তবে x² + 1/x² এর মান কত?`,
      explanation: `x² + 1/x² = (x − 1/x)² + 2 = ${toBn(k)}² + 2 = ${toBn(k * k)} + 2 = ${toBn(sq)}।`,
      difficulty: 1,
      examSourceNames: MATH_SOURCES[(k + 2) % MATH_SOURCES.length]!,
      options: makeChoices(
        toBn(sq),
        [toBn(Math.max(0, k * k - 2)), toBn(k * k), toBn(sq + 2)],
        k + 1
      ),
    })
  }

  // 3c. x + 1/x = k => x^3 + 1/x^3 = k^3 - 3k (10 Qs)
  for (let k = 2; k <= 11; k++) {
    const cb = k * k * k - 3 * k
    pushQ({
      topicId: "top_math_alg",
      statement: `যদি a + 1/a = ${toBn(k)} হয়, তবে a³ + 1/a³ এর মান কত?`,
      explanation: `a³ + 1/a³ = (a + 1/a)³ − 3(a + 1/a) = ${toBn(k)}³ − 3×${toBn(k)} = ${toBn(k * k * k)} − ${toBn(3 * k)} = ${toBn(cb)}।`,
      difficulty: 2,
      examSourceNames: MATH_SOURCES[(k + 4) % MATH_SOURCES.length]!,
      options: makeChoices(
        toBn(cb),
        [toBn(k * k * k + 3 * k), toBn(k * k * k), toBn(cb + k)],
        k + 2
      ),
    })
  }

  // 3d. Arithmetic progression sum 1+2+...+n or custom AP nth term (20 Qs)
  const apN = [10, 12, 15, 20, 25, 30, 40, 50, 60, 100]
  apN.forEach((n, i) => {
    const sum = (n * (n + 1)) / 2
    pushQ({
      topicId: "top_math_alg",
      statement: `১ থেকে ${toBn(n)} পর্যন্ত ক্রমিক স্বাভাবিক সংখ্যাগুলোর সমষ্টি কত?`,
      explanation: `সূত্র: n(n+1)/2 = ${toBn(n)}×${toBn(n + 1)}/2 = ${toBn(sum)}।`,
      difficulty: 1,
      examSourceNames: MATH_SOURCES[(i + 1) % MATH_SOURCES.length]!,
      options: makeChoices(
        toBn(sum),
        [toBn(sum + n), toBn(sum - n), toBn((n * (n - 1)) / 2)],
        i
      ),
    })
  })

  const apTermCases: Array<[number, number, number]> = [
    [3, 4, 10], [5, 3, 12], [2, 5, 11], [7, 6, 9], [4, 7, 8],
    [10, 4, 15], [6, 5, 12], [1, 3, 20], [8, 2, 25], [9, 6, 10],
  ]
  apTermCases.forEach(([a, d, n], i) => {
    const nth = a + (n - 1) * d
    pushQ({
      topicId: "top_math_alg",
      statement: `${toBn(a)} + ${toBn(a + d)} + ${toBn(a + 2 * d)} + ... ধারাটির ${toBn(n)}তম পদ কত?`,
      explanation: `এটি সমান্তর ধারা, প্রথম পদ a = ${toBn(a)}, সাধারণ অন্তর d = ${toBn(d)}। ${toBn(n)}তম পদ = a + (n−1)d = ${toBn(a)} + (${toBn(n - 1)}×${toBn(d)}) = ${toBn(nth)}।`,
      difficulty: 2,
      examSourceNames: MATH_SOURCES[(i + 3) % MATH_SOURCES.length]!,
      options: makeChoices(
        toBn(nth),
        [toBn(nth + d), toBn(nth - d), toBn(a + n * d)],
        i + 3
      ),
    })
  })

  // 3e. Logarithm evaluations log_base(base^k) = k (15 Qs)
  const logCases: Array<[number, number]> = [
    [2, 3], [2, 4], [2, 5], [2, 6], [2, 7], [2, 8],
    [3, 2], [3, 3], [3, 4], [5, 2], [5, 3], [4, 3],
    [10, 2], [10, 3], [10, 4],
  ]
  logCases.forEach(([base, exp], i) => {
    const val = Math.pow(base, exp)
    pushQ({
      topicId: "top_math_alg",
      statement: `log_${toBn(base)}(${toBn(val)}) এর মান কত?`,
      explanation: `${toBn(base)}^${toBn(exp)} = ${toBn(val)}, তাই লগারিদমের সংজ্ঞানুসারে log_${toBn(base)}(${toBn(val)}) = ${toBn(exp)}।`,
      difficulty: exp >= 4 ? 2 : 1,
      examSourceNames: MATH_SOURCES[(i + 6) % MATH_SOURCES.length]!,
      options: makeChoices(
        toBn(exp),
        [toBn(exp + 1), toBn(Math.max(1, exp - 1)), toBn(exp + 2)],
        i
      ),
    })
  })

  // 3f. LCM & GCD word problems (15 Qs)
  const lgCases: Array<[number, number]> = [
    [12, 18], [15, 20], [16, 24], [18, 24], [20, 30],
    [24, 36], [14, 21], [10, 25], [12, 20], [18, 30],
    [21, 28], [24, 40], [16, 28], [15, 35], [20, 45],
  ]
  lgCases.forEach(([a, b], i) => {
    const g = gcd(a, b)
    const l = lcm(a, b)
    const askLcm = i % 2 === 0
    const ans = askLcm ? l : g
    pushQ({
      topicId: "top_math_alg",
      statement: askLcm
        ? `${toBn(a)} ও ${toBn(b)} এর ল.সা.গু (LCM) কত?`
        : `${toBn(a)} ও ${toBn(b)} এর গ.সা.গু (GCD) কত?`,
      explanation: `${toBn(a)} ও ${toBn(b)}-এর গ.সা.গু = ${toBn(g)} এবং ল.সা.গু = (${toBn(a)} × ${toBn(b)}) / ${toBn(g)} = ${toBn(l)}।`,
      difficulty: 1,
      examSourceNames: MATH_SOURCES[(i + 8) % MATH_SOURCES.length]!,
      options: makeChoices(
        toBn(ans),
        askLcm ? [toBn(l + g), toBn(Math.max(g, l - g)), toBn(g * 2)] : [toBn(g + 2), toBn(Math.max(1, g - 1)), toBn(l)],
        i + 2
      ),
    })
  })

  // ── 4. Geometry, Mensuration, Probability & Combinatorics (top_math_geom: 75 Qs) ──
  // 4a. Complementary / Supplementary angles (15 Qs)
  const angles = [25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 72, 75, 80, 110, 125]
  angles.forEach((deg, i) => {
    const isComp = deg < 90 && i % 2 === 0
    const ans = isComp ? 90 - deg : 180 - deg
    const word = isComp ? "পূরক কোণ" : "সম্পূরক কোণ"
    pushQ({
      topicId: "top_math_geom",
      statement: `${toBn(deg)}° কোণের ${word} কত ডিগ্রি?`,
      explanation: isComp
        ? `দুটি কোণের সমষ্টি ৯০° হলে তারা পরস্পরের পূরক কোণ। তাই ৯০° − ${toBn(deg)}° = ${toBn(ans)}°।`
        : `দুটি কোণের সমষ্টি ১৮০° হলে তারা পরস্পরের সম্পূরক কোণ। তাই ১৮০° − ${toBn(deg)}° = ${toBn(ans)}°।`,
      difficulty: 1,
      examSourceNames: MATH_SOURCES[i % MATH_SOURCES.length]!,
      options: makeChoices(
        `${toBn(ans)}°`,
        [
          `${toBn(isComp ? 180 - deg : Math.abs(90 - deg))}°`,
          `${toBn(ans + 10)}°`,
          `${toBn(Math.max(5, ans - 10))}°`,
        ],
        i
      ),
    })
  })

  // 4b. Rectangle area, perimeter & diagonal (15 Qs)
  const pythTriples: Array<[number, number, number]> = [
    [3, 4, 5], [6, 8, 10], [5, 12, 13], [8, 15, 17], [9, 12, 15],
    [12, 16, 20], [7, 24, 25], [10, 24, 26], [15, 20, 25], [9, 40, 41],
    [12, 35, 37], [16, 30, 34], [18, 24, 30], [20, 21, 29], [21, 28, 35],
  ]
  pythTriples.forEach(([w, h, d], i) => {
    const askDiag = i % 2 === 0
    pushQ({
      topicId: "top_math_geom",
      statement: askDiag
        ? `একটি আয়তক্ষেত্রের দৈর্ঘ্য ${toBn(h)} সে.মি. ও প্রস্থ ${toBn(w)} সে.মি. হলে এর কর্ণের দৈর্ঘ্য কত?`
        : `একটি আয়তক্ষেত্রের দৈর্ঘ্য ${toBn(h)} মি. ও প্রস্থ ${toBn(w)} মি. হলে এর পরিসীমা ও ক্ষেত্রফল যথাক্রমে কত?`,
      explanation: askDiag
        ? `কর্ণ d = √(l² + b²) = √(${toBn(h)}² + ${toBn(w)}²) = √(${toBn(h * h + w * w)}) = ${toBn(d)} সে.মি.।`
        : `পরিসীমা = 2(l + b) = 2(${toBn(h)} + ${toBn(w)}) = ${toBn(2 * (h + w))} মি., ক্ষেত্রফল = l × b = ${toBn(h * w)} বর্গমি.।`,
      difficulty: askDiag ? 2 : 1,
      examSourceNames: MATH_SOURCES[(i + 2) % MATH_SOURCES.length]!,
      options: askDiag
        ? makeChoices(`${toBn(d)} সে.মি.`, [`${toBn(d + 2)} সে.মি.`, `${toBn(w + h)} সে.মি.`, `${toBn(d - 1)} সে.মি.`], i)
        : makeChoices(
            `${toBn(2 * (h + w))} মি. ও ${toBn(h * w)} বর্গমি.`,
            [
              `${toBn(h + w)} মি. ও ${toBn(h * w)} বর্গমি.`,
              `${toBn(2 * (h + w))} মি. ও ${toBn(h * w + 20)} বর্গমি.`,
              `${toBn(2 * (h + w) + 4)} মি. ও ${toBn(h * w - 10)} বর্গমি.`,
            ],
            i + 1
          ),
    })
  })

  // 4c. Regular polygon interior angle sum & triangle third angle (15 Qs)
  const polySides = [3, 4, 5, 6, 7, 8, 9, 10, 12]
  polySides.forEach((n, i) => {
    const sum = (n - 2) * 180
    pushQ({
      topicId: "top_math_geom",
      statement: `একটি ${toBn(n)}-ভুজ (সুষম বহুভুজ)-এর অন্তঃকোণগুলোর সমষ্টি কত ডিগ্রি?`,
      explanation: `n-ভুজের অন্তঃকোণের সমষ্টি = (n − 2) × ১৮০° = (${toBn(n)} − 2) × ১৮০° = ${toBn(sum)}°।`,
      difficulty: 2,
      examSourceNames: MATH_SOURCES[(i + 4) % MATH_SOURCES.length]!,
      options: makeChoices(
        `${toBn(sum)}°`,
        [`${toBn(sum + 180)}°`, `${toBn(Math.max(180, sum - 180))}°`, `${toBn(n * 180)}°`],
        i + 2
      ),
    })
  })
  const triPairs: Array<[number, number]> = [[40, 60], [50, 70], [35, 85], [45, 75], [55, 65], [30, 90]]
  triPairs.forEach(([a, b], i) => {
    const c = 180 - a - b
    pushQ({
      topicId: "top_math_geom",
      statement: `একটি ত্রিভুজের দুটি কোণ ${toBn(a)}° এবং ${toBn(b)}° হলে তৃতীয় কোণটির মান কত?`,
      explanation: `ত্রিভুজের তিন কোণের সমষ্টি ১৮০°। তাই তৃতীয় কোণ = ১৮০° − (${toBn(a)}° + ${toBn(b)}°) = ${toBn(c)}°।`,
      difficulty: 1,
      examSourceNames: MATH_SOURCES[(i + 3) % MATH_SOURCES.length]!,
      options: makeChoices(`${toBn(c)}°`, [`${toBn(c + 10)}°`, `${toBn(c - 10)}°`, `${toBn(180 - a)}°`], i),
    })
  })

  // 4d. Circle area/circumference (in terms of π) & Cube volume (15 Qs)
  const radii = [2, 3, 4, 5, 6, 7, 8, 9]
  radii.forEach((r, i) => {
    pushQ({
      topicId: "top_math_geom",
      statement: `${toBn(r)} সে.মি. ব্যাসার্ধবিশিষ্ট একটি বৃত্তের ক্ষেত্রফল ও পরিধির অনুপাত কত?`,
      explanation: `ক্ষেত্রফল = πr² এবং পরিধি = 2πr। অনুপাত = πr² : 2πr = r : 2 = ${toBn(r)} : ২${r % 2 === 0 ? ` = ${toBn(r / 2)} : ১` : ""}।`,
      difficulty: 2,
      examSourceNames: MATH_SOURCES[(i + 5) % MATH_SOURCES.length]!,
      options: makeChoices(
        r % 2 === 0 ? `${toBn(r / 2)} : ১` : `${toBn(r)} : ২`,
        [
          r % 2 === 0 ? `${toBn(r)} : ১` : `${toBn(r * 2)} : ১`,
          `২ : ${toBn(r)}`,
          `১ : ${toBn(r)}`,
        ],
        i + 1
      ),
    })
  })
  const cubeSides = [2, 3, 4, 5, 6, 7, 8]
  cubeSides.forEach((s, i) => {
    const vol = s * s * s
    const sa = 6 * s * s
    pushQ({
      topicId: "top_math_geom",
      statement: `একটি ঘনকের প্রতিটি ধারের দৈর্ঘ্য ${toBn(s)} সে.মি. হলে এর সমগ্রতলের ক্ষেত্রফল কত বর্গসে.মি.?`,
      explanation: `ঘনকের সমগ্রতলের ক্ষেত্রফল = 6a² = 6 × ${toBn(s)}² = ${toBn(sa)} বর্গসে.মি.। (আয়তন = a³ = ${toBn(vol)} ঘনসে.মি.)।`,
      difficulty: 2,
      examSourceNames: MATH_SOURCES[(i + 6) % MATH_SOURCES.length]!,
      options: makeChoices(
        `${toBn(sa)} বর্গসে.মি.`,
        [`${toBn(vol)} বর্গসে.মি.`, `${toBn(4 * s * s)} বর্গসে.মি.`, `${toBn(sa + 6)} বর্গসে.মি.`],
        i
      ),
    })
  })

  // 4e. Combinations nCr & Permutations nPr (15 Qs)
  const combCases: Array<[number, number]> = [
    [5, 2], [6, 2], [6, 3], [7, 2], [7, 3], [8, 2], [8, 3], [9, 2], [10, 2], [10, 3],
    [5, 3], [4, 2], [12, 2], [11, 2], [15, 2],
  ]
  combCases.forEach(([n, r], i) => {
    const c = Math.round(fact(n) / (fact(r) * fact(n - r)))
    const p = Math.round(fact(n) / fact(n - r))
    pushQ({
      topicId: "top_math_geom",
      statement: `${toBn(n)} জন সদস্য থেকে ${toBn(r)} জনের একটি কমিটি কতভাবে গঠন করা যাবে?`,
      explanation: `সমাবেশ সূত্র: C(${toBn(n)}, ${toBn(r)}) = ${toBn(n)}! / (${toBn(r)}! × ${toBn(n - r)}!) = ${toBn(c)} ভাবে।`,
      difficulty: 2,
      examSourceNames: MATH_SOURCES[(i + 7) % MATH_SOURCES.length]!,
      options: makeChoices(
        toBn(c),
        [toBn(p), toBn(c + n), toBn(Math.max(1, c - r))],
        i + 3
      ),
    })
  })

  // ── 5. ICT Number Base Conversions (top_ict_hw: 40 Qs) ──
  const decForBin = [13, 19, 25, 29, 37, 42, 45, 53, 58, 61, 69, 75, 83, 91, 105, 117, 125, 134, 150, 173]
  decForBin.forEach((d, i) => {
    const bin = d.toString(2)
    pushQ({
      topicId: "top_ict_hw",
      statement: `দশমিক সংখ্যা (${d})₁₀ এর সঠিক বাইনারি (Binary) মান কোনটি?`,
      explanation: `${d} কে ২ দিয়ে ক্রমাগত ভাগ করে ভাগশেষ নিচ থেকে ওপরে লিখলে পাওয়া যায় (${bin})₂।`,
      difficulty: d > 80 ? 2 : 1,
      examSourceNames: ICT_SOURCES[i % ICT_SOURCES.length]!,
      options: makeChoices(
        `(${bin})₂`,
        [
          `(${(d + 1).toString(2)})₂`,
          `(${(d - 1).toString(2)})₂`,
          `(${(d + 2).toString(2)})₂`,
        ],
        i
      ),
    })
  })

  const decForHex = [26, 31, 45, 58, 74, 92, 110, 127, 143, 165, 186, 205, 222, 240, 254, 191, 175, 156, 138, 99]
  decForHex.forEach((d, i) => {
    const hex = d.toString(16).toUpperCase()
    const oct = d.toString(8)
    pushQ({
      topicId: "top_ict_hw",
      statement:
        i % 2 === 0
          ? `দশমিক সংখ্যা (${d})₁₀ এর হেক্সাডেসিমেল (Hexadecimal) রূপ কোনটি?`
          : `হেক্সাডেসিমেল সংখ্যা (${hex})₁₆ এর দশমিক (Decimal) মান কত?`,
      explanation:
        i % 2 === 0
          ? `${d} কে ১৬ দিয়ে ভাগ করলে ভাগফল ও ভাগশেষ থেকে হেক্সাডেসিমেল মান হয় (${hex})₁₆। (অক্টাল: (${oct})₈)।`
          : `স্থানীয় মানের সূত্র অনুযায়ী (${hex})₁₆ = (${d})₁₀।`,
      difficulty: 2,
      examSourceNames: ICT_SOURCES[(i + 1) % ICT_SOURCES.length]!,
      options:
        i % 2 === 0
          ? makeChoices(`(${hex})₁₆`, [`(${(d + 1).toString(16).toUpperCase()})₁₆`, `(${(d - 2).toString(16).toUpperCase()})₁₆`, `(${(d + 16).toString(16).toUpperCase()})₁₆`], i + 1)
          : makeChoices(`(${d})₁₀`, [`(${d + 16})₁₀`, `(${Math.max(10, d - 16)})₁₀`, `(${d + 10})₁₀`], i + 2),
    })
  })

  // ── 6. Mental Ability: Clock Angles, Number Series, Calendar (60 Qs) ──
  // 6a. Clock hands angle: |30H - 5.5M|, reflex folded to <= 180 (20 Qs)
  const clockTimes: Array<[number, number]> = [
    [1, 20], [2, 20], [3, 30], [4, 20], [5, 10],
    [6, 30], [7, 20], [8, 20], [9, 30], [10, 20],
    [11, 20], [2, 30], [4, 40], [5, 40], [7, 40],
    [8, 40], [10, 40], [1, 30], [3, 20], [9, 20],
  ]
  clockTimes.forEach(([h, m], i) => {
    const raw = Math.abs(30 * h - 5.5 * m)
    const angle = raw > 180 ? 360 - raw : raw
    pushQ({
      topicId: "top_mental_logic",
      statement: `ঘড়িতে যখন ${toBn(h)}টা ${toBn(m)} মিনিট বাজে, তখন ঘণ্টা ও মিনিটের কাঁটার মধ্যবর্তী ক্ষুদ্রতর কোণ কত ডিগ্রি?`,
      explanation: `সূত্র: |30H − 5.5M| = |30×${toBn(h)} − 5.5×${toBn(m)}| = |${toBn(30 * h)} − ${toBn(5.5 * m)}| = ${toBn(raw)}°${raw > 180 ? `। ক্ষুদ্রতর কোণ = ৩৬০° − ${toBn(raw)}° = ${toBn(angle)}°` : ""}।`,
      difficulty: 2,
      examSourceNames: MENTAL_SOURCES[i % MENTAL_SOURCES.length]!,
      options: makeChoices(
        `${toBn(angle)}°`,
        [
          `${toBn(angle + 10)}°`,
          `${toBn(Math.abs(angle - 10))}°`,
          `${toBn(angle + 15)}°`,
        ],
        i
      ),
    })
  })

  // 6b. Number series (20 Qs: triangular, squares, geometric, alternating diffs)
  const seriesItems: Array<{ seq: string; ans: number; wrong: number[]; exp: string }> = [
    { seq: "২, ৬, ১২, ২০, ৩০, ?", ans: 42, wrong: [40, 44, 48], exp: "পার্থক্য ক্রমশ +৪, +৬, +৮, +১০, +১২; তাই ৩০ + ১২ = ৪২।" },
    { seq: "১, ৪, ৯, ১৬, ২৫, ?", ans: 36, wrong: [32, 35, 49], exp: "ক্রমিক বর্গসংখ্যা: ১², ২², ৩², ৪², ৫², ৬² = ৩৬।" },
    { seq: "২, ৪, ৮, ১৬, ৩২, ?", ans: 64, wrong: [48, 56, 62], exp: "প্রতিটি পদ আগের পদের দ্বিগুণ: ৩২ × ২ = ৬৪।" },
    { seq: "৩, ৬, ১১, ১৮, ২৭, ?", ans: 38, wrong: [36, 39, 41], exp: "পার্থক্য ক্রমশ +৩, +৫, +৭, +৯, +১১; তাই ২৭ + ১১ = ৩৮।" },
    { seq: "১, ১, ২, ৩, ৫, ৮, ১৩, ?", ans: 21, wrong: [19, 20, 22], exp: "ফিবোনাচ্চি ধারা: প্রতিটি পদ পূর্ববর্তী দুটি পদের যোগফল (৮ + ১৩ = ২১)।" },
    { seq: "৫, ১০, ২০, ৪০, ৮০, ?", ans: 160, wrong: [120, 140, 180], exp: "প্রতিটি পদ আগের পদের ২ গুণ: ৮০ × ২ = ১৬০।" },
    { seq: "২, ৫, ১০, ১৭, ২৬, ?", ans: 37, wrong: [35, 36, 39], exp: "n² + 1 ধারা: ৬² + ১ = ৩৭।" },
    { seq: "০, ৩, ৮, ১৫, ২৪, ?", ans: 35, wrong: [33, 36, 39], exp: "n² − 1 ধারা: ৬² − ১ = ৩৫।" },
    { seq: "১, ৮, ২৭, ৬৪, ১২৫, ?", ans: 216, wrong: [196, 200, 225], exp: "ক্রমিক ঘনসংখ্যা: ১³, ২³, ৩³, ৪³, ৫³, ৬³ = ২১৬।" },
    { seq: "৪, ৯, ১৯, ৩৯, ৭৯, ?", ans: 159, wrong: [149, 158, 169], exp: "নিয়ম: (পূর্ববর্তী পদ × ২) + ১ ⇒ ৭৯ × ২ + ১ = ১৫৯।" },
    { seq: "৩, ৭, ১৫, ৩১, ৬৩, ?", ans: 127, wrong: [125, 126, 129], exp: "নিয়ম: (পূর্ববর্তী পদ × ২) + ১ ⇒ ৬৩ × ২ + ১ = ১২৭।" },
    { seq: "১০০, ৯৫, ৮৫, ৭০, ৫০, ?", ans: 25, wrong: [20, 30, 35], exp: "বিয়োগফল ক্রমশ −৫, −১০, −১৫, −২০, −২৫ ⇒ ৫০ − ২৫ = ২৫।" },
    { seq: "২, ৩, ৫, ৭, ১১, ১৩, ?", ans: 17, wrong: [15, 16, 19], exp: "এগুলো ক্রমিক মৌলিক সংখ্যা; ১৩-এর পরের মৌলিক সংখ্যা ১৭।" },
    { seq: "৬, ১১, ২১, ৩৬, ৫৬, ?", ans: 81, wrong: [76, 80, 86], exp: "পার্থক্য ক্রমশ +৫, +১০, +১৫, +২০, +২৫ ⇒ ৫৬ + ২৫ = ৮১।" },
    { seq: "১, ৩, ৭, ১৩, ২১, ?", ans: 31, wrong: [29, 30, 33], exp: "পার্থক্য +২, +৪, +৬, +৮, +১০ ⇒ ২১ + ১০ = ৩১।" },
    { seq: "৮১, ২৭, ৯, ৩, ?", ans: 1, wrong: [0, 2, 1.5], exp: "প্রতিটি পদকে ৩ দিয়ে ভাগ করা হয়েছে: ৩ / ৩ = ১।" },
    { seq: "৫, ৬, ৯, ১৪, ২১, ?", ans: 30, wrong: [28, 29, 32], exp: "পার্থক্য +১, +৩, +৫, +৭, +৯ ⇒ ২১ + ৯ = ৩০।" },
    { seq: "৭, ১৪, ২৮, ৫৬, ১১২, ?", ans: 224, wrong: [212, 220, 240], exp: "প্রতিটি পদ আগের পদের ২ গুণ: ১১২ × ২ = ২২৪।" },
    { seq: "৪, ৬, ১০, ১৬, ২৪, ?", ans: 34, wrong: [32, 36, 38], exp: "পার্থক্য +২, +৪, +৬, +৮, +১০ ⇒ ২৪ + ১০ = ৩৪।" },
    { seq: "১, ২, ৬, ২৪, ১২০, ?", ans: 720, wrong: [600, 640, 840], exp: "ক্রমিক গুণ: ×২, ×৩, ×৪, ×৫, ×৬ ⇒ ১২০ × ৬ = ৭২০ (৬!)।" },
  ]
  seriesItems.forEach((item, i) => {
    pushQ({
      topicId: "top_mental_num",
      statement: `প্রদত্ত সংখ্যা ধারাটির পরবর্তী পদ কত? ${item.seq}`,
      explanation: item.exp,
      difficulty: i >= 12 ? 2 : 1,
      examSourceNames: MENTAL_SOURCES[(i + 1) % MENTAL_SOURCES.length]!,
      options: makeChoices(
        toBn(item.ans),
        item.wrong.map((w) => toBn(w)),
        i + 1
      ),
    })
  })

  // 6c. Calendar day-of-week offset (20 Qs)
  const DAYS_BN = ["শনিবার", "রবিবার", "সোমবার", "মঙ্গলবার", "বুধবার", "বৃহস্পতিবার", "শুক্রবার"]
  const offsets = [10, 15, 20, 25, 30, 35, 45, 50, 60, 65, 72, 80, 90, 100, 120, 140, 150, 180, 200, 365]
  offsets.forEach((diff, i) => {
    const startIdx = i % 7
    const endIdx = (startIdx + diff) % 7
    const rem = diff % 7
    pushQ({
      topicId: "top_mental_logic",
      statement: `আজ ${DAYS_BN[startIdx]} হলে আজ থেকে ${toBn(diff)} দিন পর কী বার হবে?`,
      explanation: `${toBn(diff)} কে ৭ দিয়ে ভাগ করলে ভাগশেষ থাকে ${toBn(rem)}। তাই ${DAYS_BN[startIdx]} থেকে ${toBn(rem)} দিন সামনে গেলে হবে ${DAYS_BN[endIdx]}।`,
      difficulty: diff >= 90 ? 2 : 1,
      examSourceNames: MENTAL_SOURCES[(i + 2) % MENTAL_SOURCES.length]!,
      options: makeChoices(
        DAYS_BN[endIdx]!,
        [
          DAYS_BN[(endIdx + 1) % 7]!,
          DAYS_BN[(endIdx + 6) % 7]!,
          DAYS_BN[(endIdx + 2) % 7]!,
        ],
        i + 3
      ),
    })
  })

  return out
}

export const BATCH_07_MATH_MENTAL: SeedQuestionInput[] = buildBatch07()
