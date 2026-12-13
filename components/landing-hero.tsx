import Image from "next/image"
import {
  BookOpenCheck,
  ChartNoAxesCombined,
  Compass,
  Check,
} from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card"
import { HeroGoalExplorer } from "@/components/hero-goal-explorer"
import studentsLearning from "@/public/images/students-learning-premium.webp"

export function LandingHero() {
  return (
    <section
      lang="bn"
      aria-labelledby="hero-title"
      className="relative isolate overflow-hidden"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 bg-radial-[at_80%_35%] from-accent/70 via-accent/20 to-transparent"
      />
      <div className="container mx-auto px-4 pt-9 pb-10 sm:px-6 sm:pt-12 sm:pb-14 lg:px-8 lg:py-16">
        <div className="grid items-center gap-9 md:grid-cols-2 md:gap-8 lg:gap-12 xl:gap-16">
          <div className="min-w-0 py-2">
            <Badge variant="outline" className="gap-2 px-3.5 py-2">
              <Compass className="size-4" aria-hidden="true" />
              এক প্ল্যাটফর্মে শেখা ও প্রস্তুতি
            </Badge>
            <h1
              id="hero-title"
              className="mt-6 text-3xl leading-snug font-semibold tracking-normal min-[360px]:text-4xl lg:text-5xl xl:text-6xl"
            >
              শিখুন নিজের মতো।
              <br />
              <span className="text-primary">এগিয়ে যান লক্ষ্যে।</span>
            </h1>
            <p className="mt-5 max-w-lg text-base leading-loose text-muted-foreground lg:text-lg">
              চাকরি, ভর্তি কিংবা নতুন কিছু শেখা—লক্ষ্য যেটিই হোক, শুরু হোক মজবুত ভিত্তি
              থেকে। পড়াশোনা, প্রশ্নব্যাংক, পরীক্ষা আর নিজের অগ্রগতি—সব একসঙ্গে
              ভিত্তিমূলে।
            </p>
            <HeroGoalExplorer />
            <p className="mt-6 flex items-center gap-2 text-xs leading-relaxed text-muted-foreground sm:text-sm">
              <Check
                className="size-4 shrink-0 text-primary"
                aria-hidden="true"
              />
              নিজের গতিতে শিখুন, বুঝে বুঝে এগিয়ে যান।
            </p>
          </div>

          <div className="relative min-w-0 md:pl-1 lg:pl-2">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-6 right-0 bottom-20 left-7 rounded-3xl border border-primary/15 bg-accent/20"
            />
            <figure className="relative m-0 p-2 pb-0">
              <div className="relative aspect-[5/4] overflow-hidden rounded-3xl bg-muted shadow-lg ring-8 ring-card/80 lg:aspect-[1.08]">
                <Image
                  src={studentsLearning}
                  alt="একজন নারী ও একজন পুরুষ শিক্ষার্থী শান্ত পড়ার পরিবেশে বই, নোট ও ল্যাপটপ নিয়ে একসঙ্গে শিখছেন"
                  fill
                  sizes="(min-width: 1536px) 680px, (min-width: 1280px) 552px, (min-width: 1024px) 432px, (min-width: 768px) 320px, (min-width: 640px) 576px, calc(100vw - 48px)"
                  preload
                  placeholder="blur"
                  className="object-cover object-center"
                />
              </div>
              <figcaption className="relative mx-3 -mt-8 sm:mx-5 sm:-mt-10 lg:-mt-14">
                <Card className="gap-4 border-border/60 py-5 shadow-lg">
                  <CardHeader className="gap-1 px-4 sm:px-5">
                    <p className="text-xs text-muted-foreground">
                      আপনার প্রতিদিনের শেখার জায়গা
                    </p>
                    <CardTitle className="leading-relaxed">
                      একটু শেখা। একটু চর্চা। আরও এগিয়ে যাওয়া।
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="px-4 sm:px-5">
                    <ol
                      className="grid grid-cols-3 gap-2"
                      aria-label="শেখার তিন ধাপ"
                    >
                      {[
                        { icon: BookOpenCheck, label: "বুঝে পড়ুন" },
                        { icon: Compass, label: "চর্চা করুন" },
                        { icon: ChartNoAxesCombined, label: "অগ্রগতি দেখুন" },
                      ].map(({ icon: Icon, label }, index) => (
                        <li
                          key={label}
                          className="flex flex-col gap-2 rounded-xl bg-muted/50 p-2 lg:p-3"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <Icon
                              className="size-5 text-primary"
                              aria-hidden="true"
                            />
                            <span
                              className="text-xs text-muted-foreground"
                              aria-hidden="true"
                            >
                              {["০১", "০২", "০৩"][index]}
                            </span>
                          </div>
                          <span className="text-xs leading-relaxed lg:text-sm">
                            {label}
                          </span>
                        </li>
                      ))}
                    </ol>
                  </CardContent>
                </Card>
              </figcaption>
            </figure>
          </div>
        </div>
      </div>
    </section>
  )
}
