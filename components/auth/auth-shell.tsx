"use client"

import Image from "next/image"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { ArrowLeft, BookOpen, Check, ShieldCheck } from "lucide-react"
import { BrandLogo } from "@/components/brand-logo"
import { ThemeToggle } from "@/components/theme-provider"
import studentsLearning from "@/public/images/vittimul-students-blue-hero.webp"
import paperBackground from "@/public/images/cta-blue-paper-background.webp"

function getRouteCopy(pathname: string) {
  if (
    pathname.includes("forgot-password") ||
    pathname.includes("reset-password")
  ) {
    return {
      eyebrow: "আবার ফিরে আসুন",
      title: "প্রস্তুতির পথ",
      accent: "থেমে থাকবে না।",
      description:
        "পাসওয়ার্ড নতুন করে সেট করুন। আপনার পড়াশোনার পরের ধাপ অপেক্ষায় আছে।",
      icon: ShieldCheck,
    }
  }
  if (pathname.includes("verify-email")) {
    return {
      eyebrow: "আর একটি ছোট ধাপ",
      title: "আপনার পরিচয়।",
      accent: "আপনার নিরাপত্তা।",
      description: "ইমেইল যাচাই করে নিজের অ্যাকাউন্টের নিরাপত্তা নিশ্চিত করুন।",
      icon: ShieldCheck,
    }
  }
  if (pathname.includes("register")) {
    return {
      eyebrow: "নিজের গতিতে শেখার শুরু",
      title: "ছোট্ট শুরু।",
      accent: "বড় সম্ভাবনা।",
      description:
        "পড়াশোনা, অনুশীলন আর রিভিশন—নিজের প্রস্তুতি গুছিয়ে নিন এক জায়গায়।",
      icon: BookOpen,
    }
  }
  return {
    eyebrow: "আপনার শেখার ঠিকানা",
    title: "ফিরে আসুন।",
    accent: "এগিয়ে যান।",
    description: "গতবার যেখানে থেমেছিলেন, সেখান থেকেই শুরু হোক আজকের প্রস্তুতি।",
    icon: BookOpen,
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
    <div className="flex min-h-svh flex-col bg-background text-foreground">
      <header className="border-b border-border/60">
        <div className="landing-container flex h-20 items-center justify-between gap-4">
          <Link
            href="/"
            aria-label="ভিত্তিমূল MCQ হোম"
            className="rounded-xl transition-opacity hover:opacity-85"
          >
            <BrandLogo />
          </Link>
          <div className="flex items-center gap-2">
            <Link
              href="/"
              className="inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-sm font-bold transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <ArrowLeft aria-hidden="true" className="size-4" />
              Home
            </Link>
            <ThemeToggle className="size-11 rounded-full text-foreground/75 hover:bg-accent hover:text-foreground" />
          </div>
        </div>
      </header>
      <main
        id="main-content"
        className="landing-container grid flex-1 items-center gap-12 py-8 sm:py-12 lg:grid-cols-[1.08fr_0.92fr] lg:gap-16 xl:gap-24"
      >
        <aside
          lang="bn"
          className="hidden min-w-0 lg:block"
          aria-label="শেখার নতুন শুরু"
        >
          <div className="relative aspect-[1.65/1] overflow-hidden rounded-[1.75rem] bg-accent">
            <Image
              src={studentsLearning}
              alt="দুজন শিক্ষার্থী বই, খাতা ও ল্যাপটপ নিয়ে একসঙ্গে পড়াশোনা করছেন"
              fill
              preload
              sizes="(min-width: 1440px) 640px, 48vw"
              className="object-cover object-[50%_45%]"
            />
          </div>
          <div className="relative isolate mt-5 overflow-hidden rounded-[1.75rem] border border-primary/10 bg-accent/40 p-7 xl:p-9">
            <Image
              src={paperBackground}
              alt=""
              aria-hidden="true"
              fill
              sizes="50vw"
              className="pointer-events-none -z-10 object-cover dark:opacity-10"
            />
            <p className="flex items-center gap-2 text-sm font-bold text-foreground/75">
              <Icon aria-hidden="true" className="size-4 text-primary" />
              {copy.eyebrow}
            </p>
            <h2 className="mt-4 font-display text-4xl leading-[1.3] font-extrabold tracking-tight xl:text-5xl">
              {copy.title}
              <br />
              <span className="text-primary">{copy.accent}</span>
            </h2>
            <p className="mt-4 max-w-md text-base leading-relaxed text-foreground/70">
              {copy.description}
            </p>
            <p className="mt-6 flex items-center gap-2 border-t border-primary/15 pt-4 text-sm font-semibold text-foreground/70">
              <Check aria-hidden="true" className="size-4 text-primary" />
              বিষয়ভিত্তিক শেখা · নিয়মিত অনুশীলন · স্মার্ট রিভিশন
            </p>
          </div>
        </aside>
        <div className="mx-auto w-full max-w-[480px] min-w-0 py-2 lg:py-5">
          {children}
        </div>
      </main>
      <footer className="border-t border-border/60">
        <div className="landing-container flex flex-col items-center justify-between gap-3 py-5 text-sm text-foreground/65 sm:flex-row">
          <p lang="bn">© 2026 ভিত্তিমূল MCQ</p>
          <nav
            aria-label="Learning resources"
            className="flex flex-wrap justify-center gap-x-5 gap-y-2"
          >
            {[
              { label: "Subjects", href: "/#categories" },
              { label: "Question Bank", href: "/question-bank" },
              { label: "Live Exams", href: "/exams" },
            ].map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="inline-flex min-h-11 items-center font-semibold underline-offset-4 hover:text-foreground hover:underline"
              >
                {item.label}
              </Link>
            ))}
          </nav>
        </div>
      </footer>
    </div>
  )
}
