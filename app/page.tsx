import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  CardFooter,
} from "@/components/ui/card"
import { Navbar } from "@/components/navbar"
import { LandingHero } from "@/components/landing-hero"
import { LandingExams } from "@/components/landing-exams"
import { InteractiveMcqDemo } from "@/components/interactive-mcq-demo"
import {
  ArrowRight,
  Timer,
  BookOpen,
  BarChart2,
  ShieldCheck,
  GraduationCap,
  Plus,
} from "lucide-react"

const TRACKS = [
  {
    title: "BCS preparation",
    tag: "BCS",
    description:
      "Build a strong foundation in Bangla, English, general knowledge, and the subjects in your syllabus.",
    icon: GraduationCap,
  },
  {
    title: "Bank recruitment",
    tag: "Bank",
    description:
      "Sharpen your quantitative skills, English, and analytical thinking with focused question practice.",
    icon: BarChart2,
  },
  {
    title: "Teaching & primary",
    tag: "NTRCA · Primary",
    description:
      "Give each chapter the attention it needs with subject practice, revision, and model tests.",
    icon: BookOpen,
  },
]
const CAPABILITIES = [
  {
    icon: Timer,
    title: "Practice at exam pace",
    description:
      "Timed tests and clear negative marking help you understand your performance.",
  },
  {
    icon: BookOpen,
    title: "Make learning stick",
    description:
      "Spaced reviews bring questions back when it is time to revisit them.",
  },
  {
    icon: BarChart2,
    title: "See what to work on",
    description:
      "Explore your accuracy, topic mastery, and the impact of guessed answers.",
  },
  {
    icon: ShieldCheck,
    title: "Understand every answer",
    description:
      "Review explanations and source references, and report questions that need attention.",
  },
]
const FAQ = [
  {
    q: "Where should I start?",
    a: "Create your account, choose an exam track, and start with a short practice session. Your dashboard brings your exams, reviews, and progress together.",
  },
  {
    q: "Can I practice in Bangla?",
    a: "Yes. The question bank supports Bangla and English content, with clear typography and explanations for comfortable reading.",
  },
  {
    q: "How does negative marking work?",
    a: "Each exam shows its marking rules before you begin. Your result separates correct answers, mistakes, skipped questions, and the effect of guesses.",
  },
  {
    q: "Can I use the platform on my phone?",
    a: "Yes. Practice, exams, reviews, and your dashboard adapt to mobile screens. You can also switch between light and dark themes.",
  },
]

