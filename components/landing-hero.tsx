import Image from "next/image"
import Link from "next/link"
import {
  ArrowRight,
  Check,
  ChevronRight,
  CirclePlay,
  ClipboardCheck,
  GraduationCap,
  Layers,
  Play,
} from "lucide-react"
import studentsLearning from "@/public/images/students-learning-premium.webp"

function SpeechMicIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 28 28"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <rect
        x="6.5"
        y="4.5"
        width="6.5"
        height="11.5"
        rx="3.25"
        stroke="currentColor"
        strokeWidth="2.1"
      />
      <path
        d="M3.5 12.8C3.5 16.3 6.3 19 9.75 19C13.2 19 16 16.3 16 12.8"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
      <path
        d="M9.75 19V23M6.75 23H12.75"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
      <path
        d="M19 11.5V16.5M22 9V19M24.8 12.5V15.5"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
    </svg>
  )
}

const FEATURE_CARDS = [
  {
    title: "কোর্স ও শিক্ষাসামগ্রী",
    subtitle: "নিজের গতিতে শিখুন",
    tag: "শেখা",
    href: "/study-materials",
    renderIcon: () => (
      <GraduationCap className="size-6" strokeWidth={1.9} aria-hidden="true" />
    ),
  },
  {
    title: "লাইভ মডেল টেস্ট",
    subtitle: "সময়ের মধ্যে অনুশীলন",
    tag: "পরীক্ষা",
    href: "/exams",
    renderIcon: () => (
      <ClipboardCheck className="size-6" strokeWidth={1.9} aria-hidden="true" />
    ),
  },
  {
    title: "স্মার্ট রিভিশন",
    subtitle: "দীর্ঘদিন মনে রাখুন",
    tag: "FSRS",
    href: "/practice",
    renderIcon: () => (
      <Layers className="size-6" strokeWidth={1.9} aria-hidden="true" />
    ),
  },
  {
    title: "কথায় কথায় শেখা",
    subtitle: "AI টিউটরের সঙ্গে চর্চা",
    tag: "AI টিউটর",
    href: "/ai-tutor",
    renderIcon: () => <SpeechMicIcon className="size-6" />,
  },
] as const

const PROOF_METRICS = [
  "১০,০০০+ ব্যাখ্যাসহ প্রশ্ন",
  "সময়সহ লাইভ মডেল টেস্ট",
  "তাৎক্ষণিক উত্তর বিশ্লেষণ",
] as const

