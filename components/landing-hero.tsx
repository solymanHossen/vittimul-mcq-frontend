import Image from "next/image"
import { Alkatra } from "next/font/google"
import {
  BookOpenCheck,
  ChartNoAxesCombined,
  Check,
  Compass,
} from "lucide-react"
import { cn } from "@/lib/utils"
import { HeroGoalExplorer } from "@/components/hero-goal-explorer"
import studentsLearning from "@/public/images/students-learning-premium.webp"

const heroDisplayFont = Alkatra({
  subsets: ["bengali"],
  weight: ["500", "600", "700"],
  display: "swap",
  preload: false,
  adjustFontFallback: false,
})

const LEARNING_STEPS = [
  { icon: BookOpenCheck, step: "০১", label: "বুঝে পড়ুন" },
  { icon: Compass, step: "০২", label: "চর্চা করুন" },
  { icon: ChartNoAxesCombined, step: "০৩", label: "অগ্রগতি দেখুন" },
]

export function LandingHero() {
  return (
    <section
      lang="bn"
      aria-labelledby="hero-title"
      className="relative isolate overflow-hidden bg-linear-to-br from-background via-background to-primary/[0.04]"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 bg-radial-[at_78%_28%] from-primary/[0.08] via-accent/20 to-transparent"
      />

      <div className="container mx-auto px-4 pt-8 pb-12 sm:px-6 sm:pt-12 sm:pb-16 lg:px-8 lg:py-16 xl:py-20">
        <div className="grid items-center gap-10 md:grid-cols-2 md:gap-8 lg:gap-12 xl:gap-16">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-2 rounded-full bg-linear-to-r from-primary/[0.11] via-primary/[0.06] to-transparent px-3.5 py-1.5 text-xs font-medium text-primary sm:text-sm">
              <span
                className="size-1.5 shrink-0 rounded-full bg-primary"
                aria-hidden="true"
              />
              <span>এক প্ল্যাটফর্মে শেখা ও প্রস্তুতি</span>
            </div>

            <h1
              id="hero-title"
              className={cn(
                heroDisplayFont.className,
                "mt-5 text-[2.15rem] leading-[1.3] font-semibold tracking-normal min-[380px]:text-[2.6rem] lg:text-[3.25rem] xl:text-[3.75rem]"
              )}
            >
              শিখুন নিজের মতো।
              <br />
              <span className="inline-block bg-linear-to-r from-primary to-primary/75 bg-clip-text py-1 text-transparent">
                এগিয়ে যান লক্ষ্যে।
              </span>
            </h1>

            <p className="mt-4 max-w-lg text-[15px] leading-[1.8] text-muted-foreground sm:text-base lg:text-[17px]">
              চাকরি, ভর্তি কিংবা নতুন কিছু শেখা—লক্ষ্য যেটিই হোক, শুরু হোক মজবুত
              ভিত্তি থেকে। পড়াশোনা, প্রশ্নব্যাংক, পরীক্ষা আর নিজের অগ্রগতি—সব
              একসঙ্গে ভিত্তিমূলে।
            </p>

            <HeroGoalExplorer />

            <p className="mt-5 flex items-center gap-2.5 text-xs text-muted-foreground sm:text-sm">
              <span className="inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-linear-to-br from-primary/15 to-primary/5 text-primary">
                <Check className="size-3" aria-hidden="true" />
              </span>
              নিজের গতিতে শিখুন, বুঝে বুঝে এগিয়ে যান।
            </p>
          </div>

          <div className="min-w-0">
            <figure className="m-0 rounded-3xl bg-linear-to-br from-card via-card to-primary/[0.055] p-3 shadow-sm sm:p-3.5">
              <div className="relative aspect-[5/4] overflow-hidden rounded-[22px] bg-muted lg:aspect-[1.08]">
                <Image
                  src={studentsLearning}
                  alt="একজন নারী ও একজন পুরুষ শিক্ষার্থী শান্ত পড়ার পরিবেশে বই, নোট ও ল্যাপটপ নিয়ে একসঙ্গে শিখছেন"
                  fill
                  sizes="(min-width: 1536px) 640px, (min-width: 1280px) 540px, (min-width: 1024px) 440px, (min-width: 768px) 340px, (min-width: 640px) 560px, calc(100vw - 48px)"
                  preload
                  placeholder="blur"
                  className="object-cover object-center"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/10 via-transparent to-transparent"
                />
              </div>

              <figcaption className="mt-3">
                <ol
                  className="grid grid-cols-3 gap-2.5"
                  aria-label="শেখার তিন ধাপ"
                >
                  {LEARNING_STEPS.map(({ icon: Icon, step, label }) => (
                    <li
                      key={label}
                      className="group flex flex-col gap-2.5 rounded-2xl bg-linear-to-br from-card via-card to-primary/[0.05] p-3 shadow-xs transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:-translate-y-0.5 hover:to-primary/[0.11] hover:shadow-md sm:p-3.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex size-8 items-center justify-center rounded-xl bg-secondary/80 text-primary transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover:scale-110 group-hover:bg-linear-to-br group-hover:from-primary group-hover:to-primary/80 group-hover:text-primary-foreground">
                          <Icon
                            className="size-4"
                            strokeWidth={1.85}
                            aria-hidden="true"
                          />
                        </span>
                        <span
                          className="text-[11px] font-medium text-muted-foreground"
                          aria-hidden="true"
                        >
                          {step}
                        </span>
                      </div>
                      <span className="text-xs font-medium text-foreground sm:text-sm">
                        {label}
                      </span>
                    </li>
                  ))}
                </ol>
              </figcaption>
            </figure>
          </div>
        </div>
      </div>
    </section>
  )
}
