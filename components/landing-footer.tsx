import Link from "next/link"
import { ArrowUp, ArrowUpRight, BookOpen, CirclePlay } from "lucide-react"
import { Separator } from "@/components/ui/separator"
import { SITE_CHANNEL } from "@/lib/site"

const FOOTER_GROUPS = [
  {
    title: "শেখার উপকরণ",
    links: [
      { label: "বিষয়ভিত্তিক পড়াশোনা", href: "/study-materials" },
      { label: "প্রশ্নব্যাংক", href: "/question-bank" },
      { label: "দ্রুত অনুশীলন", href: "/quick-practice" },
    ],
  },
  {
    title: "নিজের প্রস্তুতি",
    links: [
      { label: "পরীক্ষা ও মডেল টেস্ট", href: "/exams" },
      { label: "পুনরায় অনুশীলন", href: "/practice" },
      { label: "অগ্রগতির বিশ্লেষণ", href: "/analytics" },
    ],
  },
  {
    title: "সঙ্গে থাকুন",
    links: [
      { label: "লার্নিং কমিউনিটি", href: "/community" },
      { label: "লগইন", href: "/login" },
      { label: "আমার পড়াশোনা", href: "/dashboard" },
    ],
  },
] as const

export function LandingFooter() {
  return (
    <div className="bg-[#f2f7ff] dark:bg-background">
      <footer
        lang="bn"
        aria-label="ভিত্তিমূলের পরিচিতি ও প্রয়োজনীয় লিংক"
        className="dark relative isolate overflow-hidden rounded-t-3xl border-t border-border/60 bg-background text-foreground"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 bg-radial-[at_0%_0%] from-accent/30 via-transparent to-transparent"
        />
        <div className="landing-container">
          <div className="flex flex-col justify-between gap-6 border-b border-border/60 py-8 sm:py-10 md:flex-row md:items-center">
            <Link
              href="/"
              className="inline-flex w-fit items-center gap-3.5 rounded-xl"
              aria-label="ভিত্তিমূল MCQ হোম"
            >
              <span className="flex size-12 items-center justify-center rounded-2xl border border-primary/25 bg-accent/40 text-primary">
                <BookOpen className="size-6" aria-hidden="true" />
              </span>
              <span className="flex flex-col gap-1">
                <span className="text-2xl font-semibold tracking-normal sm:text-3xl">
                  ভিত্তিমূল{" "}
                  <span lang="en" className="text-sm font-medium text-primary">
                    MCQ
                  </span>
                </span>
                <span className="text-xs text-muted-foreground sm:text-sm">
                  শেখা ও প্রস্তুতির এক ঠিকানা
                </span>
              </span>
            </Link>
            <a
              href={SITE_CHANNEL.href}
              target="_blank"
              rel="noopener noreferrer"
              className="group flex w-fit items-center gap-3 rounded-2xl border border-border/70 bg-card/60 px-4 py-3 transition-colors hover:border-primary/40 hover:bg-accent/20"
            >
              <CirclePlay
                className="size-6 shrink-0 text-primary"
                aria-hidden="true"
              />
              <span>
                <span className="block text-sm font-medium">
                  ভিত্তিমূলের YouTube ক্লাস
                </span>
                <span className="mt-1 block text-xs text-muted-foreground">
                  {SITE_CHANNEL.handle}
                </span>
              </span>
              <ArrowUpRight
                className="ml-3 size-4 shrink-0 text-muted-foreground"
                aria-hidden="true"
              />
            </a>
          </div>
          <div className="grid gap-10 py-10 sm:py-12 lg:grid-cols-[1fr_1.6fr] lg:gap-20">
            <div className="max-w-sm">
              <p className="text-xl leading-relaxed font-medium sm:text-2xl">
                নিজের গতিতে শিখুন।
                <br />
                নিজের লক্ষ্যে এগিয়ে যান।
              </p>
              <p className="mt-4 max-w-xs text-sm leading-loose text-muted-foreground">
                চাকরি, ভর্তি কিংবা নতুন কোনো বিষয়—পড়াশোনা, প্রশ্নের অনুশীলন আর পরীক্ষা
                দিয়ে মজবুত হোক আপনার শেখার ভিত্তি।
              </p>
            </div>
            <div className="grid grid-cols-2 gap-x-6 gap-y-8 sm:grid-cols-3">
              {FOOTER_GROUPS.map((group) => (
                <nav key={group.title} aria-label={group.title}>
                  <p className="mb-4 text-sm font-semibold text-foreground">
                    {group.title}
                  </p>
                  <ul className="flex flex-col gap-1">
                    {group.links.map((link) => (
                      <li key={link.href}>
                        <Link
                          href={link.href}
                          className="inline-flex min-h-11 items-center rounded-md py-2 text-sm leading-relaxed text-muted-foreground underline-offset-4 transition-colors hover:text-primary hover:underline"
                        >
                          {link.label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </nav>
              ))}
            </div>
          </div>
          <Separator className="opacity-60" />
          <div className="flex flex-col justify-between gap-3 py-5 text-xs leading-relaxed text-muted-foreground sm:flex-row sm:items-center sm:text-sm">
            <p>© 2026 ভিত্তিমূল MCQ। সর্বস্বত্ব সংরক্ষিত।</p>
            <a
              href="#main-content"
              className="inline-flex min-h-11 w-fit items-center gap-2 rounded-md py-2 transition-colors hover:text-primary"
            >
              উপরে ফিরুন
              <ArrowUp className="size-4" aria-hidden="true" />
            </a>
          </div>
        </div>
      </footer>
    </div>
  )
}
