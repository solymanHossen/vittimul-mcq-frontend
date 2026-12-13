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
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
  CardFooter,
} from "@/components/ui/card"
import { FieldSet, FieldLegend } from "@/components/ui/field"
import { Label } from "@/components/ui/label"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Separator } from "@/components/ui/separator"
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

  if (completed)
    return (
      <Card lang="bn" className="mx-auto w-full max-w-3xl rounded-3xl">
        <CardHeader className="justify-items-center gap-4 text-center">
          <Trophy className="size-10 text-primary" aria-hidden="true" />
          <Badge variant="secondary">নমুনা অনুশীলন শেষ</Badge>
          <CardTitle role="heading" aria-level={3}>
            ছোট অনুশীলন, শেখার নতুন শুরু।
          </CardTitle>
          <CardDescription>
            আপনার স্কোর {bn.format(score)} / {bn.format(sampleQuestions.length)}।
            আরও বিষয় নিয়ে অনুশীলন করতে নিজের অ্যাকাউন্ট তৈরি করুন।
          </CardDescription>
        </CardHeader>
        <CardFooter className="flex-wrap justify-center gap-3">
          <Button variant="outline" onClick={handleReset}>
            <RotateCcw data-icon="inline-start" />
            আবার চেষ্টা করুন
          </Button>
          <Button asChild>
            <Link href="/register">
              শেখা শুরু করুন
              <ArrowRight data-icon="inline-end" />
            </Link>
          </Button>
        </CardFooter>
      </Card>
    )

  return (
    <Card lang="bn" className="mx-auto w-full max-w-3xl gap-0 rounded-3xl py-0">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-muted/40 px-5 py-4 sm:px-7">
        <Badge variant="secondary">
          প্রশ্ন {bn.format(currentIndex + 1)} /{" "}
          {bn.format(sampleQuestions.length)}
        </Badge>
        <div className="flex flex-wrap items-center gap-4 text-sm">
          <span
            className={cn(
              "inline-flex items-center gap-1.5 tabular-nums",
              secondsLeft < 10 ? "text-destructive" : "text-muted-foreground"
            )}
          >
            <Timer className="size-4" aria-hidden="true" />
            {timedOut ? "সময় শেষ" : `${bn.format(secondsLeft)} সেকেন্ড`}
          </span>
          <span className="text-foreground">স্কোর {bn.format(score)}</span>
        </div>
      </div>
      <Separator />
      <CardHeader className="gap-3 px-5 pt-6 pb-5 sm:px-7 sm:pt-7">
        <p className="text-sm font-medium text-primary">{q.category}</p>
        <CardTitle
          role="heading"
          aria-level={3}
          id="demo-question"
          className="text-xl leading-relaxed sm:text-2xl"
        >
          {q.question}
        </CardTitle>
        <CardDescription>
          সঠিক উত্তরে ১, ভুল উত্তরে −০.২৫। প্রথম উত্তর বাছাই করলে সময় গণনা শুরু হবে।
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-5 px-5 pb-6 sm:px-7 sm:pb-7">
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
                    "relative flex min-h-16 cursor-pointer items-center gap-3 rounded-2xl border p-4 text-base font-normal leading-relaxed transition-colors has-focus-visible:ring-3 has-focus-visible:ring-ring/40",
                    !isSubmitted &&
                      (isChosen
                        ? "border-primary bg-accent text-accent-foreground"
                        : "border-border bg-background hover:bg-accent/50"),
                    isSubmitted &&
                      (isCorrect
                        ? "border-success/50 bg-success-subtle text-success"
                        : isChosen
                          ? "border-destructive/50 bg-destructive-subtle text-destructive"
                          : "border-border text-muted-foreground"),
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
                      "flex size-8 shrink-0 items-center justify-center rounded-full text-sm",
                      isChosen
                        ? "bg-primary text-primary-foreground"
                        : "bg-muted text-muted-foreground"
                    )}
                  >
                    {["ক", "খ", "গ", "ঘ"][idx]}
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
        {isSubmitted && (
          <Alert>
            <CircleHelp aria-hidden="true" />
            <AlertTitle>
              {timedOut
                ? "সময় শেষ—সমাধান দেখে নিন"
                : selectedOption === q.correctAnswer
                  ? "সঠিক! কারণটাও জেনে নিন"
                  : "ভুল থেকেই নতুন শেখা"}
            </AlertTitle>
            <AlertDescription>
              <p className="leading-loose">{q.explanation}</p>
              {timedOut && <p>এই প্রশ্নের জন্য কোনো নম্বর যোগ বা বিয়োগ হয়নি।</p>}
            </AlertDescription>
          </Alert>
        )}
        <Separator />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Button type="button" variant="ghost" size="sm" onClick={handleReset}>
            <RotateCcw data-icon="inline-start" />
            নতুন করে শুরু
          </Button>
          {!isSubmitted ? (
            <Button
              type="button"
              onClick={handleSubmit}
              disabled={selectedOption === null}
            >
              উত্তর যাচাই করুন
              <ArrowRight data-icon="inline-end" />
            </Button>
          ) : (
            <Button type="button" onClick={handleNext}>
              {currentIndex === sampleQuestions.length - 1
                ? "ফলাফল দেখুন"
                : "পরের প্রশ্ন"}
              <ArrowRight data-icon="inline-end" />
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  )
}
