import type { Metadata } from "next"
import Link from "next/link"
import { Navbar } from "@/components/navbar"
import { LandingFooter } from "@/components/landing-footer"

export const metadata: Metadata = {
  title: "রিফান্ড ও বাতিল নীতি (Refund Policy)",
  description:
    "bKash, Nagad ও Rocket পেমেন্টের ভেরিফিকেশন, ডুপ্লিকেট চার্জ রিফান্ড এবং সাবস্ক্রিপশন বাতিলের নিয়ম।",
  alternates: { canonical: "/refund-policy" },
}

export default function RefundPolicyPage() {
  return (
    <div lang="bn" className="flex min-h-screen flex-col bg-background">
      <Navbar locale="bn" />
      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-8 px-4 py-12 sm:px-6 lg:px-8"
      >
        <header className="flex flex-col gap-3 border-b border-border pb-6">
          <p className="text-sm font-bold text-primary">পেমেন্ট ও বিলিং</p>
          <h1 className="text-3xl font-extrabold tracking-tight text-foreground sm:text-4xl">
            রিফান্ড ও বাতিল নীতি (Refund Policy)
          </h1>
          <p className="text-sm font-medium text-muted-foreground">
            সর্বশেষ হালনাগাদ: ডিসেম্বর ২০২৬
          </p>
        </header>

        <article className="flex flex-col gap-6 text-base leading-relaxed text-foreground">
          <section className="flex flex-col gap-2">
            <h2 className="text-xl font-extrabold">১. ডুপ্লিকেট বা ভুল পেমেন্ট</h2>
            <p className="text-muted-foreground">
              একই প্ল্যানের জন্য ভুলবশত দুইবার bKash/Nagad/Rocket পেমেন্ট হলে বা
              প্ল্যান অ্যাক্টিভ না হলে পেমেন্টের ৭ কার্যদিবসের মধ্যে আপনার ইনভয়েস
              নম্বর ও TrxID দিয়ে আবেদন করলে যাচাই শেষে পূর্ণ রিফান্ড দেওয়া হবে।
            </p>
          </section>

          <section className="flex flex-col gap-2">
            <h2 className="text-xl font-extrabold">
              ২. অ্যাক্টিভেট হওয়া ডিজিটাল প্ল্যান
            </h2>
            <p className="text-muted-foreground">
              প্ল্যান সফলভাবে চালু হয়ে যাওয়ার পর সাধারণত আংশিক রিফান্ড প্রযোজ্য নয়;
              তবে কারিগরি ত্রুটির কারণে ২৪ ঘণ্টার বেশি সেবা বন্ধ থাকলে আমরা মেয়াদ
              বাড়িয়ে দেব অথবা সমানুপাতিক রিফান্ড বিবেচনা করব।
            </p>
          </section>

          <section className="flex flex-col gap-2">
            <h2 className="text-xl font-extrabold">৩. বাতিল ও অটো-রিনিউয়াল</h2>
            <p className="text-muted-foreground">
              বর্তমানে ম্যানুয়াল MFS পেমেন্টে স্বয়ংক্রিয়ভাবে টাকা কাটা হয় না। আপনি{" "}
              <Link
                href="/plans"
                className="font-bold text-primary underline underline-offset-4"
              >
                Plans &amp; Billing
              </Link>{" "}
              পৃষ্ঠা থেকে যেকোনো সময় আপনার পেন্ডিং অর্ডার বা বর্তমান প্ল্যান
              পরিচালনা করতে পারবেন।
            </p>
          </section>
        </article>
      </main>
      <LandingFooter />
    </div>
  )
}
