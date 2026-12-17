import { Check, CircleDot } from "lucide-react"
import { InteractiveMcqDemo } from "@/components/interactive-mcq-demo"

const HIGHLIGHTS = [
  "নমুনা অনুশীলনে অ্যাকাউন্ট লাগবে না",
  "প্রতিটি প্রশ্নের ব্যাখ্যা ও সমাধান",
  "তাৎক্ষণিক স্কোর ও সময় গণনা",
] as const

export function LandingMcqSection() {
  return (
    <div>
      <div className="mb-5 flex flex-col justify-between gap-3 sm:mb-6 sm:flex-row sm:items-end">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-primary sm:text-sm">
            <CircleDot className="size-3.5 shrink-0" aria-hidden="true" />
            <span>পড়া থেকে প্রয়োগে</span>
          </div>
          <h2
            id="demo-title"
            className="mt-2 font-display text-2xl leading-tight font-bold tracking-normal text-balance text-foreground sm:text-[1.8rem]"
          >
            ব্যাখ্যাসহ MCQ অনুশীলন
          </h2>
          <p className="mt-2 max-w-2xl text-sm study-copy text-pretty text-muted-foreground">
            উত্তর বেছে সঙ্গে সঙ্গে যাচাই করুন—সঠিক বা ভুল, প্রতিটি উত্তর থেকেই শিখুন।
          </p>
        </div>
        <ul className="flex flex-wrap gap-x-4 gap-y-2 sm:justify-end">
          {HIGHLIGHTS.map((item) => (
            <li
              key={item}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground"
            >
              <Check
                className="size-3.5 shrink-0 text-primary"
                strokeWidth={2.5}
                aria-hidden="true"
              />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </div>

      <InteractiveMcqDemo />
    </div>
  )
}
