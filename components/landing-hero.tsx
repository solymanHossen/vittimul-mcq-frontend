import Image from "next/image"
import Link from "next/link"
import { ArrowRight } from "lucide-react"
import { Button } from "@/components/ui/button"
import studentsTogether from "@/public/images/students-learning-together.webp"

export function LandingHero() {
  return (
    <section
      aria-labelledby="hero-title"
      className="relative isolate overflow-hidden"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[min(54rem,90%)] landing-corner-glow"
      />
      <div className="landing-container pt-12 pb-10 sm:pt-16 sm:pb-14 lg:pt-20 lg:pb-16">
        <div className="mx-auto max-w-5xl text-center">
          <p className="mb-5 landing-kicker">BCS · Bank · NTRCA · Primary</p>
          <h1
            id="hero-title"
            className="landing-display font-normal text-foreground"
          >
            Better practice.
            <br />
            <span className="text-primary">Stronger preparation.</span>
          </h1>
          <p className="mx-auto mt-6 max-w-2xl landing-lead text-muted-foreground">
            Live exams, focused MCQ practice, and explanations that help you
            understand. Everything you need to prepare with purpose.
          </p>
          <div className="mt-8 flex flex-col justify-center gap-3 sm:mt-9 sm:flex-row">
            <Button asChild size="lg" className="h-14 px-8">
              <Link href="/register">
                Start preparing
                <ArrowRight data-icon="inline-end" />
              </Link>
            </Button>
            <Button
              asChild
              variant="outline"
              size="lg"
              className="h-14 bg-card/70 px-8"
            >
              <Link href="#live-demo">Try a question</Link>
            </Button>
          </div>
        </div>
        <figure className="relative m-0 mt-12 aspect-[4/3] overflow-hidden rounded-3xl bg-muted sm:mt-14 sm:aspect-[1.8] lg:mt-16 lg:aspect-[2.35]">
          <Image
            src={studentsTogether}
            alt="Two students preparing together with a laptop, notebooks, and past papers in a bright library"
            fill
            sizes="(min-width: 1536px) 1472px, (min-width: 1280px) 1216px, (min-width: 1024px) 960px, (min-width: 768px) 720px, (min-width: 640px) 592px, 100vw"
            preload
            placeholder="blur"
            className="object-cover object-[center_38%]"
          />
        </figure>
      </div>
    </section>
  )
}
