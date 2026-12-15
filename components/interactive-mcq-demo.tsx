"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import {
  ArrowRight,
  CheckCircle2,
  CircleHelp,
  RotateCcw,
  Timer,
  Trophy,
  XCircle,
} from "lucide-react"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { FieldLegend, FieldSet } from "@/components/ui/field"
import { Label } from "@/components/ui/label"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { cn } from "@/lib/utils"

const sampleQuestions = [
  {
    category: "গণিত · শতকরা",
    question:
      "একটি পণ্যের দাম ২০% বাড়িয়ে আবার ২০% কমানো হলো। শুরুর তুলনায় দাম কতটা বদলাবে?",
    options: ["একই থাকবে", "৪% কমবে", "৪% বাড়বে", "২% কমবে"],
    correctAnswer: 1,
    explanation:
      "শুরুতে দাম ১০০ টাকা ধরলে, ২০% বাড়ানোর পর হয় ১২০ টাকা। এরপর ১২০ টাকার ২০% বা ২৪ টাকা কমালে দাম হয় ৯৬ টাকা। অর্থাৎ শুরুর তুলনায় ৪% কম।",
  },
  {
    category: "বাংলা · সাহিত্য",
    question: "‘গীতাঞ্জলি’ কাব্যগ্রন্থের রচয়িতা কে?",
    options: [
      "কাজী নজরুল ইসলাম",
      "জীবনানন্দ দাশ",
      "রবীন্দ্রনাথ ঠাকুর",
      "জসীমউদ্‌দীন",
    ],
    correctAnswer: 2,
    explanation:
      "‘গীতাঞ্জলি’ রবীন্দ্রনাথ ঠাকুরের কাব্যগ্রন্থ। তাঁর নিজের করা ইংরেজি অনুবাদ ‘Gitanjali: Song Offerings’ নামেও পরিচিত।",
  },
  {
    category: "ICT · সংখ্যা পদ্ধতি",
    question: "বাইনারি সংখ্যা পদ্ধতিতে কোন দুটি অঙ্ক ব্যবহার করা হয়?",
    options: ["০ ও ১", "১ ও ২", "০ ও ৯", "২ ও ৮"],
    correctAnswer: 0,
    explanation:
      "বাইনারি হলো ২ ভিত্তিক সংখ্যা পদ্ধতি। এখানে শুধু ০ ও ১ অঙ্ক ব্যবহার করে সংখ্যা প্রকাশ করা হয়। কম্পিউটারে তথ্য প্রকাশের ভিত্তিও এই দুই অবস্থা।",
  },
]

const OPTION_LETTERS = ["ক", "খ", "গ", "ঘ"] as const
const bn = new Intl.NumberFormat("bn-BD", { maximumFractionDigits: 2 })

