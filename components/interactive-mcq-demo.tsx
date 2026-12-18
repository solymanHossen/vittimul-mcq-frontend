"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import {
  ArrowRight,
  BookOpen,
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
        className="w-full rounded-3xl landing-card p-7 text-center sm:p-10"
      >
        <div className="mx-auto flex size-16 items-center justify-center rounded-2xl bg-accent text-primary">
          <Trophy className="size-8" aria-hidden="true" />
        </div>
        <div className="mt-5 inline-flex items-center rounded-full bg-accent px-3.5 py-1 text-[13px] font-semibold text-accent-foreground">
          নমুনা অনুশীলন শেষ
        </div>
        <h3 className="mt-4 text-2xl font-extrabold text-balance text-foreground sm:text-[1.75rem]">
          ছোট অনুশীলন, শেখার নতুন শুরু।
        </h3>
        <p className="mx-auto mt-3 max-w-md text-[15px] leading-[1.75] text-pretty text-muted-foreground tabular-nums">
          আপনার স্কোর {bn.format(score)} / {bn.format(sampleQuestions.length)}।
          আরও বিষয় নিয়ে অনুশীলন করতে নিজের অ্যাকাউন্ট তৈরি করুন।
        </p>
        <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex h-11.5 items-center justify-center gap-2 rounded-full bg-accent px-6 text-[14.5px] font-semibold text-foreground transition-colors duration-200 ease-out hover:bg-accent/80"
          >
            <RotateCcw className="size-4" aria-hidden="true" />
            <span>আবার চেষ্টা করুন</span>
          </button>
          <Link
            href="/register"
            className="group inline-flex h-11.5 items-center justify-center gap-2 rounded-full bg-primary px-7 text-[14.5px] font-semibold text-primary-foreground shadow-sm transition-[transform,background-color,box-shadow] duration-200 ease-out hover:-translate-y-0.5 hover:bg-primary/92 hover:shadow-md active:translate-y-0"
          >
            <span>শেখা শুরু করুন</span>
            <ArrowRight
              className="size-4 transition-transform duration-200 ease-out group-hover:translate-x-0.5"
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
      className="w-full overflow-hidden rounded-3xl landing-card p-5 sm:p-7 lg:p-8"
    >
      <div className="mb-6 flex items-center gap-3">
        <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-background text-primary">
          <BookOpen aria-hidden="true" className="size-6" />
        </span>
        <div>
          <p className="text-lg font-extrabold text-foreground">
            নিজেকে যাচাই করুন
          </p>
          <p className="mt-0.5 text-sm font-medium text-foreground/60">
            ৩ প্রশ্নের ছোট অনুশীলন · অ্যাকাউন্ট লাগবে না
          </p>
        </div>
      </div>
      {/* Session status */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="inline-flex items-center rounded-lg bg-background px-3 py-2 text-sm font-bold text-foreground tabular-nums">
          প্রশ্ন {bn.format(currentIndex + 1)} /{" "}
          {bn.format(sampleQuestions.length)}
        </span>

        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg px-3 py-2 font-bold tabular-nums transition-colors duration-200",
              secondsLeft < 10
                ? "bg-destructive-subtle text-destructive"
                : "bg-background text-foreground/75"
            )}
          >
            <Timer className="size-3.5" aria-hidden="true" />
            {timedOut ? "সময় শেষ" : `${bn.format(secondsLeft)} সেকেন্ড`}
          </span>
          <span className="inline-flex items-center rounded-lg bg-background px-3 py-2 font-bold text-foreground tabular-nums">
            স্কোর {bn.format(score)}
          </span>
        </div>
      </div>

      {/* Accessible animated progress bar */}
      <div
        role="progressbar"
        aria-label="অনুশীলনের অগ্রগতি"
        aria-valuenow={currentIndex + 1}
        aria-valuemin={1}
        aria-valuemax={sampleQuestions.length}
        className="mt-4 h-1 w-full overflow-hidden rounded-full bg-background"
      >
        <div
          className="h-full rounded-full bg-primary transition-[width] duration-200 ease-out"
          style={{ width: `${progressPercent}%` }}
        />
      </div>

      {/* Category, Question & Scoring Hint */}
      <div className="mt-6">
        <p className="text-sm font-bold text-foreground/60">{q.category}</p>
        <h3
          id="demo-question"
          className="mt-3 text-xl leading-[1.6] font-extrabold text-balance text-foreground sm:text-2xl"
        >
          {q.question}
        </h3>
        <p className="mt-3 text-sm leading-relaxed text-pretty text-foreground/65">
          সঠিক উত্তরে ১, ভুল উত্তরে −০.২৫। প্রথম উত্তর বাছাই করলে সময় গণনা শুরু হবে।
        </p>
      </div>

      {/* 2x2 Rounded Capsule Options */}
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
            className="grid gap-3 sm:grid-cols-2"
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
                    "group relative flex min-h-17 cursor-pointer items-center gap-3 rounded-2xl border px-4 py-4 text-base leading-snug font-bold transition-[background-color,color,box-shadow] duration-200 ease-out has-focus-visible:ring-3 has-focus-visible:ring-ring/40 sm:text-lg",
                    !isSubmitted &&
                      (isChosen
                        ? "border-foreground bg-foreground text-background shadow-sm"
                        : "border-foreground/15 bg-background text-foreground shadow-sm hover:border-primary/50 hover:bg-background/80 hover:shadow-md"),
                    isSubmitted &&
                      (isCorrect
                        ? "border-success/40 bg-success-subtle text-success"
                        : isChosen
                          ? "border-destructive/40 bg-destructive-subtle text-destructive"
                          : "border-transparent bg-muted/40 text-muted-foreground"),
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
                      "flex size-9 shrink-0 items-center justify-center rounded-xl text-sm font-bold transition-colors duration-200 ease-out",
                      !isSubmitted &&
                        (isChosen
                          ? "bg-background/15 text-background"
                          : "bg-accent/60 text-foreground/65 group-hover:bg-accent group-hover:text-foreground"),
                      isSubmitted &&
                        (isCorrect
                          ? "bg-success-subtle text-success"
                          : isChosen
                            ? "bg-destructive-subtle text-destructive"
                            : "bg-card/80 text-muted-foreground")
                    )}
                  >
                    {OPTION_LETTERS[idx]}
                  </span>
                  <span className="flex-1">{option}</span>
                  {!isSubmitted && isChosen && (
                    <CheckCircle2
                      aria-hidden="true"
                      className="size-5 shrink-0"
                    />
                  )}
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
      <div aria-live="polite" role="status">
        {isSubmitted && (
          <Alert className="mt-5 rounded-2xl border-0 bg-background text-foreground">
            <CircleHelp className="text-primary" aria-hidden="true" />
            <AlertTitle className="text-base font-bold text-foreground">
              {timedOut
                ? "সময় শেষ—সমাধান দেখে নিন"
                : selectedOption === q.correctAnswer
                  ? "সঠিক! কারণটাও জেনে নিন"
                  : "ভুল থেকেই নতুন শেখা"}
            </AlertTitle>
            <AlertDescription className="text-sm leading-relaxed text-pretty text-foreground/75">
              <p className="leading-loose">{q.explanation}</p>
              {timedOut && <p>এই প্রশ্নের জন্য কোনো নম্বর যোগ বা বিয়োগ হয়নি।</p>}
            </AlertDescription>
          </Alert>
        )}
      </div>

      {/* Action footer */}
      <div className="mt-6 flex flex-col-reverse items-stretch justify-between gap-3 rounded-2xl bg-background/45 p-3 sm:flex-row sm:items-center">
        <button
          type="button"
          onClick={handleReset}
          className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold text-muted-foreground transition-colors duration-200 ease-out hover:bg-accent hover:text-foreground"
        >
          <RotateCcw className="size-4" aria-hidden="true" />
          <span>নতুন করে শুরু</span>
        </button>

        {!isSubmitted ? (
          <button
            type="button"
            onClick={handleSubmit}
            disabled={selectedOption === null}
            className="group inline-flex min-h-12 items-center justify-center gap-3 rounded-xl bg-primary px-6 text-base font-bold text-primary-foreground transition-colors duration-200 hover:bg-primary/90 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring disabled:cursor-not-allowed disabled:bg-background disabled:text-foreground/45"
          >
            <span>উত্তর যাচাই করুন</span>
            <ArrowRight
              className="size-4 transition-transform duration-200 ease-out group-hover:translate-x-0.5"
              aria-hidden="true"
            />
          </button>
        ) : (
          <button
            type="button"
            onClick={handleNext}
            className="group inline-flex min-h-12 items-center justify-center gap-3 rounded-xl bg-primary px-6 text-base font-bold text-primary-foreground transition-colors duration-200 hover:bg-primary/90 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
          >
            <span>
              {currentIndex === sampleQuestions.length - 1
                ? "ফলাফল দেখুন"
                : "পরের প্রশ্ন"}
            </span>
            <ArrowRight
              className="size-4 transition-transform duration-200 ease-out group-hover:translate-x-0.5"
              aria-hidden="true"
            />
          </button>
        )}
      </div>
    </div>
  )
}
