import { Anek_Bangla } from "next/font/google"
import { Check, CircleDot } from "lucide-react"
import { InteractiveMcqDemo } from "@/components/interactive-mcq-demo"
import { cn } from "@/lib/utils"

const sectionDisplay = Anek_Bangla({
  subsets: ["bengali"],
  axes: ["wdth"],
  display: "swap",
  adjustFontFallback: false,
})

const HIGHLIGHTS = [
  "নমুনা অনুশীলনে অ্যাকাউন্ট লাগবে না",
  "প্রতিটি প্রশ্নের ব্যাখ্যা ও সমাধান",
  "তাৎক্ষণিক স্কোর ও সময় গণনা",
] as const

export function LandingMcqSection() {
  return (
    <div className="grid items-center gap-10 lg:grid-cols-[0.82fr_1.22fr] lg:gap-12 xl:gap-16">
      {/* Left editorial column: eyebrow, dual-weight display headline, copy & checklist */}
      <div className="min-w-0">
        <div className="inline-flex items-center gap-2 rounded-full bg-linear-to-r from-[#eaf4ff] to-[#f4f9ff] px-4 py-1.5 text-[12.5px] font-semibold text-[#1864d4] shadow-[0_4px_14px_-4px_rgba(37,99,235,0.1)] sm:py-2 sm:text-[13px] dark:from-primary/18 dark:to-primary/8 dark:text-primary dark:shadow-none">
          <CircleDot
            className="size-3.5 shrink-0"
            strokeWidth={2.2}
            aria-hidden="true"
          />
          <span>পড়া থেকে প্রয়োগে</span>
        </div>

        <h2
          id="demo-title"
          style={{ fontVariationSettings: '"wght" 620, "wdth" 98' }}
          className={cn(
            sectionDisplay.className,
            "mt-5 text-[2.3rem] leading-[1.16] font-semibold tracking-[-0.02em] text-[#0f172a] sm:text-[2.85rem] lg:text-[2.55rem] xl:text-[3.2rem] dark:text-foreground"
          )}
        >
          <span>ব্যাখ্যাসহ MCQ</span>
          <br />
          <span
            style={{ fontVariationSettings: '"wght" 760, "wdth" 98' }}
            className="bg-linear-to-b from-[#459cff] via-[#2b82f6] to-[#1d6de4] bg-clip-text font-bold text-transparent dark:from-[#bfdbfe] dark:via-[#93c5fd] dark:to-[#60a5fa]"
          >
            অনুশীলন।
          </span>
        </h2>

        <p className="mt-5 max-w-[30rem] text-[15.5px] leading-[1.78] font-normal text-pretty text-[#475569] sm:text-[16.5px] xl:text-[17px] dark:text-muted-foreground">
          একটি উত্তর বেছে নিয়ে যাচাই করুন। ঠিক হলে কেন ঠিক, ভুল হলে কোথায় ভুল—ব্যাখ্যা
          থেকেই শিখুন।
        </p>

        <ul className="mt-7 flex flex-col gap-3.5">
          {HIGHLIGHTS.map((item) => (
            <li
              key={item}
              className="flex items-center gap-3 text-[15px] font-medium text-[#334155] sm:text-[15.5px] dark:text-foreground/90"
            >
              <Check
                className="size-4.5 shrink-0 text-[#1d6ef0] dark:text-primary"
                strokeWidth={2.3}
                aria-hidden="true"
              />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </div>

      {/* Right borderless floating interactive MCQ card */}
      <InteractiveMcqDemo />
    </div>
  )
}
