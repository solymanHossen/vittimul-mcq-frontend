"use client"

import Image from "next/image"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { BookOpen, ShieldCheck } from "lucide-react"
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
            <h2 className="font-display text-3xl leading-tight font-extrabold tracking-tight lg:text-4xl xl:text-5xl">
              প্রস্তুতি হোক আত্মবিশ্বাসের।
            </h2>
            <p className="mt-3 text-lg leading-relaxed text-white/90 lg:text-xl">
              আজকের অনুশীলন, আগামী দিনের সফলতা।
            </p>
          </div>
        </aside>
        <main
          id="main-content"
          className="flex min-h-svh items-center justify-center px-5 py-10 sm:px-10 lg:px-14"
        >
          <div className="w-full max-w-[464px]">{children}</div>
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
          <p className="mb-3 flex items-center gap-2 text-sm font-semibold text-white/80">
            <Icon aria-hidden="true" className="size-4" />
            {copy.eyebrow}
          </p>
          <h2 className="font-display text-3xl leading-tight font-extrabold tracking-tight sm:text-4xl lg:text-5xl">
            {copy.heroTitle}
          </h2>
          <p className="mt-3 max-w-lg text-base leading-relaxed text-white/90 sm:text-lg">
            {copy.heroDescription}
          </p>
        </div>
      </aside>
      <main
        id="main-content"
        className="flex min-h-[calc(100svh-280px)] items-center justify-center px-5 py-10 sm:min-h-[calc(100svh-360px)] sm:px-10 md:min-h-svh md:px-12 lg:px-16"
      >
        <div className="w-full max-w-[480px]">
          <Link
            href="/"
            aria-label="ভিত্তিমূল MCQ হোম"
            className="mb-8 flex justify-center rounded-xl transition-opacity hover:opacity-85"
          >
            <BrandLogo forceDark size="lg" />
          </Link>
          {children}
        </div>
      </main>
    </div>
  )
}
