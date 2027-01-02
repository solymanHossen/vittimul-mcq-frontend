export const EXAM_SECTIONS = [
  {
    key: "LIVE",
    label: "Live",
    shortLabel: "Live",
    href: "/exams",
    title: "Live exams",
  },
  {
    key: "ROUTINE",
    label: "Routine",
    shortLabel: "Routine",
    href: "/exams/routine",
    title: "Exam routine",
  },
  {
    key: "UPCOMING",
    label: "Upcoming",
    shortLabel: "Upcoming",
    href: "/exams/upcoming",
    title: "Upcoming exams",
  },
  {
    key: "RESULTS",
    label: "My Results",
    shortLabel: "Results",
    href: "/exams/results",
    title: "My results",
  },
  {
    key: "ALL",
    label: "All",
    shortLabel: "All",
    href: "/exams/all",
    title: "All exams",
  },
] as const

export type ExamSectionKey = (typeof EXAM_SECTIONS)[number]["key"]
