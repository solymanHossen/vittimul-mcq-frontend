import Image from "next/image"
import Link from "next/link"
import {
  ArrowRight,
  BookOpenCheck,
  ChartNoAxesCombined,
  Compass,
  Check,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card"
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
        className="pointer-events-none absolute inset-0 -z-10 bg-radial-[at_70%_40%] from-accent/60 via-accent/20 to-transparent"
      />
      <div className="container mx-auto px-4 py-10 sm:px-6 sm:py-14 lg:px-8 lg:py-16">
        <div className="grid items-center gap-10 md:grid-cols-2 md:gap-8 lg:gap-12 xl:gap-16">
          <div className="min-w-0 py-2">
            <Badge variant="secondary" className="gap-2 px-4 py-2">
              <Compass aria-hidden="true" />
              চাকরি, ভর্তি ও প্রতিদিনের শেখা
            </Badge>
            <h1
              id="hero-title"
              className="mt-6 text-4xl leading-snug font-semibold tracking-normal text-foreground lg:text-5xl xl:text-6xl"
            >
              ভিত মজবুত হোক।
              <br />
              <span className="text-primary">লক্ষ্য কাছে আসুক।</span>
            </h1>
            <p className="mt-6 max-w-lg text-lg leading-loose text-muted-foreground">
              চাকরির প্রস্তুতি, বিশ্ববিদ্যালয়ে ভর্তি কিংবা নতুন কিছু শেখা—আপনার প্রতিটি
              লক্ষ্যে পাশে ভিত্তিমূল। পড়ুন, MCQ অনুশীলন করুন, পরীক্ষা দিন আর নিজের
              অগ্রগতি বুঝে এগিয়ে যান।
            </p>
            <div className="mt-8 flex flex-col gap-3 min-[480px]:flex-row md:flex-col xl:flex-row">
              <Button asChild size="lg" className="h-14 px-6">
                <Link href="/register">
                  শেখা শুরু করুন
                  <ArrowRight data-icon="inline-end" />
                </Link>
              </Button>
              <Button asChild variant="outline" size="lg" className="h-14 px-6">
                <Link href="#categories">আপনার লক্ষ্য বেছে নিন</Link>
              </Button>
            </div>
            <Button asChild variant="link" className="mt-3 h-auto px-0 py-2">
              <Link href="#live-demo">
                আগে একটু অনুশীলন করে দেখুন
                <ArrowRight data-icon="inline-end" />
              </Link>
            </Button>
            <ul
              className="mt-7 flex flex-wrap gap-x-5 gap-y-3 text-sm text-muted-foreground"
              aria-label="শেখার সুবিধা"
            >
              {["বিষয়ভিত্তিক অনুশীলন", "ব্যাখ্যাসহ উত্তর", "নিজের গতিতে শেখা"].map(
                (item) => (
                  <li key={item} className="flex items-center gap-2">
                    <Check className="size-4 text-primary" aria-hidden="true" />
                    {item}
                  </li>
                )
              )}
            </ul>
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
                ছোট ছোট চেষ্টায়, বড় লক্ষ্যের দিকে।
              </CardTitle>
            </CardHeader>
            <CardContent className="px-2 pb-3 sm:px-3">
              <nav aria-label="শেখা থেকে প্রস্তুতির ধাপ">
                <ol className="grid grid-cols-3 gap-1">
                  <li>
                    <Link
                      href="/study-materials"
                      className="flex h-full flex-col items-center gap-2 rounded-2xl px-1 py-3 text-center text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
                    >
                      <BookOpenCheck
                        className="size-5 text-primary"
                        aria-hidden="true"
                      />
                      <span>পড়ুন ও বুঝুন</span>
                    </Link>
                  </li>
                  <li>
                    <Link
                      href="/question-bank"
                      className="flex h-full flex-col items-center gap-2 rounded-2xl px-1 py-3 text-center text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
                    >
                      <Compass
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
