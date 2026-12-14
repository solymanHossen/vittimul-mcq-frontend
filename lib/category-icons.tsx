import {
  Award,
  Bookmark,
  BookOpen,
  BriefcaseBusiness,
  Building2,
  Compass,
  Cpu,
  FlaskConical,
  Globe,
  GraduationCap,
  Landmark,
  Scale,
  School,
  Shield,
  Stethoscope,
  type LucideIcon,
} from "lucide-react"

export const DEFAULT_BRAND_ICON = "graduation-cap"

export interface CategoryIconOption {
  key: string
  label: string
  icon: LucideIcon
}

export const CATEGORY_ICON_OPTIONS: CategoryIconOption[] = [
  { key: "landmark", label: "BCS / Civil Service", icon: Landmark },
  { key: "school", label: "Primary / School", icon: School },
  { key: "building-2", label: "Bank / Finance", icon: Building2 },
  { key: "award", label: "NTRCA / Merit", icon: Award },
  { key: "stethoscope", label: "Medical / Health", icon: Stethoscope },
  { key: "graduation-cap", label: "University / Admission", icon: GraduationCap },
  { key: "cpu", label: "Engineering / Tech", icon: Cpu },
  { key: "compass", label: "Foundation / General", icon: Compass },
  { key: "briefcase", label: "Govt / Career Job", icon: BriefcaseBusiness },
  { key: "book-open", label: "Academic / Board", icon: BookOpen },
  { key: "flask", label: "Science / Research", icon: FlaskConical },
  { key: "scale", label: "Law / Judiciary", icon: Scale },
  { key: "globe", label: "IELTS / Global", icon: Globe },
  { key: "shield", label: "Defense / Cadet", icon: Shield },
  { key: "bookmark", label: "Special / Featured", icon: Bookmark },
]

const ICON_BY_KEY = new Map<string, LucideIcon>(
  CATEGORY_ICON_OPTIONS.map((opt) => [opt.key, opt.icon])
)

export function normalizeBrandIcon(input?: string | null): string {
  if (!input) return DEFAULT_BRAND_ICON
  const clean = input.trim().toLowerCase()
  return ICON_BY_KEY.has(clean) ? clean : DEFAULT_BRAND_ICON
}

export function getCategoryIcon(key?: string | null): LucideIcon {
  return ICON_BY_KEY.get(normalizeBrandIcon(key)) ?? GraduationCap
}

export function CategoryBrandIcon({
  iconKey,
  className = "size-3.5",
  strokeWidth = 1.9,
}: {
  iconKey?: string | null
  className?: string
  strokeWidth?: number
}) {
  const props = { className, strokeWidth, "aria-hidden": true as const }
  switch (normalizeBrandIcon(iconKey)) {
    case "landmark":
      return <Landmark {...props} />
    case "school":
      return <School {...props} />
    case "building-2":
      return <Building2 {...props} />
    case "award":
      return <Award {...props} />
    case "stethoscope":
      return <Stethoscope {...props} />
    case "cpu":
      return <Cpu {...props} />
    case "compass":
      return <Compass {...props} />
    case "briefcase":
      return <BriefcaseBusiness {...props} />
    case "book-open":
      return <BookOpen {...props} />
    case "flask":
      return <FlaskConical {...props} />
    case "scale":
      return <Scale {...props} />
    case "globe":
      return <Globe {...props} />
    case "shield":
      return <Shield {...props} />
    case "bookmark":
      return <Bookmark {...props} />
    case "graduation-cap":
    default:
      return <GraduationCap {...props} />
  }
}
