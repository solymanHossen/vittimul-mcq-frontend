import Image from "next/image"
import Link from "next/link"
import { ArrowRight, CirclePlay, Search } from "lucide-react"
import studentsLearning from "@/public/images/students-learning-premium.webp"

export function LandingHero() {
  return (
    <section
      lang="bn"
      aria-labelledby="hero-title"
      className="bg-linear-to-b from-card to-background"
    >
      <div className="landing-container grid items-center gap-8 py-8 sm:gap-10 sm:py-12 lg:grid-cols-[1.05fr_0.95fr] lg:gap-12 lg:py-14">
        <div className="min-w-0">
          <p className="inline-flex items-center gap-2 rounded-full bg-accent px-3.5 py-1.5 text-xs font-semibold text-accent-foreground sm:text-sm">
            <span
              aria-hidden="true"
              className="size-2 rounded-full bg-primary"
            />
            চাকরি · ভর্তি · বিষয়ভিত্তিক শেখা
          </p>

          <h1
            id="hero-title"
            className="mt-4 max-w-[18ch] font-display text-[2.4rem] leading-[1.24] font-bold tracking-normal text-balance text-foreground sm:mt-5 sm:text-[3rem] lg:text-[3.4rem] xl:text-[3.8rem]"
          >
            স্মার্টভাবে শিখুন,
            <span className="block text-primary">
              আত্মবিশ্বাসের সাথে প্রস্তুতি নিন।
            </span>
          </h1>

          <p className="mt-3 max-w-[34rem] text-sm study-copy text-pretty text-muted-foreground sm:mt-4 sm:text-base">
            বিষয়ভিত্তিক MCQ অনুশীলন, লাইভ পরীক্ষা, বিশদ ব্যাখ্যা ও রিভিশন—প্রস্তুতির
            প্রয়োজনীয় সবকিছু এক নির্ভরযোগ্য প্ল্যাটফর্মে।
          </p>

          <form
            action="/quick-practice"
            className="mt-5 flex max-w-[35rem] items-center gap-2 rounded-full border border-border bg-card p-1.5 pl-4 shadow-sm transition-[border-color,box-shadow] focus-within:border-primary focus-within:ring-2 focus-within:ring-ring/25 sm:mt-6 sm:pl-5"
          >
            <label htmlFor="landing-search" className="sr-only">
              বিষয়, পরীক্ষা বা টপিক খুঁজুন
            </label>
            <Search
              className="size-4 shrink-0 text-muted-foreground"
              aria-hidden="true"
            />
            <input
              id="landing-search"
              name="q"
              type="search"
              placeholder="বিষয়, পরীক্ষা বা টপিক খুঁজুন..."
              required
              className="h-10 min-w-0 flex-1 bg-transparent pr-1 text-sm text-foreground outline-none placeholder:text-muted-foreground sm:text-[15px]"
            />
            <button
              type="submit"
              className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:px-5"
            >
              খুঁজুন
              <ArrowRight className="size-4" aria-hidden="true" />
            </button>
          </form>

          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
            <Link
              href="/register"
              className="font-semibold text-primary underline-offset-4 hover:underline"
            >
              নতুন অ্যাকাউন্ট তৈরি করুন
            </Link>
            <Link
              href="#live-demo"
              className="inline-flex items-center gap-1.5 font-medium text-muted-foreground transition-colors hover:text-primary"
            >
              <CirclePlay className="size-4" aria-hidden="true" />
              নমুনা অনুশীলন দেখুন
            </Link>
          </div>
        </div>

        <div className="relative mx-auto aspect-[1.55/1] w-full max-w-[44rem] overflow-hidden rounded-[1.75rem] border border-border bg-muted shadow-md sm:rounded-[2.25rem] lg:ml-auto">
          <Image
            src={studentsLearning}
            alt="বই, খাতা ও ল্যাপটপ নিয়ে একসঙ্গে পড়াশোনা করছেন দুই শিক্ষার্থী"
            fill
            sizes="(min-width: 1280px) 640px, (min-width: 1024px) 48vw, (min-width: 640px) 720px, calc(100vw - 32px)"
            preload
            placeholder="blur"
            className="object-cover object-[50%_52%]"
          />
        </div>
      </div>
    </section>
  )
}
