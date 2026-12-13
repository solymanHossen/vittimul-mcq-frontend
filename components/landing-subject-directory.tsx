import Link from "next/link"
import { ArrowRight, ArrowUpRight, Search } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"

const SUBJECTS = [
  { name: "বাংলা", detail: "ভাষা ও সাহিত্য", mark: "অ", query: "বাংলা" },
  { name: "English", detail: "Grammar & usage", mark: "Aa", query: "English" },
  {
    name: "গণিত",
    detail: "গাণিতিক যুক্তি ও দক্ষতা",
    mark: "x²",
    query: "গাণিতিক",
  },
  { name: "তথ্যপ্রযুক্তি", detail: "ICT ও কম্পিউটার", mark: "01", query: "আইসিটি" },
  {
    name: "পদার্থবিজ্ঞান",
    detail: "ধারণা ও প্রয়োগ",
    mark: "F",
    query: "পদার্থবিজ্ঞান",
  },
  { name: "রসায়ন", detail: "বিজ্ঞানভিত্তিক চর্চা", mark: "H₂", query: "রসায়ন" },
  { name: "জীববিজ্ঞান", detail: "জীবন ও প্রকৃতি", mark: "জী", query: "জীববিজ্ঞান" },
  {
    name: "বাংলাদেশ বিষয়াবলি",
    detail: "ইতিহাস ও সাধারণ জ্ঞান",
    mark: "বাং",
    query: "বাংলাদেশ",
  },
]

export function LandingSubjectDirectory() {
  return (
    <div className="grid gap-9 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16">
      <div className="lg:pt-3">
        <p className="mb-4 text-sm font-medium text-primary">
          বিষয়ভিত্তিক অনুশীলন
        </p>
        <h2
          id="subjects-title"
          className="text-3xl leading-snug font-semibold text-balance sm:text-4xl lg:text-5xl"
        >
          কৌতূহল যেখানে,
          <br />
          শুরু সেখানেই।
        </h2>
        <p className="mt-5 max-w-md text-base leading-loose text-muted-foreground sm:text-lg">
          কোনো একটি বিষয় আরও ভালো করে বুঝতে চান? বিষয় খুঁজে ছোট একটি অনুশীলন দিয়ে শুরু
          করুন।
        </p>
        <form action="/quick-practice" className="mt-7 max-w-md">
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="landing-subject">
                কোন বিষয় অনুশীলন করবেন?
              </FieldLabel>
              <div className="flex gap-2">
                <Input
                  id="landing-subject"
                  name="q"
                  placeholder="বিষয়ের নাম লিখুন"
                  required
                  className="min-w-0 flex-1"
                />
                <Button type="submit" size="icon" aria-label="বিষয় খুঁজুন">
                  <Search />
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
      <nav aria-label="অনুশীলনের বিষয়" className="grid gap-x-6 sm:grid-cols-2">
        {SUBJECTS.map(({ name, detail, mark, query }) => (
          <Link
            key={query}
            href={`/quick-practice?q=${encodeURIComponent(query)}`}
            className="group flex min-h-28 items-center gap-4 border-b border-border/80 px-2 py-5 transition-colors hover:bg-accent/30 focus-visible:rounded-xl"
          >
            <span
              aria-hidden="true"
              className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-card text-xl font-medium text-primary"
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
