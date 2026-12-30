import type { Metadata } from "next"
import Link from "next/link"
import { Navbar } from "@/components/navbar"
import { LandingFooter } from "@/components/landing-footer"

export const metadata: Metadata = {
  title: "ব্যবহারের শর্তাবলি (Terms of Service)",
  description:
    "ভিত্তিমূল MCQ প্ল্যাটফর্ম ব্যবহারের নিয়ম, লাইভ মডেল টেস্টের সততা নীতি ও অ্যাকাউন্টের দায়বদ্ধতা।",
  alternates: { canonical: "/terms" },
}

export default function TermsPage() {
  return (
    <div lang="bn" className="flex min-h-screen flex-col bg-background">
      <Navbar locale="bn" />
      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-8 px-4 py-12 sm:px-6 lg:px-8"
      >
        <header className="flex flex-col gap-3 border-b border-border pb-6">
          <p className="text-sm font-bold text-primary">আইনগত নীতিমালা</p>
          <h1 className="text-3xl font-extrabold tracking-tight text-foreground sm:text-4xl">
            ব্যবহারের শর্তাবলি (Terms of Service)
          </h1>
          <p className="text-sm font-medium text-muted-foreground">
            সর্বশেষ হালনাগাদ: ডিসেম্বর ২০২৬
          </p>
        </header>

        <article className="flex flex-col gap-6 text-base leading-relaxed text-foreground">
          <section className="flex flex-col gap-2">
            <h2 className="text-xl font-extrabold">১. অ্যাকাউন্টের ব্যবহার</h2>
            <p className="text-muted-foreground">
              প্রতিটি অ্যাকাউন্ট ব্যক্তিগত ব্যবহারের জন্য। একাধিক ব্যক্তির মধ্যে
              লগইন তথ্য শেয়ার করা, স্বয়ংক্রিয় স্ক্র্যাপিং বা বট ব্যবহার করে প্রশ্ন
              সংগ্রহ করা কঠোরভাবে নিষিদ্ধ।
            </p>
          </section>

          <section className="flex flex-col gap-2">
            <h2 className="text-xl font-extrabold">
              ২. লাইভ মডেল টেস্ট ও ন্যায্যতা
            </h2>
            <p className="text-muted-foreground">
              লাইভ পরীক্ষার সময় প্রশ্নপত্র বা উত্তর বাইরে প্রকাশ করা, ট্যাব স্যুইচ বা
              একাধিক অ্যাকাউন্ট দিয়ে মেরিট লিস্ট প্রভাবিত করার চেষ্টা করলে সংশ্লিষ্ট
              প্রচেষ্টা বাতিল বা অ্যাকাউন্ট স্থগিত করা হতে পারে।
            </p>
          </section>

          <section className="flex flex-col gap-2">
            <h2 className="text-xl font-extrabold">
              ৩. সাবস্ক্রিপশন ও মেয়াদোত্তীর্ণ নীতি
            </h2>
            <p className="text-muted-foreground">
              পেমেন্ট যাচাই হওয়ার পর আপনার নির্ধারিত প্ল্যান চালু হয়। মেয়াদ শেষ হলে
              কোনো ডেটা মুছে না গিয়ে অ্যাকাউন্ট স্বয়ংক্রিয়ভাবে ফ্রি Starter প্ল্যানে
              ফিরে যাবে। রিফান্ড সংক্রান্ত বিস্তারিত{" "}
              <Link
                href="/refund-policy"
                className="font-bold text-primary underline underline-offset-4"
              >
                রিফান্ড নীতিমালা
              </Link>{" "}
              পৃষ্ঠায় দেখুন।
            </p>
          </section>

          <section className="flex flex-col gap-2">
            <h2 className="text-xl font-extrabold">৪. শিক্ষাসামগ্রীর মেধাস্বত্ব</h2>
            <p className="text-muted-foreground">
              ভিত্তিমূল MCQ-এর সকল ব্যাখ্যা, নোট, মডেল টেস্ট বিন্যাস ও প্ল্যাটফর্ম
              ইন্টারফেস অনুমতি ছাড়া বাণিজ্যিকভাবে পুনঃবিতরণ বা কপি করা যাবে না।
            </p>
          </section>
        </article>
      </main>
      <LandingFooter />
    </div>
  )
}
