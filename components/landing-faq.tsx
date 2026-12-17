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
          className="rounded-2xl border border-border bg-background/60 px-5.5 shadow-xs transition-[border-color,box-shadow,background-color] duration-200 ease-out hover:border-primary/35 hover:shadow-sm data-[state=open]:border-primary/40 data-[state=open]:bg-card data-[state=open]:shadow-md sm:px-6.5 dark:bg-background/40 dark:data-[state=open]:bg-card"
        >
          <AccordionTrigger className="items-center gap-5 py-5 text-[16px] leading-relaxed font-semibold text-foreground transition-colors duration-200 ease-out hover:text-primary hover:no-underline data-[state=open]:text-primary sm:text-[17px]">
            {q}
          </AccordionTrigger>
          <AccordionContent className="pr-6 pb-5.5 text-[15px] leading-[1.82] font-normal text-pretty text-muted-foreground sm:text-[15.5px]">
            <p>{a}</p>
          </AccordionContent>
        </AccordionItem>
      ))}
    </Accordion>
  )
}
