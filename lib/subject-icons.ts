import {
  Atom,
  BookOpen,
  Calculator,
  Coins,
  FlaskConical,
  Globe2,
  Languages,
  Leaf,
  type LucideIcon,
} from "lucide-react"

export interface SubjectVisual {
  icon: LucideIcon
  iconToneClass: string
}

export function getSubjectVisual(slugOrName: string): SubjectVisual {
  const s = slugOrName.toLowerCase()
  if (s.includes("bio") || s.includes("জীববিজ্ঞান")) {
    return {
      icon: Leaf,
      iconToneClass: "bg-success-subtle text-success",
    }
  }
  if (s.includes("bangladesh") || s.includes("বাংলাদেশ")) {
    return { icon: Globe2, iconToneClass: "bg-accent text-accent-text" }
  }
  if (s.includes("bangla") || s.includes("বাংলা")) {
    return { icon: BookOpen, iconToneClass: "bg-accent text-accent-text" }
  }
  if (s.includes("english")) {
    return { icon: Languages, iconToneClass: "bg-accent text-accent-text" }
  }
  if (s.includes("math") || s.includes("গাণিতিক")) {
    return { icon: Calculator, iconToneClass: "bg-accent text-accent-text" }
  }
  if (
    s.includes("bank") ||
    s.includes("econ") ||
    s.includes("ict") ||
    s.includes("ব্যাংকিং")
  ) {
    return { icon: Coins, iconToneClass: "bg-accent text-accent-text" }
  }
  if (s.includes("phys") || s.includes("পদার্থ")) {
    return { icon: Atom, iconToneClass: "bg-accent text-accent-text" }
  }
  if (s.includes("chem") || s.includes("রসায়ন") || s.includes("রসায়ন")) {
    return { icon: FlaskConical, iconToneClass: "bg-accent text-accent-text" }
  }
  return { icon: BookOpen, iconToneClass: "bg-accent text-accent-text" }
}
