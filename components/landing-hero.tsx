import Image from "next/image"
import Link from "next/link"
import {
  ArrowRight,
  BookOpenCheck,
  ChartNoAxesCombined,
  CirclePlay,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card"
import { SITE_CHANNEL } from "@/lib/site"
import studentsTogether from "@/public/images/students-learning-together.webp"

export function LandingHero() {
  return (
    <section
      lang="bn"
      aria-labelledby="hero-title"
      className="relative isolate overflow-hidden"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 bg-radial from-accent/40 via-accent/10 to-transparent"
      />
      <div className="container mx-auto px-4 py-10 sm:px-6 sm:py-14 lg:px-8 lg:py-16">
        <div className="grid items-center gap-10 md:grid-cols-2 md:gap-8 lg:gap-12 xl:gap-16">
          <div className="min-w-0 py-2">
            <a
              href={SITE_CHANNEL.href}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex rounded-full"
              aria-label="ভিত্তিমূল YouTube চ্যানেল খুলুন"
            >
              <Badge
                variant="secondary"
                className="gap-2 px-3.5 py-2 text-sm font-medium tracking-normal"
              >
                <CirclePlay className="size-4" aria-hidden="true" />
                ভিত্তিমূলের ক্লাস থেকে, আপনার প্রস্তুতিতে
              </Badge>
            </a>
            <h1
              id="hero-title"
              className="mt-6 text-4xl leading-snug font-semibold tracking-normal text-foreground lg:text-5xl xl:text-6xl"
            >
              ক্লাসে শিখুন।
              <br />
              <span className="text-primary">নিজেকে যাচাই করুন।</span>
            </h1>
            <p className="mt-6 max-w-lg text-lg leading-loose text-muted-foreground">
              উপন্যাস, ব্যাকরণ কিংবা কোনো নতুন বিষয়—ক্লাসে যা শিখলেন, এবার তা অনুশীলন
              করুন। MCQ সমাধান, উত্তরের ব্যাখ্যা আর পরীক্ষা দিয়ে গড়ে তুলুন নিজের
              প্রস্তুতি।
            </p>
            <div className="mt-8 flex flex-col gap-3 min-[480px]:flex-row md:flex-col xl:flex-row">
              <Button asChild size="lg" className="h-14 px-6">
                <Link href="/question-bank">
                  ক্লাসের MCQ খুঁজুন
                  <ArrowRight data-icon="inline-end" />
                </Link>
              </Button>
              <Button asChild variant="outline" size="lg" className="h-14 px-6">
                <a
                  href={SITE_CHANNEL.href}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <CirclePlay data-icon="inline-start" />
                  YouTube ক্লাস দেখুন
                </a>
              </Button>
            </div>
            <Button
              asChild
              variant="link"
              className="mt-3 h-auto px-0 py-2 text-base"
            >
              <Link href="/exams">
                প্রস্তুতি যাচাই করতে পরীক্ষা দিন
                <ArrowRight data-icon="inline-end" />
              </Link>
            </Button>
            <p className="mt-5 text-sm leading-relaxed text-muted-foreground">
              বাংলা ভাষা ও সাহিত্য · ICT · গণিত · প্রতিযোগিতামূলক প্রস্তুতি
            </p>
          </div>

          <Card className="gap-0 rounded-3xl border-border/50 p-2 shadow-sm">
            <figure className="relative m-0 aspect-[4/3] overflow-hidden rounded-2xl bg-muted lg:aspect-[1.15]">
              <Image
                src={studentsTogether}
                alt="দুই শিক্ষার্থী ল্যাপটপ, বই ও নোট নিয়ে একসঙ্গে পড়া বিষয় অনুশীলন করছেন"
                fill
                sizes="(min-width: 1536px) 688px, (min-width: 1280px) 560px, (min-width: 1024px) 440px, (min-width: 768px) 328px, (min-width: 640px) 576px, 100vw"
                preload
                placeholder="blur"
                className="object-cover object-center"
              />
            </figure>
            <CardHeader className="gap-1 px-4 pt-5 pb-3 sm:px-5">
              <CardTitle
                role="heading"
                aria-level={2}
                className="text-lg font-medium tracking-normal sm:text-xl"
              >
                একটি ক্লাস। আরও পোক্ত প্রস্তুতি।
              </CardTitle>
            </CardHeader>
            <CardContent className="px-2 pb-3 sm:px-3">
              <nav aria-label="ক্লাস থেকে প্রস্তুতির ধাপ">
                <ol className="grid grid-cols-3 gap-1">
                  <li>
                    <a
                      href={SITE_CHANNEL.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex h-full flex-col items-center gap-2 rounded-2xl px-1 py-3 text-center text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
                    >
                      <CirclePlay
                        className="size-5 text-primary"
                        aria-hidden="true"
                      />
                      <span>ক্লাস দেখুন</span>
                    </a>
                  </li>
                  <li>
                    <Link
                      href="/question-bank"
                      className="flex h-full flex-col items-center gap-2 rounded-2xl px-1 py-3 text-center text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
                    >
                      <BookOpenCheck
                        className="size-5 text-primary"
                        aria-hidden="true"
                      />
                      <span>MCQ অনুশীলন</span>
                    </Link>
                  </li>
                  <li>
                    <Link
                      href="/analytics"
                      className="flex h-full flex-col items-center gap-2 rounded-2xl px-1 py-3 text-center text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
                    >
                      <ChartNoAxesCombined
                        className="size-5 text-primary"
                        aria-hidden="true"
                      />
                      <span>অগ্রগতি দেখুন</span>
                    </Link>
                  </li>
                </ol>
              </nav>
            </CardContent>
          </Card>
        </div>
      </div>
    </section>
  )
}
