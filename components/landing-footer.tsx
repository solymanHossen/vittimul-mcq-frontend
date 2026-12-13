import Link from "next/link"
import { ArrowUpRight, BookOpen } from "lucide-react"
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
      { label: "YouTube ক্লাস", href: SITE_CHANNEL.href, external: true },
      { label: "আমার পড়াশোনা", href: "/dashboard" },
    ],
  },
] as const

export function LandingFooter() {
  return (
    <footer
      lang="bn"
      aria-label="ভিত্তিমূলের পরিচিতি ও প্রয়োজনীয় লিংক"
      className="dark mt-8 border-t border-border bg-background text-foreground"
    >
      <div className="container mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid gap-12 py-12 sm:py-16 lg:grid-cols-[1fr_1.6fr] lg:gap-20">
          <div className="flex max-w-sm flex-col items-start gap-5">
            <Link
              href="/"
              className="inline-flex items-center gap-3 rounded-xl"
              aria-label="ভিত্তিমূল MCQ হোম"
            >
              <span className="flex size-11 items-center justify-center rounded-2xl bg-primary text-primary-foreground">
                <BookOpen className="size-6" aria-hidden="true" />
              </span>
              <span className="text-2xl font-semibold">
                ভিত্তিমূল <span className="text-base font-medium">MCQ</span>
              </span>
            </Link>
            <p className="text-lg leading-relaxed font-medium">
              মজবুত হোক শেখার ভিত্তি।
            </p>
            <p className="text-base leading-loose text-muted-foreground">
              চাকরি, ভর্তি কিংবা নতুন কোনো বিষয় শেখা—নিজের লক্ষ্যে এগিয়ে যাওয়ার
              পড়াশোনা, অনুশীলন ও পরীক্ষা এক জায়গায়।
            </p>
          </div>
          <div className="grid grid-cols-2 gap-x-6 gap-y-10 sm:grid-cols-3">
            {FOOTER_GROUPS.map((group) => (
              <nav
                key={group.title}
                aria-label={group.title}
                className="flex flex-col gap-5"
              >
                <p className="text-base font-semibold">{group.title}</p>
                <ul className="flex flex-col gap-3">
                  {group.links.map((link) => {
                    const external = "external" in link && link.external
                    return (
                      <li key={link.href}>
                        <Link
                          href={link.href}
                          target={external ? "_blank" : undefined}
                          rel={external ? "noopener noreferrer" : undefined}
                          className="inline-flex items-center gap-1.5 rounded-md py-1 text-sm leading-relaxed text-muted-foreground transition-colors hover:text-primary"
                        >
                          {link.label}
                          {external && (
                            <ArrowUpRight
                              className="size-3.5 shrink-0"
                              aria-hidden="true"
                            />
                          )}
                        </Link>
                      </li>
                    )
                  })}
                </ul>
              </nav>
            ))}
          </div>
        </div>
        <Separator />
        <div className="flex flex-col justify-between gap-3 py-6 text-sm leading-relaxed text-muted-foreground sm:flex-row sm:items-center">
          <p>© {new Date().getFullYear()} ভিত্তিমূল MCQ। সর্বস্বত্ব সংরক্ষিত।</p>
          <p>নিজের গতিতে শিখুন। নিজের লক্ষ্যে এগিয়ে যান।</p>
        </div>
      </div>
    </footer>
  )
}
