"use client"

import { useState } from "react"
import { Check, RotateCcw, Sparkles } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card"
import { FieldSet, FieldLegend } from "@/components/ui/field"
import { Label } from "@/components/ui/label"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { cn } from "@/lib/utils"

const OPTIONS = [
  { value: 100, label: "১০০" },
  { value: 150, label: "১৫০" },
  { value: 200, label: "২০০" },
  { value: 250, label: "২৫০" },
]

export function HeroPractice() {
  const [answer, setAnswer] = useState<number | null>(null)
  const [checked, setChecked] = useState(false)
  const correct = answer === 200

  return (
    <Card
      id="hero-practice"
      className="scroll-mt-24 gap-8 rounded-[2rem] border-0 p-6 sm:p-8 lg:p-9"
    >
      <CardHeader className="flex flex-row items-center gap-3 p-0">
        <span className="flex size-11 items-center justify-center rounded-2xl bg-accent text-accent-foreground">
          <Sparkles className="size-5" aria-hidden="true" />
        </span>
        <div>
          <CardTitle
            role="heading"
            aria-level={2}
            className="text-lg font-medium tracking-normal"
          >
            A little practice, right here
          </CardTitle>
          <CardDescription className="mt-0.5">
            One question. A step forward.
          </CardDescription>
        </div>
      </CardHeader>

      <CardContent className="p-0">
        <form
          onSubmit={(event) => {
            event.preventDefault()
            if (answer !== null) setChecked(true)
          }}
        >
          <FieldSet disabled={checked}>
            <FieldLegend className="w-full">
              <span className="mb-3 block text-xs font-medium text-muted-foreground">
                QUANTITATIVE APTITUDE
              </span>
              <span
                lang="bn"
                className="block text-[22px] leading-relaxed wrap-anywhere text-pretty font-medium sm:text-2xl"
              >
                একটি সংখ্যার ২০% যদি ৪০ হয়, তাহলে সংখ্যাটি কত?
              </span>
            </FieldLegend>
            <RadioGroup
              value={answer !== null ? String(answer) : ""}
              disabled={checked}
              onValueChange={(val) => setAnswer(Number(val))}
              className="mt-6 grid grid-cols-2 gap-3"
            >
              {OPTIONS.map((option) => {
                const optionId = `hero-opt-${option.value}`
                return (
                  <Label
                    key={option.value}
                    htmlFor={optionId}
                    className={cn(
                      "flex min-h-16 cursor-pointer items-center gap-3 rounded-2xl border px-4 py-3 font-normal transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-3 has-focus-visible:outline-ring",
                      answer === option.value
                        ? "border-primary bg-accent text-accent-foreground"
                        : "border-border bg-background hover:bg-muted",
                      checked && "cursor-default"
                    )}
                  >
                    <RadioGroupItem
                      id={optionId}
                      value={String(option.value)}
                      disabled={checked}
                    />
                    <span lang="bn" className="text-lg">
                      {option.label}
                    </span>
                    {checked && option.value === 200 && (
                      <Check
                        className="ml-auto size-4 text-success"
                        aria-label="Correct answer"
                      />
                    )}
                  </Label>
                )
              })}
            </RadioGroup>
          </FieldSet>

          <div className="mt-6">
            {checked ? (
              <Button
                type="button"
                variant="secondary"
                className="w-full"
                onClick={() => {
                  setAnswer(null)
                  setChecked(false)
                }}
              >
                <RotateCcw data-icon="inline-start" />
                Try again
              </Button>
            ) : (
              <Button
                type="submit"
                className="w-full"
                disabled={answer === null}
              >
                Check answer
              </Button>
            )}
          </div>
          <p
            aria-live="polite"
            className={cn(
              "mt-4 min-h-12 text-sm leading-relaxed",
              checked && correct ? "text-success" : "text-muted-foreground"
            )}
          >
            {checked ? (
              <>
                <span className="font-medium">
                  {correct ? "Nicely done!" : "Keep going — the answer is 200."}
                </span>{" "}
                40 ÷ 0.20 = 200. Every question is a chance to learn.
              </>
            ) : (
              "Choose an answer to see a clear, step-by-step explanation. No sign-in needed."
            )}
          </p>
        </form>
      </CardContent>
    </Card>
  )
}
