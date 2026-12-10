import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Navbar } from "@/components/navbar"
import { InteractiveMcqDemo } from "@/components/interactive-mcq-demo"
import { ArrowRight, Timer, BookOpen, BarChart2, ShieldCheck } from "lucide-react"

const EXAM_TRACKS = [
  {
    tag: "BCS Preliminary",
    title: "47th BCS Track",
    summary: "200-mark full model tests with -0.50 negative marking.",
    description:
      "Weekly central live exams, subject-wise question archive, and detailed textbook explanations.",
    href: "/register",
    cta: "Start BCS Track",
  },
  {
    tag: "Bank Recruitment",
    title: "Bangladesh Bank & Combined",
    summary: "Quantitative, English, Economy & ICT timed sprints.",
    description:
      "Practice under real exam pressure with instant score breakdowns and weak-topic drills.",
    href: "/register",
    cta: "Start Bank Track",
  },
  {
    tag: "NTRCA & Primary",
    title: "Teacher & Ministry Exams",
    summary: "Chapter-wise MCQs and daily spaced review.",
    description:
      "Focused daily practice sets built from past-year official questions and clear notes.",
    href: "/register",
    cta: "Start NTRCA Track",
  },
] as const

const UPCOMING_EXAMS = [
  {
    track: "BCS",
    title: "47th BCS Preliminary — Central Model Test #01",
    meta: "200 Questions · 120 Minutes · -0.50 Negative",
    schedule: "Friday, 08:00 PM",
  },
  {
    track: "BANK",
    title: "Bangladesh Bank AD — Full Mock Test",
    meta: "100 Questions · 60 Minutes · -0.25 Negative",
    schedule: "Sunday, 09:00 PM",
  },
  {
    track: "NTRCA",
    title: "19th NTRCA Preliminary — Subject Sprint",
    meta: "100 Questions · 60 Minutes · -0.50 Negative",
    schedule: "Tuesday, 08:30 PM",
  },
] as const

