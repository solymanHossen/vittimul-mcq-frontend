import type { Metadata } from "next"
import Link from "next/link"
import { Navbar } from "@/components/navbar"
import { LandingFooter } from "@/components/landing-footer"

export const metadata: Metadata = {
  title: "গোপনীয়তা নীতি (Privacy Policy)",
  description:
    "ভিত্তিমূল MCQ-তে আপনার ব্যক্তিগত তথ্য, মোবাইল নম্বর, OTP নিরাপত্তা ও পরীক্ষার ডেটা কীভাবে সুরক্ষিত রাখা হয়।",
  alternates: { canonical: "/privacy" },
}

export default function PrivacyPage() {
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
            গোপনীয়তা নীতি (Privacy Policy)
          </h1>
          <p className="text-sm font-medium text-muted-foreground">
            সর্বশেষ হালনাগাদ: ডিসেম্বর ২০২৬
          </p>
        </header>

        <article className="flex flex-col gap-6 text-base leading-relaxed text-foreground">
          <section className="flex flex-col gap-2">
            <h2 className="text-xl font-extrabold">১. আমরা কী তথ্য সংগ্রহ করি</h2>
            <p className="text-muted-foreground">
              অ্যাকাউন্ট তৈরি ও পরীক্ষার প্রস্তুতি সংরক্ষণের জন্য আপনার নাম, ইমেইল,
              মোবাইল নম্বর (ঐচ্ছিক বা OTP লগইনের ক্ষেত্রে), লক্ষ্য পরীক্ষা (যেমন BCS,
              Bank, NTRCA), পরীক্ষার উত্তর, রিভিশন অগ্রগতি এবং পেমেন্ট ট্রানজেকশন
              রেফারেন্স (TrxID ও প্রেরক নম্বর) সংগ্রহ করা হয়।
            </p>
          </section>

          <section className="flex flex-col gap-2">
            <h2 className="text-xl font-extrabold">
              ২. OTP ও অ্যাকাউন্ট নিরাপত্তা
            </h2>
            <p className="text-muted-foreground">
              সকল পাসওয়ার্ড ও OTP কোড ক্রিপ্টোগ্রাফিকভাবে হ্যাশ করে সংরক্ষণ করা হয়।
              আমরা কখনোই আপনার পাসওয়ার্ড, OTP বা ব্যক্তিগত মোবাইল নম্বর তৃতীয় পক্ষের
              কাছে বিক্রি করি না বা মার্কেটিংয়ের জন্য শেয়ার করি না।
            </p>
          </section>

          <section className="flex flex-col gap-2">
            <h2 className="text-xl font-extrabold">৩. পেমেন্ট তথ্যের সুরক্ষা</h2>
            <p className="text-muted-foreground">
              bKash, Nagad ও Rocket পেমেন্টের ক্ষেত্রে আমরা আপনার PIN বা অ্যাকাউন্ট
              পাসওয়ার্ড কখনো চাই না। শুধুমাত্র ভেরিফিকেশন ও ইনভয়েস সংরক্ষণের জন্য
              প্রেরক নম্বর ও TrxID যাচাই করা হয়।
            </p>
          </section>

          <section className="flex flex-col gap-2">
            <h2 className="text-xl font-extrabold">৪. আপনার অধিকার ও ডেটা মুছে ফেলা</h2>
            <p className="text-muted-foreground">
              আপনি{" "}
              <Link
                href="/settings"
                className="font-bold text-primary underline underline-offset-4"
              >
                Profile &amp; Settings
              </Link>{" "}
              থেকে যেকোনো সময় আপনার প্রোফাইল তথ্য হালনাগাদ করতে পারবেন এবং চলমান সেশন
              বাতিল করতে পারবেন। অ্যাকাউন্ট স্থায়ীভাবে মুছে ফেলা বা ব্যক্তিগত ডেটা
              কপি পেতে আমাদের অফিসিয়াল সাপোর্ট চ্যানেলে যোগাযোগ করুন।
            </p>
          </section>

          <section className="flex flex-col gap-2">
            <h2 className="text-xl font-extrabold">৫. কুকিজ ও সেশন</h2>
            <p className="text-muted-foreground">
              নিরাপদ লগইন, থিম পছন্দ (লাইট/ডার্ক) এবং নির্বাচিত পরীক্ষার ক্যাটাগরি
              মনে রাখতে শুধুমাত্র প্রয়োজনীয় HttpOnly কুকি ও লোকাল স্টোরেজ ব্যবহার করা
              হয়।
            </p>
          </section>
        </article>
      </main>
      <LandingFooter />
    </div>
  )
}
