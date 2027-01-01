import {
  CARD_SURFACE_CLASS,
  CARD_INTERACTIVE_CLASS,
} from "@/components/ui/card-styles"
import { cn } from "@/lib/utils"

import Image from "next/image"
import Link from "next/link"
import { ArrowUpRight, BookOpen, Check, CirclePlay, Layers } from "lucide-react"
import studentsLearning from "@/public/images/vittimul-students-blue-hero.webp"

const LEARNING_STEPS = [
  {
    title: "বুঝে পড়ুন",
    description: "বিষয়ভিত্তিক শিক্ষাসামগ্রী",
    icon: BookOpen,
    href: "/study-materials",
  },
  {
    title: "নিজেকে যাচাই করুন",
    description: "MCQ ও লাইভ পরীক্ষা",
    icon: Layers,
    href: "/quick-practice",
  },
] as const

export function LandingHero() {
  return (
    <section lang="bn" aria-labelledby="hero-title" className="bg-background">
      <div className="mx-auto w-full max-w-(--site-container-max) px-4 sm:px-6 lg:px-8 py-8 sm:py-12 lg:py-14">
        <div className="grid items-center gap-9 sm:gap-12 lg:grid-cols-[0.94fr_1.06fr] lg:gap-10 xl:gap-14">
          <div className="min-w-0 lg:py-5">
            <h1
              id="hero-title"
              className="font-display text-[clamp(2.65rem,5.05vw,5rem)] leading-[1.25] font-extrabold tracking-[-0.035em] text-foreground"
            >
              প্রস্তুতি হোক
              <span className="mt-1 block text-primary">নিজের গতিতে।</span>
              <span className="mt-1 block">সাফল্য নিজের হাতে।</span>
            </h1>
            <div
              aria-hidden="true"
              className="mt-5 h-2 w-32 rounded-full bg-primary/25 sm:mt-6 sm:w-44"
            />
            <p className="mt-6 max-w-[33rem] text-base leading-[1.85] text-foreground/70 sm:mt-7 sm:text-lg xl:text-xl">
              চাকরি, ভর্তি কিংবা নতুন কিছু শেখা—বিষয়ভিত্তিক পড়াশোনা ও নিয়মিত অনুশীলন
              করুন এক জায়গায়।
            </p>
            <div className="mt-7 flex flex-col gap-3 sm:mt-9 sm:flex-row sm:items-center sm:gap-4 xl:gap-5">
              <Link
                href="/register"
                className="inline-flex min-h-14 shrink-0 items-center justify-center rounded-xl bg-primary px-6 py-3.5 text-base font-bold text-primary-foreground transition-colors duration-200 hover:bg-primary/90 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring xl:px-7 xl:text-lg"
              >
                বিনামূল্যে শুরু করুন
              </Link>
              <Link
                href="#live-demo"
                className="inline-flex min-h-14 items-center justify-center gap-2.5 rounded-xl px-1.5 text-sm font-bold text-foreground transition-colors duration-200 hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring xl:text-base"
              >
                <CirclePlay
                  aria-hidden="true"
                  className="size-7 shrink-0 text-primary"
                />
                আগে অনুশীলন করে দেখুন
              </Link>
            </div>
            <ul className="mt-6 flex flex-wrap gap-x-6 gap-y-3 text-sm font-medium text-foreground/65 sm:mt-7 xl:text-base">
              {["বিনামূল্যে অ্যাকাউন্ট", "নিজের অগ্রগতি দেখুন"].map((text) => (
                <li key={text} className="flex items-center gap-2">
                  <Check
                    aria-hidden="true"
                    className="size-5 shrink-0 text-primary"
                    strokeWidth={2.5}
                  />
                  {text}
                </li>
              ))}
            </ul>
          </div>

          <div className="min-w-0">
            <div className="relative aspect-[4/3] overflow-hidden rounded-[1.75rem] bg-muted sm:rounded-[2.25rem]">
              <Image
                src={studentsLearning}
                alt="বই ও ল্যাপটপ নিয়ে মনোযোগ দিয়ে একসঙ্গে পড়াশোনা করছেন দুই শিক্ষার্থী"
                fill
                sizes="(min-width: 1440px) 690px, (min-width: 1024px) 51vw, (min-width: 640px) 90vw, calc(100vw - 32px)"
                preload
                placeholder="blur"
                className="object-cover object-center"
              />
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 sm:gap-4">
              {LEARNING_STEPS.map(
                ({ title, description, icon: Icon, href }) => (
                  <Link
                    key={href}
                    href={href}
                    className={cn(
                      CARD_SURFACE_CLASS,
                      CARD_INTERACTIVE_CLASS,
                      "group flex min-w-0 items-center gap-4 p-4 ease-out focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring sm:min-h-24 sm:gap-3 xl:min-h-28 xl:gap-4 xl:p-5"
                    )}
                  >
                    <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-background text-primary">
                      <Icon
                        aria-hidden="true"
                        className="size-7"
                        strokeWidth={1.8}
                      />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-lg leading-snug font-bold text-foreground xl:text-xl">
                        {title}
                      </p>
                      <p className="mt-1 text-sm leading-relaxed text-foreground/65">
                        {description}
                      </p>
                    </div>
                    <ArrowUpRight
                      aria-hidden="true"
                      className="size-4 shrink-0 text-foreground/45 transition-colors group-hover:text-primary"
                    />
                  </Link>
                )
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
