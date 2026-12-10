"use client"

import { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card"
import { CheckCircle2, XCircle, Timer, Award, RotateCcw } from "lucide-react"

interface Question {
  id: number
  question: string
  category: string
  options: string[]
  correctAnswer: number
  explanation: string
}

const sampleQuestions: Question[] = [
  {
    id: 1,
    category: "BCS Preliminary • Bangladesh Affairs",
    question:
      "Which constitutional amendment of Bangladesh reinstated the secularism principle in the Constitution?",
    options: [
      "12th Amendment",
      "14th Amendment",
      "15th Amendment",
      "16th Amendment",
    ],
    correctAnswer: 2,
    explanation:
      "The 15th Amendment Act (passed in June 2011) restored the four fundamental state principles of 1972: Nationalism, Socialism, Democracy, and Secularism.",
  },
  {
    id: 2,
    category: "Bank Recruitment • Quantitative Aptitude",
    question:
      "If the price of an article is increased by 20% and then decreased by 20%, what is the net percentage change in price?",
    options: [
      "No change (0%)",
      "4% decrease",
      "4% increase",
      "2% decrease",
    ],
    correctAnswer: 1,
    explanation:
      "Using the successive change formula: (+20) + (-20) + (20 × -20)/100 = -4%. Therefore, there is a net 4% decrease.",
  },
  {
    id: 3,
    category: "English Grammar • BCS & NTRCA",
    question:
      "Choose the correct passive form of: 'Who taught you English?'",
    options: [
      "By whom were you taught English?",
      "Who was taught English by you?",
      "By whom you were taught English?",
      "Whom were you taught English by?",
    ],
    correctAnswer: 0,
    explanation:
      "Interrogative sentences starting with 'Who' transform to 'By whom' + auxiliary verb ('were') + subject ('you') + past participle ('taught') + object ('English').",
  },
]

export function InteractiveMcqDemo() {
  const [currentIndex, setCurrentIndex] = useState(0)
  const [selectedOption, setSelectedOption] = useState<number | null>(null)
  const [isSubmitted, setIsSubmitted] = useState(false)
  const [score, setScore] = useState(0)
  const [secondsLeft, setSecondsLeft] = useState(45)

  const q = sampleQuestions[currentIndex]!

  useEffect(() => {
    if (isSubmitted || secondsLeft <= 0) return
    const timer = setInterval(() => {
      setSecondsLeft((prev) => Math.max(0, prev - 1))
    }, 1000)
    return () => clearInterval(timer)
  }, [isSubmitted, secondsLeft])

  const handleSelect = (idx: number) => {
    if (isSubmitted) return
    setSelectedOption(idx)
  }

  const handleSubmit = () => {
    if (selectedOption === null || isSubmitted) return
    setIsSubmitted(true)
    if (selectedOption === q.correctAnswer) {
      setScore((prev) => prev + 1)
    } else {
      setScore((prev) => prev - 0.25)
    }
  }

  const handleNext = () => {
    const nextIdx = (currentIndex + 1) % sampleQuestions.length
    setCurrentIndex(nextIdx)
    setSelectedOption(null)
    setIsSubmitted(false)
    setSecondsLeft(45)
  }

  const handleReset = () => {
    setCurrentIndex(0)
    setSelectedOption(null)
    setIsSubmitted(false)
    setScore(0)
    setSecondsLeft(45)
  }

  return (
    <Card className="mx-auto w-full max-w-3xl gap-0 py-0">
      {/* Flush Top Exam Status Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-secondary/50 px-6 py-4 text-sm sm:px-7">
        <div className="flex items-center gap-2.5 font-medium text-foreground">
          <span className="h-2 w-2 rounded-full bg-foreground" />
          <span>
            Question {currentIndex + 1} of {sampleQuestions.length}
          </span>
        </div>
        <div className="flex items-center gap-5">
          <div className="flex items-center gap-1.5 font-mono text-sm">
            <Timer
              className={`h-4 w-4 ${secondsLeft < 10 ? "text-destructive" : "text-muted-foreground"}`}
            />
            <span
              className={
                secondsLeft < 10
                  ? "font-semibold text-destructive"
                  : "font-semibold text-foreground"
              }
            >
              00:{secondsLeft < 10 ? `0${secondsLeft}` : secondsLeft}
            </span>
          </div>
          <div className="flex items-center gap-1.5 font-semibold text-foreground">
            <Award className="h-4 w-4 text-muted-foreground" />
            <span>Score: {score.toFixed(2)}</span>
          </div>
        </div>
      </div>

      <CardHeader className="px-6 pt-6 pb-4 sm:px-7">
        <Badge variant="secondary" className="w-fit">
          {q.category}
        </Badge>
        <CardTitle className="pt-2 text-xl leading-snug font-semibold text-foreground">
          {q.question}
        </CardTitle>
        <CardDescription>
          Negative marking: -0.25 for incorrect answers. Select the single best
          answer.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-5 px-6 pb-7 sm:px-7">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {q.options.map((option, idx) => {
            const letter = String.fromCharCode(65 + idx)
            const isChosen = selectedOption === idx
            const isCorrect = idx === q.correctAnswer

            let optionClasses =
              "relative flex items-center gap-3 rounded-2xl border p-4 text-left text-sm font-medium transition-colors cursor-pointer select-none"

            if (!isSubmitted) {
              if (isChosen) {
                optionClasses += " border-primary bg-secondary text-foreground"
              } else {
                optionClasses +=
                  " border-border bg-background hover:bg-secondary/50"
              }
            } else {
              if (isCorrect) {
                optionClasses +=
                  " border-primary bg-secondary font-semibold text-foreground"
              } else if (isChosen && !isCorrect) {
                optionClasses +=
                  " border-destructive bg-destructive/10 text-destructive line-through"
              } else {
                optionClasses += " border-border opacity-45"
              }
            }

            return (
              <button
                key={idx}
                type="button"
                onClick={() => handleSelect(idx)}
                disabled={isSubmitted}
                className={optionClasses}
              >
                <span
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold transition-colors ${
                    isSubmitted && isChosen && !isCorrect
                      ? "bg-destructive text-primary-foreground"
                      : isChosen || (isSubmitted && isCorrect)
                        ? "bg-primary text-primary-foreground"
                        : "bg-secondary text-secondary-foreground"
                  }`}
                >
                  {letter}
                </span>
                <span className="flex-1 text-sm">{option}</span>
                {isSubmitted && isCorrect && (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-foreground" />
                )}
                {isSubmitted && isChosen && !isCorrect && (
                  <XCircle className="h-4 w-4 shrink-0 text-destructive" />
                )}
              </button>
            )
          })}
        </div>

        {isSubmitted && (
          <div className="rounded-2xl border border-border bg-secondary/50 p-4 text-sm leading-relaxed">
            <p className="font-semibold text-foreground">Explanation</p>
            <p className="mt-1 text-muted-foreground">{q.explanation}</p>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-5">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleReset}
          >
            <RotateCcw className="h-4 w-4" />
            Restart
          </Button>

          {!isSubmitted ? (
            <Button
              type="button"
              size="lg"
              onClick={handleSubmit}
              disabled={selectedOption === null}
            >
              Submit Answer
            </Button>
          ) : (
            <Button type="button" size="lg" onClick={handleNext}>
              Next Question &rarr;
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  )
}
