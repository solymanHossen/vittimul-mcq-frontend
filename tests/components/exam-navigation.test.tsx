// @vitest-environment happy-dom
import { expect, it, vi } from "vitest"
import { render, screen } from "@testing-library/react"
import { ExamSectionPage, EXAM_SECTIONS } from "@/components/platform/exam-section-page"
import ExamsPage from "@/app/(workspace)/(protected)/exams/page"

vi.mock("@/components/platform/exams-catalog-client", () => ({ ExamsCatalogClient: ({ section }: { section: string }) => <div>{section} catalog</div> }))
vi.mock("@/components/platform/routine-and-results-panels", () => ({ ExamRoutinePanel: () => <div>Routine list</div>, CentralResultsPanel: () => <div>Results list</div> }))
vi.mock("next/navigation", () => ({ redirect: (url: string) => { throw new Error(`Redirect: ${url}`) } }))

it.each(EXAM_SECTIONS)("provides a separate $label page with real navigation links", section => {
  render(<ExamSectionPage section={section.key} />)
  expect(screen.getByRole("heading", { level: 1, name: section.title })).toBeInTheDocument()
  for (const item of EXAM_SECTIONS) {
    const link = screen.getByRole("link", { name: item.label })
    expect(link).toHaveAttribute("href", item.href)
    if (item.key === section.key) expect(link).toHaveAttribute("aria-current", "page")
    else expect(link).not.toHaveAttribute("aria-current")
  }
})

it("preserves old result links by redirecting to the results page", async () => {
  await expect(ExamsPage({ searchParams: Promise.resolve({ tab: "results" }) })).rejects.toThrow("Redirect: /exams/results")
})
