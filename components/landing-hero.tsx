import Image from "next/image"
import Link from "next/link"
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Check,
  CirclePlay,
  Layers,
  MoveUpRight,
} from "lucide-react"
import studentsLearning from "@/public/images/students-learning-premium.webp"

const LEARNING_STEPS = [
  {
    number: "০১",
    title: "বুঝে পড়ুন",
    description: "বিষয়ভিত্তিক শিক্ষাসামগ্রী",
    icon: BookOpen,
    href: "/study-materials",
  },
  {
    number: "০২",
    title: "নিজেকে যাচাই করুন",
    description: "MCQ ও লাইভ পরীক্ষা",
    icon: Layers,
    href: "/quick-practice",
  },
] as const

export function LandingHero() {
  return (
    <section
      lang="bn"
      aria-labelledby="hero-title"
      className="relative isolate overflow-hidden border-b border-border bg-background"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 right-0 -z-10 h-[36rem] w-[48rem] rounded-full bg-accent/60 blur-[100px]"
      />
      <div className="landing-container pt-10 pb-8 sm:pt-14 sm:pb-10 lg:pt-16 lg:pb-8">
        <div className="grid items-center gap-12 lg:grid-cols-[1.08fr_1fr] lg:gap-12 xl:gap-20">
          <div className="min-w-0 pb-1 lg:pb-8">
            <p className="mb-6 flex items-center gap-3 text-xs font-bold tracking-wide text-foreground sm:mb-8 sm:text-sm">
              <span aria-hidden="true" className="h-px w-8 bg-primary" />
              ছোট ছোট অনুশীলন। বড় পরিবর্তন।
            </p>
            <h1
              id="hero-title"
              className="font-display text-[clamp(2.8rem,5.5vw,5.5rem)] leading-[1.2] font-extrabold tracking-[-0.035em] text-foreground"
            >
              প্রস্তুতি হোক
              <br />
              <span className="relative inline-block text-primary">
                নিজের গতিতে।
                <span
                  aria-hidden="true"
                  className="absolute right-0 -bottom-2 left-0 h-2 rounded-full bg-primary/15 sm:h-3"
                />
              </span>
              <span className="mt-3 block">সাফল্য নিজের হাতে।</span>
            </h1>
            <p className="mt-7 max-w-[32rem] text-base leading-[1.9] text-foreground/70 sm:mt-8 sm:text-lg">
              চাকরি, ভর্তি কিংবা নতুন কিছু শেখা—বুঝে পড়ুন, নিয়মিত অনুশীলন করুন, এগিয়ে
              যান আত্মবিশ্বাসে। আপনার প্রস্তুতির পুরো পথটাই এখন এক জায়গায়।
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-5">
              <Link
                href="/register"
                className="group inline-flex min-h-14 items-center justify-center gap-5 rounded-full bg-foreground px-7 py-4 text-base font-bold text-background transition-colors hover:bg-foreground/85"
              >
                বিনামূল্যে শুরু করুন
                <ArrowUpRight
                  aria-hidden="true"
                  className="size-5 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 motion-reduce:transform-none"
                />
              </Link>
              <Link
                href="#live-demo"
                className="inline-flex min-h-14 items-center justify-center gap-2.5 rounded-full px-3 text-sm font-bold text-foreground transition-colors hover:bg-accent"
              >
                <CirclePlay
                  aria-hidden="true"
                  className="size-6 text-primary"
                />
                আগে অনুশীলন করে দেখুন
              </Link>
            </div>
            <ul className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-xs font-medium text-foreground/65 sm:text-sm">
              {["বিনামূল্যে অ্যাকাউন্ট", "নিজের অগ্রগতি দেখুন"].map((text) => (
                <li key={text} className="flex items-center gap-1.5">
                  <Check aria-hidden="true" className="size-3.5 text-primary" />
                  {text}
                </li>
              ))}
            </ul>
          </div>

          <div className="relative min-w-0 lg:pb-5">
            <div
              className="mb-3 flex items-center justify-between px-1 text-[10px] font-bold tracking-[0.18em] text-foreground/60 sm:text-xs"
              lang="en"
            >
              <span>YOUR NEXT CHAPTER STARTS HERE</span>
              <MoveUpRight aria-hidden="true" className="size-4 text-primary" />
            </div>
            <div className="relative aspect-[1.08/1] overflow-hidden rounded-t-[6rem] rounded-br-[2rem] rounded-bl-[2rem] bg-muted sm:rounded-tl-[8rem] sm:rounded-tr-[2rem] lg:aspect-[1.02/1]">
              <Image
                src={studentsLearning}
                alt="বই ও ল্যাপটপ নিয়ে মনোযোগ দিয়ে একসঙ্গে পড়াশোনা করছেন দুই শিক্ষার্থী"
                fill
                sizes="(min-width: 1440px) 620px, (min-width: 1024px) 46vw, (min-width: 640px) 85vw, calc(100vw - 32px)"
                preload
                placeholder="blur"
                className="object-cover object-[48%_50%]"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-linear-to-t from-black/75 via-transparent to-transparent"
              />
              <div className="absolute right-5 bottom-6 left-5 flex items-end justify-between gap-4 text-white sm:right-8 sm:bottom-8 sm:left-8">
                <div>
                  <p className="mb-2 text-xs font-medium text-white/80">
                    আপনার লক্ষ্য। আপনার যাত্রা।
                  </p>
                  <p className="max-w-[15ch] text-2xl leading-snug font-bold sm:text-3xl">
                    প্রতিদিন একটু এগিয়ে,
                    <br />
                    লক্ষ্যের আরও কাছে।
                  </p>
                </div>
                <a
                  href="#categories"
                  aria-label="শেখার বিষয়গুলো দেখুন"
                  className="flex size-12 shrink-0 items-center justify-center rounded-full border border-white/50 bg-white/10 transition-colors hover:bg-white/25"
                >
                  <ArrowDown aria-hidden="true" className="size-5" />
                </a>
              </div>
            </div>
            <div className="relative mx-3 -mt-1 grid grid-cols-2 divide-x divide-border rounded-b-3xl border border-t-0 border-border bg-card sm:mx-6">
              {LEARNING_STEPS.map(
                ({ number, title, description, icon: Icon, href }) => (
                  <Link
                    key={number}
                    href={href}
                    className="group flex min-w-0 items-start gap-3 p-4 transition-colors first:rounded-bl-3xl last:rounded-br-3xl hover:bg-accent sm:p-5"
                  >
                    <span className="mt-0.5 text-[10px] font-bold text-primary">
                      {number}
                    </span>
                    <div className="min-w-0">
                      <Icon
                        aria-hidden="true"
                        className="mb-2 size-5 text-primary"
                      />
                      <p className="text-sm font-bold text-foreground">
                        {title}
                      </p>
                      <p className="mt-1 text-[11px] leading-relaxed text-foreground/65 sm:text-xs">
                        {description}
                      </p>
                    </div>
                    <ArrowUpRight
                      aria-hidden="true"
                      className="ml-auto hidden size-4 shrink-0 text-foreground/50 transition-colors group-hover:text-primary sm:block"
                    />
                  </Link>
                )
              )}
            </div>
          </div>
        </div>
        <div className="mt-10 flex flex-col gap-4 border-t border-border pt-6 sm:mt-12 sm:flex-row sm:items-center sm:justify-between lg:mt-8">
          <p className="text-sm font-semibold text-foreground/65">
            লক্ষ্য যেটাই হোক, শুরু হোক এখানেই
          </p>
          <nav
            aria-label="প্রস্তুতির ধরন"
            className="flex flex-wrap items-center gap-x-5 gap-y-2 sm:gap-x-7"
          >
            {[
              { label: "বিসিএস ও সরকারি চাকরি", href: "/question-bank" },
              { label: "বিশ্ববিদ্যালয় ভর্তি", href: "/study-materials" },
              { label: "বিষয়ভিত্তিক অনুশীলন", href: "/quick-practice" },
            ].map((item) => (
              <Link
                key={item.label}
                href={item.href}
                className="inline-flex min-h-11 items-center gap-2 text-xs font-bold text-foreground transition-colors hover:text-primary sm:text-sm"
              >
                {item.label}
                <ArrowRight
                  aria-hidden="true"
                  className="size-3.5 text-primary"
                />
              </Link>
            ))}
          </nav>
        </div>
      </div>
    </section>
  )
}
