import Link from "next/link"
import { ArrowUp, ArrowUpRight, CirclePlay } from "lucide-react"
import { BrandLogo } from "@/components/brand-logo"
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
      { label: "প্ল্যান ও সাবস্ক্রিপশন", href: "/pricing" },
      { label: "লার্নিং কমিউনিটি", href: "/community" },
      { label: "লগইন", href: "/login" },
      { label: "আমার পড়াশোনা", href: "/dashboard" },
    ],
  },
] as const

export function LandingFooter() {
  return (
    <div className="bg-background">
      <footer
        lang="bn"
        aria-label="ভিত্তিমূলের পরিচিতি ও প্রয়োজনীয় লিংক"
        className="relative isolate overflow-hidden bg-brand-navy text-brand-navy-foreground"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 bg-radial-[at_0%_0%] from-brand-sky/20 via-transparent to-transparent"
        />
        <div className="mx-auto w-full max-w-(--site-container-max) px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-6 py-7 sm:py-8 md:flex-row md:items-center">
            <Link
              href="/"
              className="inline-flex w-fit items-center rounded-xl transition-opacity duration-200 hover:opacity-90"
              aria-label="ভিত্তিমূল MCQ হোম"
            >
              <BrandLogo size="lg" onDarkSurface />
            </Link>
            <a
              href={SITE_CHANNEL.href}
              target="_blank"
              rel="noopener noreferrer"
              className="group flex w-fit items-center gap-3 rounded-xl bg-brand-navy-foreground/10 px-4 py-3 transition-colors hover:bg-brand-navy-foreground/15"
            >
              <CirclePlay
                className="size-6 shrink-0 text-brand-sky"
                aria-hidden="true"
              />
              <span>
                <span className="block text-base font-bold">
                  ভিত্তিমূলের YouTube ক্লাস
                </span>
                <span className="mt-1 block text-sm text-brand-navy-foreground/75">
                  {SITE_CHANNEL.handle}
                </span>
              </span>
              <ArrowUpRight
                className="ml-3 size-4 shrink-0 text-brand-navy-foreground/75"
                aria-hidden="true"
              />
            </a>
          </div>
          <div className="grid gap-10 py-9 sm:py-11 lg:grid-cols-[1fr_1.5fr] lg:gap-16">
            <div className="max-w-md">
              <p className="text-3xl leading-[1.45] font-extrabold sm:text-4xl">
                নিজের গতিতে শিখুন।
                <br />
                নিজের লক্ষ্যে এগিয়ে যান।
              </p>
              <p className="mt-4 max-w-sm text-lg leading-relaxed font-medium text-brand-navy-foreground/75">
                চাকরি, ভর্তি কিংবা নতুন কোনো বিষয়—পড়াশোনা, প্রশ্নের অনুশীলন আর পরীক্ষা
                দিয়ে মজবুত হোক আপনার শেখার ভিত্তি।
              </p>
            </div>
            <div className="grid grid-cols-2 gap-x-6 gap-y-8 sm:grid-cols-3">
              {FOOTER_GROUPS.map((group) => (
                <nav key={group.title} aria-label={group.title}>
                  <p className="mb-4 text-lg font-bold text-brand-navy-foreground">
                    {group.title}
                  </p>
                  <ul className="flex flex-col gap-1">
                    {group.links.map((link) => (
                      <li key={link.href}>
                        <Link
                          href={link.href}
                          className="inline-flex min-h-11 items-center rounded-md py-2 text-lg leading-relaxed font-medium text-brand-navy-foreground/75 underline-offset-4 transition-colors hover:text-brand-sky hover:underline"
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
          <div className="flex flex-col justify-between gap-4 border-t border-brand-navy-foreground/10 py-5 text-sm leading-relaxed text-brand-navy-foreground/75 sm:flex-row sm:items-center">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
              <p>© {new Date().getFullYear()} ভিত্তিমূল MCQ। সর্বস্বত্ব সংরক্ষিত।</p>
              <nav
                aria-label="আইনগত নীতিমালা"
                className="flex flex-wrap items-center gap-x-4 gap-y-1"
              >
                <Link
                  href="/privacy"
                  className="underline-offset-4 transition-colors hover:text-brand-sky hover:underline"
                >
                  গোপনীয়তা নীতি
                </Link>
                <Link
                  href="/terms"
                  className="underline-offset-4 transition-colors hover:text-brand-sky hover:underline"
                >
                  শর্তাবলি
                </Link>
                <Link
                  href="/refund-policy"
                  className="underline-offset-4 transition-colors hover:text-brand-sky hover:underline"
                >
                  রিফান্ড নীতি
                </Link>
              </nav>
            </div>
            <a
              href="#main-content"
              className="inline-flex min-h-11 w-fit items-center gap-2 rounded-md py-2 transition-colors hover:text-brand-sky"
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
