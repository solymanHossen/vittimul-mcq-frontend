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
    <Accordion type="single" collapsible aria-label="সাধারণ জিজ্ঞাসার উত্তর">
      {items.map(({ q, a }, index) => (
        <AccordionItem
          key={q}
          value={`question-${index}`}
          className="border-border py-2 first:pt-0"
        >
          <AccordionTrigger className="items-center gap-5 rounded-xl py-5 text-base leading-relaxed hover:no-underline sm:text-lg">
            {q}
          </AccordionTrigger>
          <AccordionContent className="pr-7 pb-6 text-base leading-loose text-muted-foreground">
            <p>{a}</p>
          </AccordionContent>
        </AccordionItem>
      ))}
    </Accordion>
  )
}
