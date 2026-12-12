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
      <main id="main-content" tabIndex={-1} className="flex-1">
        <LandingHero />

        <section id="categories" className="landing-container landing-section">
          <div className="mb-10 max-w-3xl sm:mb-12">
            <p className="mb-4 landing-kicker">Find your focus</p>
            <h2 className="landing-title">
              Your exam.
              <br />
              Your starting point.
            </h2>
            <p className="mt-5 max-w-2xl landing-lead text-muted-foreground">
              Choose a path built around the subjects and skills your exam
              needs.
            </p>
          </div>
          <div className="grid gap-5 lg:grid-cols-3">
            {TRACKS.map(({ icon: Icon, ...track }) => (
              <Card key={track.tag} className="h-full gap-6 py-8 sm:py-10">
                <CardHeader className="gap-5 px-7 sm:px-8">
                  <div className="flex items-center justify-between">
                    <span className="flex size-14 items-center justify-center rounded-2xl bg-accent text-accent-foreground">
                      <Icon className="size-7" aria-hidden="true" />
                    </span>
                    <Badge variant="secondary">{track.tag}</Badge>
                  </div>
                  <CardTitle
                    role="heading"
                    aria-level={3}
                    className="text-2xl font-normal sm:text-3xl"
                  >
                    {track.title}
                  </CardTitle>
                </CardHeader>
                <CardContent className="flex-1 px-7 sm:px-8">
                  <p className="text-lg leading-relaxed text-muted-foreground">
                    {track.description}
                  </p>
                </CardContent>
                <CardFooter className="bg-transparent px-7 sm:px-8">
                  <Button
                    asChild
                    variant="ghost"
                    size="lg"
                    className="w-full justify-between px-0"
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
          id="how-it-works"
          className="landing-container landing-section"
          aria-labelledby="start-title"
        >
          <div className="mb-12 max-w-3xl">
            <p className="mb-4 landing-kicker">A routine you can return to</p>
            <h2 id="start-title" className="landing-title">
              Practice. Understand.
              <br />
              Make progress.
            </h2>
          </div>
          <ol className="grid gap-8 md:grid-cols-3 lg:gap-12">
            {[
              {
                title: "Choose your focus",
                text: "Start with your exam track, a subject, or a short set of questions.",
              },
              {
                title: "Give it your attention",
                text: "Build confidence with timed tests or work through questions at your pace.",
              },
              {
                title: "Learn from your answers",
                text: "Review each explanation, revisit mistakes, and see what to work on next.",
              },
            ].map((step, i) => (
              <li key={step.title} className="border-t border-border pt-6">
                <span
                  className="mb-6 block text-4xl font-normal tracking-tight text-primary"
                  aria-hidden="true"
                >
                  0{i + 1}
                </span>
                <h3 className="text-2xl font-medium">{step.title}</h3>
                <p className="mt-3 text-lg leading-relaxed text-muted-foreground">
                  {step.text}
                </p>
              </li>
            ))}
          </ol>
        </section>

        <section id="live-demo" className="landing-container landing-section">
          <div className="grid items-center gap-10 xl:grid-cols-[0.75fr_1.25fr] xl:gap-16">
            <div className="max-w-xl">
              <p className="mb-4 landing-kicker">Try it for yourself</p>
              <h2 className="landing-title">
                One question.
                <br />A clearer understanding.
              </h2>
              <p className="mt-5 landing-lead text-muted-foreground">
                Choose an answer, check your reasoning, and learn from the
                explanation. No account needed.
              </p>
            </div>
            <InteractiveMcqDemo />
          </div>
        </section>

        <section
          id="upcoming-exams"
          className="landing-container landing-section"
        >
          <div className="mb-10 flex flex-col justify-between gap-6 sm:mb-12 lg:flex-row lg:items-end">
            <div className="max-w-3xl">
              <p className="mb-4 landing-kicker">
                Put your preparation into practice
              </p>
              <h2 className="landing-title">Find your next challenge.</h2>
              <p className="mt-5 landing-lead text-muted-foreground">
                Explore published live tests and their current schedules.
              </p>
            </div>
            <Button
              asChild
              variant="outline"
              size="lg"
              className="h-14 self-start lg:shrink-0"
            >
              <Link href="/exams">
                Explore all exams
                <ArrowRight data-icon="inline-end" />
              </Link>
            </Button>
          </div>
          <LandingExams />
        </section>

        <section id="features" className="landing-container landing-section">
          <div className="mb-10 max-w-3xl sm:mb-12">
            <p className="mb-4 landing-kicker">
              Tools that support your preparation
            </p>
            <h2 className="landing-title">
              A little structure.
              <br />A lot more clarity.
            </h2>
          </div>
          <div className="grid gap-5 md:grid-cols-2">
            {CAPABILITIES.map(({ icon: Icon, title, description }) => (
              <Card key={title} className="py-8 sm:py-10">
                <CardHeader className="gap-5 px-7 sm:px-9">
                  <span className="flex size-14 items-center justify-center rounded-2xl bg-accent text-accent-foreground">
                    <Icon className="size-7" aria-hidden="true" />
                  </span>
                  <CardTitle
                    role="heading"
                    aria-level={3}
                    className="text-2xl font-normal sm:text-3xl"
                  >
                    {title}
                  </CardTitle>
                  <CardDescription className="max-w-xl text-lg leading-relaxed">
                    {description}
                  </CardDescription>
                </CardHeader>
              </Card>
            ))}
          </div>
        </section>

        <section
          className="landing-container landing-section"
          aria-labelledby="faq-title"
        >
          <div className="grid gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16">
            <div>
              <p className="mb-4 landing-kicker">Good to know</p>
              <h2 id="faq-title" className="landing-title">
                A few questions.
                <br />
                Clear answers.
              </h2>
            </div>
            <div className="border-t border-border">
              {FAQ.map((item) => (
                <details
                  key={item.q}
                  className="group border-b border-border py-6 sm:py-7"
                >
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-5 rounded-md text-lg font-medium sm:text-xl [&::-webkit-details-marker]:hidden">
                    {item.q}
                    <Plus
                      className="size-5 shrink-0 text-muted-foreground transition-transform group-open:rotate-45"
                      aria-hidden="true"
                    />
                  </summary>
                  <p className="mt-4 max-w-2xl text-lg leading-relaxed text-muted-foreground">
                    {item.a}
                  </p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className="landing-container py-10 sm:py-12">
          <div className="relative isolate overflow-hidden rounded-3xl bg-card px-6 py-12 text-center sm:px-10 sm:py-16 lg:py-20">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 -z-10 landing-corner-glow"
            />
            <div className="mx-auto max-w-3xl">
              <h2 className="landing-title">Your next step starts here.</h2>
              <p className="mx-auto mt-5 max-w-xl landing-lead text-muted-foreground">
                Bring your ambition. Build your knowledge.
                <br className="hidden sm:block" /> Make a little progress, every
                day.
              </p>
              <Button
                asChild
                size="lg"
                className="mt-8 h-auto min-h-14 max-w-full px-6 py-3 whitespace-normal"
              >
                <Link href="/register">
                  Create your free account
                  <ArrowRight data-icon="inline-end" />
                </Link>
              </Button>
            </div>
          </div>
        </section>
      </main>
      <footer className="landing-container pt-8 pb-10 sm:pb-12">
        <div className="flex flex-col justify-between gap-7 border-t border-border pt-8 lg:flex-row lg:items-center">
          <Link href="/" className="text-2xl font-medium tracking-tight">
            Vittimul MCQ
          </Link>
          <nav
            aria-label="Footer"
            className="flex flex-wrap gap-x-6 gap-y-3 text-base text-muted-foreground"
          >
            <Link href="/exams" className="hover:text-foreground">
              Exams
            </Link>
            <Link href="/login" className="hover:text-foreground">
              Sign in
            </Link>
            <Link href="/register" className="hover:text-foreground">
              Create account
            </Link>
            <Link href="/dashboard" className="hover:text-foreground">
              Your workspace
            </Link>
          </nav>
          <p className="text-sm text-muted-foreground">
            © {new Date().getFullYear()} Vittimul MCQ
          </p>
        </div>
      </footer>
    </div>
  )
}
