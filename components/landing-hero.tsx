import Link from "next/link"
import { ArrowDown, ArrowRight, BookOpen, Lightbulb, Timer } from "lucide-react"
import { Button } from "@/components/ui/button"
import { HeroPractice } from "@/components/hero-practice"
import { cn } from "@/lib/utils"

const FEATURES = [
  {
    icon: Timer,
    title: "Make time for progress",
    description: "Build confidence with timed live exams.",
    href: "/#live-demo",
    tone: "bg-accent text-accent-foreground",
  },
  {
    icon: BookOpen,
    title: "Find your starting point",
    description: "Practice the subjects that matter to you.",
    href: "/#categories",
    tone: "bg-success-subtle text-success",
  },
  {
    icon: Lightbulb,
    title: "Let every answer teach you",
    description: "Understand the why, not just the score.",
    href: "/#features",
    tone: "bg-warning-subtle text-warning",
  },
]

export function LandingHero() {
  return (
    <section
      aria-labelledby="hero-title"
      className="landing-theme bg-background px-4 pt-8 pb-12 sm:px-6 sm:pt-12 sm:pb-16 lg:px-8 lg:pt-16 lg:pb-20"
    >
      <div className="mx-auto max-w-7xl">
        <div className="grid items-center gap-10 lg:grid-cols-[1.08fr_1fr] lg:gap-16">
          <div className="max-w-xl py-2 lg:py-8">
            <p className="mb-6 text-sm font-medium text-muted-foreground">
              BCS · Bank · NTRCA · Primary
            </p>
            <h1
              id="hero-title"
              className="text-[clamp(2.75rem,5.6vw,5rem)] leading-[1.08] font-normal tracking-[-0.045em]"
            >
              A clearer way
              <br />
              <span className="text-primary">to prepare.</span>
            </h1>
            <p className="mt-6 max-w-md text-lg leading-relaxed text-muted-foreground sm:text-xl">
              Live exams, focused practice, and explanations that make sense.
              Take your next step with confidence.
            </p>
            <div className="mt-8 flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
              <Button asChild size="lg">
                <Link href="/register">
                  Get started for free
                  <ArrowRight data-icon="inline-end" />
                </Link>
              </Button>
              <Button asChild variant="ghost" size="lg">
                <Link href="#hero-practice">
                  Try a question
                  <ArrowDown data-icon="inline-end" />
                </Link>
              </Button>
            </div>
            <p className="mt-5 text-sm text-muted-foreground">
              A little practice today. A stronger you tomorrow.
            </p>
          </div>
          <HeroPractice />
        </div>

        <div className="mt-10 grid gap-4 sm:grid-cols-3 lg:mt-14">
          {FEATURES.map(({ icon: Icon, title, description, href, tone }) => (
            <Link
              key={title}
              href={href}
              className="group flex flex-col gap-5 rounded-[1.75rem] bg-card p-6 transition-transform duration-200 hover:-translate-y-0.5 sm:p-7"
            >
              <span
                className={cn(
                  "flex size-11 items-center justify-center rounded-2xl",
                  tone
                )}
              >
                <Icon className="size-5" aria-hidden="true" />
              </span>
              <div>
                <h2 className="flex items-center justify-between gap-3 text-base font-medium">
                  {title}
                  <ArrowRight
                    className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-1"
                    aria-hidden="true"
                  />
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  {description}
                </p>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </section>
  )
}
