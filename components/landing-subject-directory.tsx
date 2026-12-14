import Link from "next/link"
import { ArrowRight, ArrowUpRight, Search } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"

const SUBJECTS = [
  {
    name: "বাংলা",
    detail: "ভাষা ও সাহিত্য",
    mark: "অ",
    query: "বাংলা",
    tone: "bg-accent/80 text-accent-foreground",
  },
  {
    name: "English",
    detail: "Grammar & usage",
    mark: "Aa",
    query: "English",
    tone: "bg-accent/80 text-accent-foreground",
  },
  {
    name: "গণিত",
    detail: "গাণিতিক যুক্তি ও দক্ষতা",
    mark: "x²",
    query: "গাণিতিক",
    tone: "bg-warning-subtle/80 text-warning",
  },
  {
    name: "তথ্যপ্রযুক্তি",
    detail: "ICT ও কম্পিউটার",
    mark: "01",
    query: "আইসিটি",
    tone: "bg-secondary text-secondary-foreground",
  },
  {
    name: "পদার্থবিজ্ঞান",
    detail: "ধারণা ও প্রয়োগ",
    mark: "F",
    query: "পদার্থবিজ্ঞান",
    tone: "bg-success-subtle/80 text-success",
  },
  {
    name: "রসায়ন",
    detail: "বিজ্ঞানভিত্তিক চর্চা",
    mark: "H₂",
    query: "রসায়ন",
    tone: "bg-success-subtle/80 text-success",
  },
  {
    name: "জীববিজ্ঞান",
    detail: "জীবন ও প্রকৃতি",
    mark: "জী",
    query: "জীববিজ্ঞান",
    tone: "bg-success-subtle/80 text-success",
  },
  {
    name: "বাংলাদেশ বিষয়াবলি",
    detail: "ইতিহাস ও সাধারণ জ্ঞান",
    mark: "বাং",
    query: "বাংলাদেশ",
    tone: "bg-warning-subtle/80 text-warning",
  },
]

export function LandingSubjectDirectory() {
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[0.8fr_1.2fr] lg:gap-8">
      <div className="rounded-3xl bg-accent/25 p-6 sm:p-8 lg:p-9">
        <p className="mb-4 text-sm font-medium text-primary">
          বিষয়ভিত্তিক অনুশীলন
        </p>
        <h2
          id="subjects-title"
          className="text-3xl leading-snug font-semibold text-balance sm:text-4xl"
        >
          বিষয় বেছে নিন।
          <br />
          অনুশীলন শুরু করুন।
        </h2>
        <p className="mt-5 max-w-md text-base leading-loose text-muted-foreground sm:text-lg">
          বাংলা থেকে বিজ্ঞান—প্রয়োজনের বিষয়টি খুঁজে প্রশ্ন সমাধান করুন। ব্যাখ্যা পড়ে
          নিজের বোঝাপড়া মিলিয়ে নিন।
        </p>
        <form action="/quick-practice" className="mt-7 max-w-md">
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="landing-subject">
                কোন বিষয় অনুশীলন করবেন?
              </FieldLabel>
              <div className="flex items-center gap-2">
                <Input
                  id="landing-subject"
                  name="q"
                  placeholder="বিষয়ের নাম লিখুন"
                  required
                  className="h-12 min-w-0 flex-1 rounded-full border-border bg-card px-5 shadow-xs"
                />
                <Button
                  type="submit"
                  aria-label="বিষয় খুঁজুন"
                  className="h-12 w-12 shrink-0 p-0 min-[420px]:w-auto min-[420px]:px-5"
                >
                  <Search data-icon="inline-start" />
                  <span className="hidden min-[420px]:inline">খুঁজুন</span>
                </Button>
              </div>
            </Field>
          </FieldGroup>
        </form>
        <Button asChild variant="link" className="mt-4 px-0">
          <Link href="/quick-practice">
            সব বিষয় দেখুন
            <ArrowRight data-icon="inline-end" />
          </Link>
        </Button>
      </div>
      <nav aria-label="অনুশীলনের বিষয়" className="grid gap-3 sm:grid-cols-2">
        {SUBJECTS.map(({ name, detail, mark, query, tone }) => (
          <Link
            key={query}
            href={`/quick-practice?q=${encodeURIComponent(query)}`}
            className="group flex min-h-28 items-center gap-3 rounded-2xl border border-border/40 bg-card px-4 py-5 transition-colors hover:border-primary/30 hover:bg-card/70 sm:px-5"
          >
            <span
              aria-hidden="true"
              className={cn(
                "flex size-12 shrink-0 items-center justify-center rounded-2xl text-xl font-medium",
                tone
              )}
            >
              {mark}
            </span>
            <div className="min-w-0 flex-1">
              <h3 className="text-base font-medium sm:text-lg">{name}</h3>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground sm:text-sm">
                {detail}
              </p>
            </div>
            <ArrowUpRight
              className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 motion-reduce:transform-none"
              aria-hidden="true"
            />
          </Link>
        ))}
      </nav>
    </div>
  )
}
