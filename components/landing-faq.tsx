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
      className="flex flex-col border-t border-border"
    >
      {items.map(({ q, a }, index) => (
        <AccordionItem
          key={q}
          value={`question-${index}`}
          className="border-b border-border bg-transparent px-0 transition-colors duration-200"
        >
          <AccordionTrigger className="items-center gap-5 py-5 text-lg leading-relaxed font-bold text-foreground transition-colors duration-200 ease-out hover:text-primary hover:no-underline data-[state=open]:text-primary sm:text-xl">
            {q}
          </AccordionTrigger>
          <AccordionContent className="pr-6 pb-6 text-base leading-[1.82] font-medium text-pretty text-foreground/65 sm:text-base">
            <p>{a}</p>
          </AccordionContent>
        </AccordionItem>
      ))}
    </Accordion>
  )
}