export function LandingHero() {
  return (
    <section
      lang="bn"
      aria-labelledby="hero-title"
      className="bg-linear-to-b from-card to-background"
    >
      <div className="landing-container py-12 sm:py-16 lg:py-20">
        <div className="grid items-center gap-10 lg:grid-cols-[1.08fr_0.92fr] lg:gap-12 xl:gap-16">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-2 rounded-full border border-border bg-background px-4 py-2 text-xs font-semibold text-foreground sm:text-sm">
              <span
                aria-hidden="true"
                className="size-2 rounded-full bg-success"
              />
              <span>চাকরি · ভর্তি · বিষয়ভিত্তিক শেখা</span>
            </div>

            <h1
              id="hero-title"
              className="mt-6 max-w-[16ch] font-display text-[2.55rem] leading-[1.24] font-bold tracking-normal text-balance text-foreground sm:text-[3.25rem] lg:text-[3.45rem] xl:text-[4rem]"
            >
              শিখুন গুছিয়ে।
              <span className="text-primary"> প্রস্তুতিতে এগিয়ে যান।</span>
            </h1>

            <p className="mt-5 max-w-[34rem] text-base study-copy text-pretty text-muted-foreground sm:text-lg">
              কোর্স, মডেল টেস্ট, স্মার্ট রিভিশন ও AI টিউটর—প্রস্তুতির প্রয়োজনীয় সবকিছু এক
              জায়গায়।
            </p>

            <div className="mt-7 flex flex-col gap-3 min-[420px]:flex-row min-[420px]:flex-wrap min-[420px]:items-center sm:mt-8">
              <Link
                href="/register"
                className="group inline-flex min-h-12.5 w-full items-center justify-center gap-2 rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground shadow-sm transition-[transform,background-color,box-shadow] duration-200 ease-out hover:-translate-y-0.5 hover:bg-primary/92 hover:shadow-md active:translate-y-0 min-[420px]:w-auto sm:px-7 sm:text-[15px]"
              >
                <Play className="size-3.5 fill-current" aria-hidden="true" />
                <span>বিনামূল্যে শেখা শুরু করুন</span>
                <ArrowRight
                  className="size-4 transition-transform duration-200 ease-out group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </Link>

              <Link
                href="#live-demo"
                className="group inline-flex min-h-12.5 w-full items-center justify-center gap-2 rounded-full border border-border bg-background px-6 text-sm font-semibold text-foreground transition-colors duration-200 ease-out hover:border-primary/40 hover:bg-accent/40 hover:text-primary min-[420px]:w-auto sm:px-7 sm:text-[15px]"
              >
                <CirclePlay
                  className="size-4 text-primary"
                  strokeWidth={1.9}
                  aria-hidden="true"
                />
                <span>নমুনা অনুশীলন দেখুন</span>
              </Link>
            </div>

            <ul className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-medium text-muted-foreground sm:text-[13px]">
              {PROOF_METRICS.map((item) => (
                <li key={item} className="inline-flex items-center gap-1.5">
                  <Check
                    className="size-3.5 shrink-0 text-primary"
                    strokeWidth={2.4}
                    aria-hidden="true"
                  />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="relative min-w-0">
            <div className="relative mx-auto aspect-[1.42/1] w-full max-w-[42rem] overflow-hidden rounded-[2rem] border border-border bg-muted shadow-lg sm:rounded-[2.5rem] lg:ml-auto">
              <Image
                src={studentsLearning}
                alt="উজ্জ্বল ঘরে বই, খাতা ও ল্যাপটপ নিয়ে একসঙ্গে পড়াশোনা করছেন দুই শিক্ষার্থী"
                fill
                sizes="(min-width: 1280px) 620px, (min-width: 1024px) 48vw, (min-width: 640px) 620px, calc(100vw - 32px)"
                preload
                placeholder="blur"
                className="object-cover object-[50%_52%]"
              />
            </div>
            <div className="pointer-events-none absolute top-3 right-3 hidden items-center gap-2 rounded-full border border-border/70 bg-card/95 px-3.5 py-2 text-xs font-semibold text-foreground shadow-sm backdrop-blur sm:inline-flex">
              <span
                aria-hidden="true"
                className="size-2 rounded-full bg-success"
              />
              <span>লাইভ মডেল টেস্ট</span>
            </div>

            <div className="pointer-events-none absolute bottom-3 left-3 hidden items-center gap-2.5 rounded-2xl border border-border/70 bg-card/95 px-3.5 py-2.5 shadow-sm backdrop-blur sm:flex">
              <span className="flex size-8 items-center justify-center rounded-xl bg-accent text-primary">
                <Layers className="size-4" aria-hidden="true" />
              </span>
              <div className="leading-tight">
                <p className="text-xs font-semibold text-foreground">
                  স্মার্ট রিভিশন
                </p>
                <p className="mt-0.5 text-[11px] font-medium text-muted-foreground">
                  FSRS প্রযুক্তিতে
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-3.5 sm:mt-12 sm:grid-cols-2 sm:gap-4 lg:mt-14 lg:grid-cols-4">
          {FEATURE_CARDS.map(({ title, subtitle, tag, href, renderIcon }) => (
            <Link
              key={href}
              href={href}
              className="group flex min-h-28 items-center gap-4 rounded-2xl border border-border bg-card p-4 shadow-xs transition-[border-color,box-shadow,background-color] duration-200 ease-out hover:border-primary/40 hover:shadow-sm sm:p-5"
            >
              <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-foreground transition-colors duration-200 ease-out group-hover:bg-primary group-hover:text-primary-foreground">
                {renderIcon()}
              </span>
              <span className="min-w-0 flex-1">
                <span className="inline-block rounded-full bg-secondary px-2 py-0.5 text-[10.5px] font-semibold text-secondary-foreground">
                  {tag}
                </span>
                <span className="mt-1 block text-[16px] study-copy leading-snug font-bold text-foreground transition-colors duration-200 ease-out group-hover:text-primary sm:text-[17px]">
                  {title}
                </span>
                <span className="mt-0.5 block text-xs study-copy text-pretty text-muted-foreground">
                  {subtitle}
                </span>
              </span>
              <ChevronRight
                className="size-4 shrink-0 text-muted-foreground/60 transition-transform duration-200 ease-out group-hover:translate-x-0.5 group-hover:text-primary motion-reduce:transform-none"
                aria-hidden="true"
              />
            </Link>
          ))}
        </div>
      </div>
    </section>
  )
}
