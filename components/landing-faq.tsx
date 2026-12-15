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
      className="flex flex-col gap-3.5"
    >
      {items.map(({ q, a }, index) => (
        <AccordionItem
          key={q}
          value={`question-${index}`}
          className="rounded-[22px] border-0 bg-card px-5.5 shadow-[0_12px_30px_-8px_rgba(37,99,235,0.1),0_3px_12px_-2px_rgba(15,23,42,0.04)] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:shadow-[0_16px_36px_-8px_rgba(29,110,240,0.15)] data-[state=open]:shadow-[0_18px_40px_-10px_rgba(29,110,240,0.18)] sm:px-6.5 dark:shadow-[0_14px_34px_-6px_rgba(0,0,0,0.45),0_4px_12px_rgba(0,0,0,0.26)]"
        >
          <AccordionTrigger className="items-center gap-5 py-5 text-[16px] leading-relaxed font-semibold text-[#0f172a] transition-colors duration-200 hover:text-[#155cd4] hover:no-underline data-[state=open]:text-[#1d6ef0] sm:text-[17.5px] dark:text-foreground dark:hover:text-primary dark:data-[state=open]:text-primary">
            {q}
          </AccordionTrigger>
          <AccordionContent className="pr-6 pb-5.5 text-[15px] leading-[1.82] font-normal text-[#475569] sm:text-[15.5px] dark:text-muted-foreground">
            <p>{a}</p>
          </AccordionContent>
        </AccordionItem>
      ))}
    </Accordion>
  )
}