export default function HomePage() {
  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <Navbar />

      <main className="flex-1">
        {/* Hero */}
        <section className="mx-auto max-w-4xl px-4 pt-20 pb-20 text-center sm:px-6 md:pt-28 md:pb-24">
          <Badge variant="secondary" className="mb-6">
            BCS · Bank · NTRCA · Primary
          </Badge>
          <h1 className="text-4xl font-semibold tracking-tight text-foreground sm:text-5xl md:text-6xl">
            Prepare for competitive MCQ exams with clarity.
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-base leading-relaxed text-muted-foreground sm:text-lg">
            Take timed live model tests, review missed questions on a schedule,
            and measure your real accuracy with exact negative marking.
          </p>
          <div className="mt-10 flex flex-wrap items-center justify-center gap-4">
            <Link href="/register">
              <Button size="lg">
                Create Free Account
                <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
            <Link href="/login">
              <Button size="lg" variant="outline">
                Sign In
              </Button>
            </Link>
          </div>
        </section>

        {/* 3-Column Exam Tracks */}
        <section
          id="categories"
          className="mx-auto max-w-6xl px-4 pb-24 sm:px-6 lg:px-8"
        >
          <div className="mx-auto mb-12 max-w-2xl text-center">
            <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">
              Choose your exam track
            </h2>
            <p className="mt-3 text-base text-muted-foreground">
              Structured preparation built around official syllabus weights.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
            {EXAM_TRACKS.map((item) => (
              <div
                key={item.title}
                className="flex flex-col items-center justify-between rounded-3xl border border-border bg-secondary/40 px-8 py-10 text-center"
              >
                <div className="space-y-4">
                  <Badge variant="default">{item.tag}</Badge>
                  <h3 className="text-2xl font-semibold tracking-tight text-foreground">
                    {item.title}
                  </h3>
                  <p className="text-sm font-medium text-foreground">
                    {item.summary}
                  </p>
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    {item.description}
                  </p>
                </div>
                <Link href={item.href} className="mt-8 w-full">
                  <Button size="lg" className="w-full">
                    {item.cta}
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
              </div>
            ))}
          </div>
        </section>

        {/* Live Interactive Demo */}
        <section
          id="live-demo"
          className="border-y border-border bg-secondary/30 py-24"
        >
          <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
            <div className="mb-12 text-center">
              <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">
                Try a live MCQ question
              </h2>
              <p className="mt-3 text-base text-muted-foreground">
                Experience the countdown timer, negative marking, and instant
                explanations.
              </p>
            </div>
            <InteractiveMcqDemo />
          </div>
        </section>

        {/* Upcoming Exams */}
        <section
          id="upcoming-exams"
          className="mx-auto max-w-6xl px-4 py-24 sm:px-6 lg:px-8"
        >
          <div className="mb-12 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">
                Upcoming Live Routine
              </h2>
              <p className="mt-2 text-base text-muted-foreground">
                Join scheduled central exams and compare your rank.
              </p>
            </div>
            <Link href="/register">
              <Button size="lg" variant="outline">
                View Full Schedule
                <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
          </div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
            {UPCOMING_EXAMS.map((exam) => (
              <Card key={exam.title}>
                <CardHeader>
                  <Badge variant="outline" className="w-fit">
                    {exam.track}
                  </Badge>
                  <CardTitle className="pt-2 text-xl">{exam.title}</CardTitle>
                  <CardDescription>{exam.meta}</CardDescription>
                </CardHeader>
                <CardContent className="space-y-5">
                  <p className="text-sm font-medium text-foreground">
                    {exam.schedule}
                  </p>
                  <Link href="/register" className="block">
                    <Button size="lg" className="w-full">
                      Enroll Now
                    </Button>
                  </Link>
                </CardContent>
              </Card>
            ))}
          </div>
        </section>

        {/* Core Platform Capabilities */}
        <section
          id="features"
          className="border-t border-border bg-secondary/20 py-24"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="mx-auto mb-12 max-w-2xl text-center">
              <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">
                Built for serious preparation
              </h2>
            </div>

            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
              <Card>
                <CardHeader>
                  <Timer className="mb-2 h-5 w-5 text-foreground" />
                  <CardTitle>Timed Live Exams</CardTitle>
                  <CardDescription>
                    Server-verified timers and answer-key protection during active
                    sessions.
                  </CardDescription>
                </CardHeader>
              </Card>

              <Card>
                <CardHeader>
                  <BookOpen className="mb-2 h-5 w-5 text-foreground" />
                  <CardTitle>Spaced Review</CardTitle>
                  <CardDescription>
                    Missed questions return automatically at the right interval so
                    you remember them.
                  </CardDescription>
                </CardHeader>
              </Card>

              <Card>
                <CardHeader>
                  <BarChart2 className="mb-2 h-5 w-5 text-foreground" />
                  <CardTitle>Error Diagnostics</CardTitle>
                  <CardDescription>
                    See how guessing and second-guessing affect your real exam
                    score.
                  </CardDescription>
                </CardHeader>
              </Card>

              <Card>
                <CardHeader>
                  <ShieldCheck className="mb-2 h-5 w-5 text-foreground" />
                  <CardTitle>Verified Archive</CardTitle>
                  <CardDescription>
                    Peer-reviewed questions with clear explanations and past-exam
                    references.
                  </CardDescription>
                </CardHeader>
              </Card>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-border bg-background py-10">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 text-sm text-muted-foreground sm:flex-row sm:px-6 lg:px-8">
          <span className="font-semibold text-foreground">Vittimul MCQ</span>
          <div className="flex items-center gap-6">
            <Link href="/login" className="hover:text-foreground">
              Sign In
            </Link>
            <Link href="/register" className="hover:text-foreground">
              Register
            </Link>
            <Link href="/dashboard" className="hover:text-foreground">
              Dashboard
            </Link>
          </div>
          <span>© {new Date().getFullYear()} Vittimul MCQ</span>
        </div>
      </footer>
    </div>
  )
}
