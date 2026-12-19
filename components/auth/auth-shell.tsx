"use client"

import Image from "next/image"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { ArrowLeft, BookOpen, ShieldCheck } from "lucide-react"
import { BrandLogo } from "@/components/brand-logo"
import studentsLearning from "@/public/images/vittimul-students-blue-hero.webp"
import registerReferenceImage from "@/public/images/auth-reference-register.webp"
import recoveryReferenceImage from "@/public/images/auth-reference-recovery.webp"
import verifyReferenceImage from "@/public/images/auth-reference-verify.webp"

function getRouteCopy(pathname: string) {
  if (pathname.includes("forgot-password")) {
    return {
      eyebrow: "অ্যাকাউন্ট পুনরুদ্ধার",
      icon: ShieldCheck,
      image: recoveryReferenceImage,
      imageAlt: "লাইব্রেরিতে বসে ফোনে অ্যাকাউন্টের তথ্য দেখছেন একজন শিক্ষার্থী",
      heroTitle: "প্রস্তুতি থেমে নয়।",
      heroDescription: "অ্যাকাউন্ট ফিরে পেলেই আবার শুরু হোক আপনার শেখার যাত্রা।",
    }
  }
  if (pathname.includes("reset-password")) {
    return {
      eyebrow: "নিরাপত্তা আপডেট",
      icon: ShieldCheck,
      image: recoveryReferenceImage,
      imageAlt: "লাইব্রেরিতে বসে ফোনে অ্যাকাউন্টের তথ্য দেখছেন একজন শিক্ষার্থী",
      heroTitle: "নিরাপদ থাকুন।",
      heroDescription: "আপনার প্রস্তুতি আর অগ্রগতি থাকুক সুরক্ষিত।",
    }
  }
  if (pathname.includes("verify-email")) {
    return {
      eyebrow: "আর মাত্র একটি ধাপ",
      icon: ShieldCheck,
      image: verifyReferenceImage,
      imageAlt: "লাইব্রেরিতে খাতায় লিখে পড়ছেন একজন শিক্ষার্থী",
      heroTitle: "যাচাই হলেই শুরু।",
      heroDescription: "আপনার শেখার জায়গাটি তৈরি—এবার এগিয়ে যাওয়ার পালা।",
    }
  }
  if (pathname.includes("register")) {
    return {
      eyebrow: "আপনার প্রস্তুতির নতুন অধ্যায়",
      icon: BookOpen,
      image: registerReferenceImage,
      imageAlt: "লাইব্রেরিতে বই হাতে বসে আছেন একজন শিক্ষার্থী",
      heroTitle: "প্রস্তুতি হোক আত্মবিশ্বাসের।",
      heroDescription: "আজকের অনুশীলন, আগামী দিনের সফলতা।",
    }
  }
  return {
    eyebrow: "আপনার শেখার ঠিকানা",
    icon: BookOpen,
    image: registerReferenceImage,
    imageAlt: "লাইব্রেরিতে বই হাতে বসে আছেন একজন শিক্ষার্থী",
    heroTitle: "প্রস্তুতি হোক আত্মবিশ্বাসের।",
    heroDescription: "আজকের অনুশীলন, আগামী দিনের সফলতা।",
  }
}

function BackToHomeButton() {
  return (
    <div lang="bn" className="w-full">
      <Link
        href="/"
        className="group inline-flex min-h-11 items-center gap-2 rounded-full border border-border/80 bg-background/95 px-4 py-2 text-sm font-bold text-foreground/80 shadow-2xs transition-all duration-200 hover:border-primary/40 hover:bg-accent/70 hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:px-5 sm:text-[15px]"
      >
        <ArrowLeft
          aria-hidden="true"
          className="size-4 shrink-0 transition-transform duration-200 group-hover:-translate-x-0.5"
        />
        <span>হোম পেজে ফিরুন</span>
      </Link>
    </div>
  )
}

export function AuthShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const copy = getRouteCopy(pathname)
  const Icon = copy.icon

  if (pathname === "/login") {
    return (
      <div className="grid min-h-svh bg-background text-foreground md:grid-cols-2">
        <aside
          lang="bn"
          className="relative hidden min-h-svh overflow-hidden md:block"
          aria-label="ভিত্তিমূল MCQ-তে প্রস্তুতি"
        >
          <Image
            src={studentsLearning}
            alt="একজন শিক্ষার্থী পড়াশোনা করছেন, আরেকজন পাশে বসে লিখছেন"
            fill
            preload
            sizes="(min-width: 768px) 50vw, 100vw"
            className="object-cover object-[42%_center]"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-brand-navy/90 via-brand-navy/5 to-transparent"
          />
          <div className="absolute inset-x-0 bottom-0 p-8 text-white sm:p-10 lg:p-12">
            <h2 className="font-display text-[clamp(2.35rem,3.6vw,4.1rem)] leading-[1.18] font-extrabold tracking-[-0.035em]">
              প্রস্তুতি হোক আত্মবিশ্বাসের।
            </h2>
            <p className="mt-3.5 text-lg leading-[1.75] text-white/90 sm:text-xl lg:text-2xl">
              আজকের অনুশীলন, আগামী দিনের সফলতা।
            </p>
          </div>
        </aside>
        <main
          id="main-content"
          className="flex min-h-svh flex-col px-5 py-6 sm:px-10 sm:py-8 lg:px-14"
        >
          <BackToHomeButton />
          <div className="flex flex-1 items-center justify-center py-6 sm:py-8">
            <div className="w-full max-w-[500px]">{children}</div>
          </div>
        </main>
      </div>
    )
  }

  return (
    <div
      lang="bn"
      className="grid min-h-svh bg-background text-foreground md:grid-cols-2"
    >
      <aside
        className="relative min-h-[280px] overflow-hidden bg-brand-navy sm:min-h-[360px] md:min-h-svh"
        aria-label={copy.heroTitle}
      >
        <Image
          src={copy.image}
          alt={copy.imageAlt}
          fill
          preload
          sizes="(min-width: 768px) 50vw, 100vw"
          className="object-cover object-center"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-brand-navy/95 via-brand-navy/5 to-transparent"
        />
        <div className="absolute inset-x-0 bottom-0 p-6 text-white sm:p-10 lg:p-12">
          <p className="mb-3 flex items-center gap-2 text-sm font-bold text-white/85 sm:text-base">
            <Icon aria-hidden="true" className="size-4.5" />
            {copy.eyebrow}
          </p>
          <h2 className="font-display text-[clamp(2.35rem,3.6vw,4.1rem)] leading-[1.18] font-extrabold tracking-[-0.035em]">
            {copy.heroTitle}
          </h2>
          <p className="mt-3.5 max-w-lg text-lg leading-[1.75] text-white/90 sm:text-xl lg:text-2xl">
            {copy.heroDescription}
          </p>
        </div>
      </aside>
      <main
        id="main-content"
        className="flex min-h-[calc(100svh-280px)] flex-col px-5 py-6 sm:min-h-[calc(100svh-360px)] sm:px-10 sm:py-8 md:min-h-svh md:px-12 lg:px-16"
      >
        <BackToHomeButton />
        <div className="flex flex-1 items-center justify-center py-6 sm:py-8">
          <div className="w-full max-w-[520px]">
            <div className="mb-7 flex justify-center">
              <Link
                href="/"
                aria-label="ভিত্তিমূল MCQ হোম"
                className="inline-flex rounded-xl transition-opacity duration-200 hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
              >
                <BrandLogo size="lg" />
              </Link>
            </div>
            {children}
          </div>
        </div>
      </main>
    </div>
  )
}
