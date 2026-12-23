import { Check, CircleDot } from "lucide-react"
import { InteractiveMcqDemo } from "@/components/interactive-mcq-demo"

const HIGHLIGHTS = [
  "নমুনা অনুশীলনে অ্যাকাউন্ট লাগবে না",
  "প্রতিটি প্রশ্নের ব্যাখ্যা ও সমাধান",
  "তাৎক্ষণিক স্কোর ও সময় গণনা",
] as const

export function LandingMcqSection() {
  return (
    <div className="grid items-start gap-8 lg:grid-cols-[0.75fr_1.25fr] lg:gap-14">
      <div className="flex flex-col gap-6 lg:pt-6">
        <div>
          <div className="inline-flex items-center gap-2 text-sm font-bold text-primary">
            <CircleDot className="size-3.5 shrink-0" aria-hidden="true" />
            <span>পড়া থেকে প্রয়োগে</span>
          </div>
          <h2 id="demo-title" className="mt-3 font-display text-3xl leading-tight font-extrabold tracking-tight text-balance text-foreground sm:text-4xl lg:text-5xl">
            শুধু পড়া নয়, বুঝে অনুশীলন।
          </h2>
          <p className="mt-4 max-w-2xl text-lg leading-relaxed text-foreground/65 sm:text-lg">
            উত্তর বেছে সঙ্গে সঙ্গে যাচাই করুন—সঠিক বা ভুল, প্রতিটি উত্তর থেকেই শিখুন।
          </p>
        </div>
        <ul className="flex flex-col gap-4">
          {HIGHLIGHTS.map((item) => (
            <li
              key={item}
              className="inline-flex items-center gap-2.5 text-lg font-medium text-muted-foreground"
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
