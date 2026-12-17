import { Check, CircleDot } from "lucide-react"
import { InteractiveMcqDemo } from "@/components/interactive-mcq-demo"

const HIGHLIGHTS = [
  "নমুনা অনুশীলনে অ্যাকাউন্ট লাগবে না",
  "প্রতিটি প্রশ্নের ব্যাখ্যা ও সমাধান",
  "তাৎক্ষণিক স্কোর ও সময় গণনা",
] as const

export function LandingMcqSection() {
  return (
    <div className="grid items-center gap-10 lg:grid-cols-[0.82fr_1.22fr] lg:gap-12 xl:gap-16">
      <div className="min-w-0">
        <div className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-4 py-1.5 text-xs font-semibold text-foreground sm:py-2 sm:text-[13px]">
          <CircleDot
            className="size-3.5 shrink-0 text-primary"
            strokeWidth={2.3}
            aria-hidden="true"
          />
          <span>পড়া থেকে প্রয়োগে</span>
        </div>

        <h2
          id="demo-title"
          className="font-display mt-5 text-[2.25rem] leading-[1.16] font-bold tracking-tight text-balance text-foreground sm:text-[2.75rem] lg:text-[2.5rem] xl:text-[3.15rem]"
        >
          <span>ব্যাখ্যাসহ MCQ</span>
          <br />
          <span className="font-extrabold text-primary">অনুশীলন।</span>
        </h2>

        <p className="mt-4 max-w-[30rem] text-[15.5px] leading-[1.78] font-normal text-pretty text-muted-foreground sm:text-base xl:text-[17px]">
          একটি উত্তর বেছে নিয়ে যাচাই করুন। ঠিক হলে কেন ঠিক, ভুল হলে কোথায়
          ভুল—ব্যাখ্যা থেকেই শিখুন।
        </p>

        <ul className="mt-7 flex flex-col gap-3.5">
          {HIGHLIGHTS.map((item) => (
            <li
              key={item}
              className="flex items-center gap-3 text-[15px] font-medium text-foreground/90 sm:text-[15.5px]"
            >
              <span className="flex size-6.5 shrink-0 items-center justify-center rounded-full bg-accent/75 text-primary dark:bg-primary/15">
                <Check className="size-3.5" strokeWidth={2.5} aria-hidden="true" />
              </span>
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </div>

      <InteractiveMcqDemo />
    </div>
  )
}