export default function HomePage() {
  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <Navbar />
      <main className="flex-1">
        <LandingHero />
        <section
          id="categories"
          className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-20"
        >
          <div className="mb-10 max-w-2xl">
            <p className="mb-3 text-sm font-medium text-primary">
              Your goal. Your starting point.
            </p>
            <h2 className="text-3xl font-normal tracking-tight sm:text-4xl">
              Find a path that feels right.
            </h2>
            <p className="mt-4 text-base leading-relaxed text-muted-foreground">
              From your first question to your next big exam, make room for
              steady progress.
            </p>
          </div>
          <div className="grid gap-5 md:grid-cols-3">
            {TRACKS.map(({ icon: Icon, ...track }) => (
              <Card key={track.tag} className="h-full">
                <CardHeader>
                  <div className="mb-3 flex items-center justify-between">
                    <span className="flex size-12 items-center justify-center rounded-2xl bg-accent text-accent-foreground">
                      <Icon className="size-6" />
                    </span>
                    <Badge variant="secondary">{track.tag}</Badge>
                  </div>
                  <CardTitle className="text-2xl">{track.title}</CardTitle>
                </CardHeader>
                <CardContent className="flex-1">
                  <p className="text-base leading-relaxed text-muted-foreground">
                    {track.description}
                  </p>
                </CardContent>
                <CardFooter>
                  <Button
                    asChild
                    variant="ghost"
                    className="w-full justify-between"
                  >
                    <Link href="/register">
                      Explore this track
                      <ArrowRight data-icon="inline-end" />
                    </Link>
                  </Button>
                </CardFooter>
              </Card>
            ))}
          </div>
        </section>
        <section
          className="mx-auto max-w-7xl px-4 pb-16 sm:px-6 lg:px-8 lg:pb-20"
          aria-labelledby="start-title"
        >
          <div className="rounded-[2rem] bg-card p-7 sm:p-10">
            <h2 id="start-title" className="text-2xl font-normal sm:text-3xl">
              A simpler way to build a study habit.
            </h2>
            <div className="mt-8 grid gap-8 md:grid-cols-3">
              {[
                {
                  title: "Choose a focus",
                  text: "Pick a track, subject, or a few questions to work on.",
                },
                {
                  title: "Give it a little time",
                  text: "Take a timed test or practice at your own pace.",
                },
                {
                  title: "Learn and come back",
                  text: "Read your explanations and revisit what needs attention.",
                },
              ].map((step, i) => (
                <div key={step.title}>
                  <span className="mb-4 flex size-10 items-center justify-center rounded-full bg-accent text-accent-foreground">
                    {i + 1}
                  </span>
                  <h3 className="text-lg font-medium">{step.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                    {step.text}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>
        <section id="live-demo" className="px-4 py-16 sm:px-6 lg:py-20">
          <div className="mx-auto max-w-4xl">
            <div className="mb-10 text-center">
              <p className="mb-3 text-sm font-medium text-primary">
                Get a feel for it
              </p>
              <h2 className="text-3xl font-normal tracking-tight sm:text-4xl">
                One question can teach you a lot.
              </h2>
              <p className="mt-4 text-base leading-relaxed text-muted-foreground">
                Try the timer, choose your answer, and see the explanation. No
                account needed.
              </p>
            </div>
            <InteractiveMcqDemo />
          </div>
        </section>
        <section
          id="upcoming-exams"
          className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-20"
        >
          <div className="mb-10 flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
            <div>
              <p className="mb-3 text-sm font-medium text-primary">
                Make space for your next challenge
              </p>
              <h2 className="text-3xl font-normal tracking-tight sm:text-4xl">
                Live exams, at a glance.
              </h2>
              <p className="mt-4 text-base text-muted-foreground">
                Explore published tests and their current schedules.
              </p>
            </div>
            <Button asChild variant="outline">
              <Link href="/exams">
                All exams
                <ArrowRight data-icon="inline-end" />
              </Link>
            </Button>
          </div>
          <LandingExams />
        </section>
        <section
          id="features"
          className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-20"
        >
          <div className="mb-10 max-w-2xl">
            <p className="mb-3 text-sm font-medium text-primary">
              Thoughtful tools for real preparation
            </p>
            <h2 className="text-3xl font-normal tracking-tight sm:text-4xl">
              Less friction. More learning.
            </h2>
          </div>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {CAPABILITIES.map(({ icon: Icon, title, description }) => (
              <Card key={title}>
                <CardHeader>
                  <span className="mb-4 flex size-12 items-center justify-center rounded-2xl bg-accent text-accent-foreground">
                    <Icon className="size-6" />
                  </span>
                  <CardTitle>{title}</CardTitle>
                  <CardDescription>{description}</CardDescription>
                </CardHeader>
              </Card>
            ))}
          </div>
        </section>
        <section
          className="mx-auto max-w-4xl px-4 py-16 sm:px-6 lg:py-20"
          aria-labelledby="faq-title"
        >
          <h2
            id="faq-title"
            className="mb-8 text-3xl font-normal tracking-tight sm:text-4xl"
          >
            A few things you might be wondering.
          </h2>
          <div className="flex flex-col gap-3">
            {FAQ.map((item) => (
              <details
                key={item.q}
                className="group rounded-3xl bg-card px-6 py-5 sm:px-8"
              >
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 rounded-lg text-base font-medium [&::-webkit-details-marker]:hidden">
                  {item.q}
                  <Plus className="size-5 shrink-0 text-muted-foreground transition-transform group-open:rotate-45" />
                </summary>
                <p className="mt-4 max-w-2xl text-base leading-relaxed text-muted-foreground">
                  {item.a}
                </p>
              </details>
            ))}
          </div>
        </section>
        <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
          <div className="flex flex-col items-start justify-between gap-7 rounded-[2rem] bg-accent p-8 text-accent-foreground sm:p-12 lg:flex-row lg:items-center">
            <div>
              <h2 className="text-3xl font-normal tracking-tight sm:text-4xl">
                Your next step starts here.
              </h2>
              <p className="mt-3 text-base leading-relaxed">
                Make a little time for the future you are working towards.
              </p>
            </div>
            <Button asChild size="lg">
              <Link href="/register">
                Create your free account
                <ArrowRight data-icon="inline-end" />
              </Link>
            </Button>
          </div>
        </section>
      </main>
      <footer className="mx-auto w-full max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-8 border-t border-border pt-8 sm:flex-row">
          <div>
            <Link href="/" className="text-xl font-medium">
              Vittimul MCQ
            </Link>
            <p className="mt-2 text-sm text-muted-foreground">
              A calmer place to prepare.
            </p>
          </div>
          <nav
            aria-label="Footer"
            className="flex flex-wrap gap-x-6 gap-y-3 text-sm text-muted-foreground"
          >
            <Link href="/exams">Exams</Link>
            <Link href="/login">Sign in</Link>
            <Link href="/register">Create account</Link>
            <Link href="/dashboard">Your workspace</Link>
          </nav>
          <p className="text-sm text-muted-foreground">
            © {new Date().getFullYear()} Vittimul MCQ
          </p>
        </div>
      </footer>
    </div>
  )
}