export function InteractiveMcqDemo() {
  const [currentIndex, setCurrentIndex] = useState(0)
  const [selectedOption, setSelectedOption] = useState<number | null>(null)
  const [answered, setAnswered] = useState(false)
  const [score, setScore] = useState(0)
  const [secondsLeft, setSecondsLeft] = useState(45)
  const [started, setStarted] = useState(false)
  const [completed, setCompleted] = useState(false)

  const q = sampleQuestions[currentIndex]!
  const timedOut = secondsLeft === 0
  const isSubmitted = answered || timedOut
  const progressPercent = ((currentIndex + 1) / sampleQuestions.length) * 100

  useEffect(() => {
    if (!started || isSubmitted) return
    const timer = setInterval(
      () => setSecondsLeft((prev) => Math.max(0, prev - 1)),
      1000
    )
    return () => clearInterval(timer)
  }, [started, isSubmitted])

  function handleSubmit() {
    if (selectedOption === null || isSubmitted) return
    setAnswered(true)
    setScore((prev) => prev + (selectedOption === q.correctAnswer ? 1 : -0.25))
  }

  function handleNext() {
    if (currentIndex === sampleQuestions.length - 1) {
      setCompleted(true)
      return
    }
    setCurrentIndex((prev) => prev + 1)
    setSelectedOption(null)
    setAnswered(false)
    setSecondsLeft(45)
    setStarted(false)
  }

  function handleReset() {
    setCurrentIndex(0)
    setSelectedOption(null)
    setAnswered(false)
    setScore(0)
    setSecondsLeft(45)
    setStarted(false)
    setCompleted(false)
  }

  if (completed) {
    return (
      <div
        lang="bn"
        className="w-full rounded-[28px] bg-card p-7 text-center shadow-[0_18px_46px_-12px_rgba(37,99,235,0.12),0_4px_16px_-2px_rgba(15,23,42,0.05)] sm:p-10 dark:shadow-[0_20px_48px_-10px_rgba(0,0,0,0.5),0_4px_14px_rgba(0,0,0,0.28)]"
      >
        <div className="mx-auto flex size-16 items-center justify-center rounded-[20px] bg-[#eaf2ff] text-[#1d6ef0] dark:bg-primary/14 dark:text-primary">
          <Trophy className="size-8" aria-hidden="true" />
        </div>
        <div className="mt-5 inline-flex items-center rounded-full bg-[#eef5ff] px-3.5 py-1 text-[13px] font-semibold text-[#1d6ef0] dark:bg-primary/14 dark:text-primary">
          নমুনা অনুশীলন শেষ
        </div>
        <h3 className="mt-4 text-2xl font-semibold tracking-[-0.01em] text-[#0f172a] sm:text-[1.75rem] dark:text-foreground">
          ছোট অনুশীলন, শেখার নতুন শুরু।
        </h3>
        <p className="mx-auto mt-3 max-w-md text-[15px] leading-[1.75] text-[#475569] dark:text-muted-foreground">
          আপনার স্কোর {bn.format(score)} / {bn.format(sampleQuestions.length)}।
          আরও বিষয় নিয়ে অনুশীলন করতে নিজের অ্যাকাউন্ট তৈরি করুন।
        </p>
        <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex h-11.5 items-center justify-center gap-2 rounded-full bg-[#f1f6fd] px-6 text-[14.5px] font-semibold text-[#1e293b] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 hover:bg-[#e5effc] hover:text-[#155cd4] active:translate-y-0 dark:bg-secondary dark:text-foreground dark:hover:bg-secondary/80"
          >
            <RotateCcw className="size-4" aria-hidden="true" />
            <span>আবার চেষ্টা করুন</span>
          </button>
          <Link
            href="/register"
            className="group inline-flex h-11.5 items-center justify-center gap-2 rounded-full bg-[#1d6ef0] px-7 text-[14.5px] font-semibold text-white shadow-[0_10px_24px_-8px_rgba(29,110,240,0.44),inset_0_1px_0_rgba(255,255,255,0.18)] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 hover:bg-[#155cd4] hover:shadow-[0_16px_32px_-8px_rgba(21,92,212,0.5)] active:translate-y-0 active:scale-[0.985] dark:bg-primary dark:text-primary-foreground dark:shadow-none dark:hover:bg-[#b8d2fb]"
          >
            <span>শেখা শুরু করুন</span>
            <ArrowRight
              className="size-4 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-1"
              aria-hidden="true"
            />
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div
      lang="bn"
      className="w-full rounded-[28px] bg-card p-6 shadow-[0_18px_46px_-12px_rgba(37,99,235,0.12),0_4px_16px_-2px_rgba(15,23,42,0.05)] sm:p-8 lg:p-9 dark:shadow-[0_20px_48px_-10px_rgba(0,0,0,0.5),0_4px_14px_rgba(0,0,0,0.28)]"
    >
      {/* Top metadata row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="inline-flex items-center rounded-full bg-[#eef5ff] px-3.5 py-1 text-[13px] font-semibold text-[#1d6ef0] tabular-nums dark:bg-primary/14 dark:text-primary">
          প্রশ্ন {bn.format(currentIndex + 1)} /{" "}
          {bn.format(sampleQuestions.length)}
        </span>

        <div className="flex flex-wrap items-center gap-2.5 text-[13px]">
          <span
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 font-semibold tabular-nums transition-colors duration-300",
              secondsLeft < 10
                ? "bg-destructive-subtle text-destructive"
                : "bg-[#f4f7fb] text-[#475569] dark:bg-secondary dark:text-muted-foreground"
            )}
          >
            <Timer className="size-3.5" aria-hidden="true" />
            {timedOut ? "সময় শেষ" : `${bn.format(secondsLeft)} সেকেন্ড`}
          </span>
          <span className="inline-flex items-center rounded-full bg-[#eef5ff] px-3 py-1 font-semibold text-[#1d6ef0] tabular-nums dark:bg-primary/14 dark:text-primary">
            স্কোর {bn.format(score)}
          </span>
        </div>
      </div>

      {/* Slim animated progress bar */}
      <div
        aria-hidden="true"
        className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-[#edf2fa] dark:bg-muted"
      >
        <div
          className="h-full rounded-full bg-[#1d6ef0] transition-[width] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] dark:bg-primary"
          style={{ width: `${progressPercent}%` }}
        />
      </div>

      {/* Category, Question & Scoring Hint */}
      <div className="mt-6">
        <p className="text-[13.5px] font-semibold text-[#1d6ef0] dark:text-primary">
          {q.category}
        </p>
        <h3
          id="demo-question"
          className="mt-2.5 text-[1.2rem] leading-[1.55] font-semibold tracking-[-0.01em] text-[#0f172a] sm:text-[1.4rem] dark:text-foreground"
        >
          {q.question}
        </h3>
        <p className="mt-2 text-[13.5px] leading-relaxed text-[#64748b] dark:text-muted-foreground">
          সঠিক উত্তরে ১, ভুল উত্তরে −০.২৫। প্রথম উত্তর বাছাই করলে সময় গণনা শুরু হবে।
        </p>
      </div>

      {/* 2x2 Rounded Capsule Options with Circular Letter Badges */}
      <div className="mt-6">
        <FieldSet disabled={isSubmitted} aria-labelledby="demo-question">
          <FieldLegend className="sr-only">একটি উত্তর বেছে নিন</FieldLegend>
          <RadioGroup
            value={selectedOption !== null ? String(selectedOption) : ""}
            disabled={isSubmitted}
            onValueChange={(val) => {
              setSelectedOption(Number(val))
              setStarted(true)
            }}
            className="grid gap-3.5 sm:grid-cols-2"
          >
            {q.options.map((option, idx) => {
              const isChosen = selectedOption === idx
              const isCorrect = idx === q.correctAnswer
              const optionId = `demo-q-${currentIndex}-opt-${idx}`
              return (
                <Label
                  key={option}
                  htmlFor={optionId}
                  className={cn(
                    "group relative flex min-h-15 cursor-pointer items-center gap-3.5 rounded-full border px-4 py-3 text-[15px] leading-snug font-medium transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] has-focus-visible:ring-3 has-focus-visible:ring-ring/40 sm:text-[15.5px]",
                    !isSubmitted &&
                      (isChosen
                        ? "border-[#1d6ef0] bg-[#e9f2ff] text-[#155cd4] shadow-[0_10px_24px_-8px_rgba(29,110,240,0.26)] dark:border-primary dark:bg-primary/16 dark:text-primary"
                        : "border-transparent bg-[#f4f7fc] text-[#0f172a] hover:-translate-y-0.5 hover:bg-[#eaf2ff] hover:text-[#155cd4] hover:shadow-[0_10px_22px_-10px_rgba(29,110,240,0.18)] dark:bg-secondary/70 dark:text-foreground dark:hover:bg-primary/12 dark:hover:text-primary"),
                    isSubmitted &&
                      (isCorrect
                        ? "border-success/45 bg-success-subtle text-success"
                        : isChosen
                          ? "border-destructive/45 bg-destructive-subtle text-destructive"
                          : "border-transparent bg-[#f6f8fc] text-muted-foreground dark:bg-secondary/40"),
                    isSubmitted && "cursor-default"
                  )}
                >
                  <RadioGroupItem
                    id={optionId}
                    value={String(idx)}
                    disabled={isSubmitted}
                    className="sr-only"
                  />
                  <span
                    aria-hidden="true"
                    className={cn(
                      "flex size-8.5 shrink-0 items-center justify-center rounded-full text-[13.5px] font-semibold transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]",
                      !isSubmitted &&
                        (isChosen
                          ? "bg-[#1d6ef0] text-white shadow-[0_6px_14px_-4px_rgba(29,110,240,0.5)] dark:bg-primary dark:text-primary-foreground"
                          : "bg-card text-[#475569] shadow-[0_2px_6px_rgba(15,23,42,0.05)] group-hover:bg-[#1d6ef0] group-hover:text-white dark:bg-background dark:text-muted-foreground dark:group-hover:bg-primary dark:group-hover:text-primary-foreground"),
                      isSubmitted &&
                        (isCorrect
                          ? "bg-success text-white dark:text-[#0f3920]"
                          : isChosen
                            ? "bg-destructive text-white dark:text-[#601410]"
                            : "bg-card/80 text-muted-foreground dark:bg-background/60")
                    )}
                  >
                    {OPTION_LETTERS[idx]}
                  </span>
                  <span className="flex-1">{option}</span>
                  {isSubmitted && isCorrect && (
                    <>
                      <CheckCircle2
                        className="size-5 shrink-0"
                        aria-hidden="true"
                      />
                      <span className="sr-only">সঠিক উত্তর</span>
                    </>
                  )}
                  {isSubmitted && isChosen && !isCorrect && (
                    <>
                      <XCircle className="size-5 shrink-0" aria-hidden="true" />
                      <span className="sr-only">আপনার উত্তরটি ভুল</span>
                    </>
                  )}
                </Label>
              )
            })}
          </RadioGroup>
        </FieldSet>
      </div>

      {/* Explanation alert once submitted */}
      {isSubmitted && (
        <Alert className="mt-5 rounded-2xl border-0 bg-[#f2f7ff] text-[#0f172a] dark:bg-primary/10 dark:text-foreground">
          <CircleHelp
            className="text-[#1d6ef0] dark:text-primary"
            aria-hidden="true"
          />
          <AlertTitle className="font-semibold text-[#0f172a] dark:text-foreground">
            {timedOut
              ? "সময় শেষ—সমাধান দেখে নিন"
              : selectedOption === q.correctAnswer
                ? "সঠিক! কারণটাও জেনে নিন"
                : "ভুল থেকেই নতুন শেখা"}
          </AlertTitle>
          <AlertDescription className="text-[#475569] dark:text-muted-foreground">
            <p className="leading-loose">{q.explanation}</p>
            {timedOut && <p>এই প্রশ্নের জন্য কোনো নম্বর যোগ বা বিয়োগ হয়নি।</p>}
          </AlertDescription>
        </Alert>
      )}

      {/* Action footer */}
      <div className="mt-7 flex flex-wrap items-center justify-between gap-3 border-t border-[#eef3fb] pt-5 dark:border-border/45">
        <button
          type="button"
          onClick={handleReset}
          className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-[14px] font-medium text-[#475569] transition-colors duration-200 hover:bg-[#f1f6fd] hover:text-[#0f172a] dark:text-muted-foreground dark:hover:bg-secondary dark:hover:text-foreground"
        >
          <RotateCcw className="size-4" aria-hidden="true" />
          <span>নতুন করে শুরু</span>
        </button>

        {!isSubmitted ? (
          <button
            type="button"
            onClick={handleSubmit}
            disabled={selectedOption === null}
            className="group inline-flex h-11.5 items-center justify-center gap-2 rounded-full bg-[#1d6ef0] px-6.5 text-[14.5px] font-semibold text-white shadow-[0_10px_24px_-8px_rgba(29,110,240,0.44),inset_0_1px_0_rgba(255,255,255,0.18)] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 hover:bg-[#155cd4] hover:shadow-[0_14px_28px_-8px_rgba(21,92,212,0.5)] active:translate-y-0 active:scale-[0.985] disabled:pointer-events-none disabled:opacity-45 disabled:shadow-none dark:bg-primary dark:text-primary-foreground dark:shadow-none dark:hover:bg-[#b8d2fb]"
          >
            <span>উত্তর যাচাই করুন</span>
            <ArrowRight
              className="size-4 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-1"
              aria-hidden="true"
            />
          </button>
        ) : (
          <button
            type="button"
            onClick={handleNext}
            className="group inline-flex h-11.5 items-center justify-center gap-2 rounded-full bg-[#1d6ef0] px-6.5 text-[14.5px] font-semibold text-white shadow-[0_10px_24px_-8px_rgba(29,110,240,0.44),inset_0_1px_0_rgba(255,255,255,0.18)] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 hover:bg-[#155cd4] hover:shadow-[0_14px_28px_-8px_rgba(21,92,212,0.5)] active:translate-y-0 active:scale-[0.985] dark:bg-primary dark:text-primary-foreground dark:shadow-none dark:hover:bg-[#b8d2fb]"
          >
            <span>
              {currentIndex === sampleQuestions.length - 1
                ? "ফলাফল দেখুন"
                : "পরের প্রশ্ন"}
            </span>
            <ArrowRight
              className="size-4 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-1"
              aria-hidden="true"
            />
          </button>
        )}
      </div>
    </div>
  )
}
