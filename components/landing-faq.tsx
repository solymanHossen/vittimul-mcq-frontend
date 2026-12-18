"use client"

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion"

export function LandingFaq({
  items,
}: {
  items: ReadonlyArray<{ q: string; a: string }>
}) {
  return (
    <Accordion
      type="single"
      collapsible
      aria-label="সাধারণ জিজ্ঞাসার উত্তর"
      className="flex flex-col gap-3"
    >
      {items.map(({ q, a }, index) => (
        <AccordionItem
          key={q}
          value={`question-${index}`}
          className="rounded-2xl border-0 bg-card px-5 transition-colors duration-200 not-last:border-0 data-[state=open]:bg-accent/60 sm:px-6"
        >
          <AccordionTrigger className="items-center gap-5 border-0 py-4 text-xl leading-relaxed font-bold text-foreground transition-colors duration-200 ease-out hover:text-primary hover:no-underline data-[state=open]:text-primary sm:text-2xl">
            {q}
          </AccordionTrigger>
          <AccordionContent className="pr-6 pb-5 text-lg leading-[1.82] font-medium text-pretty text-foreground/65 sm:text-lg">
            <p>{a}</p>
          </AccordionContent>
        </AccordionItem>
      ))}
    </Accordion>
  )
}
