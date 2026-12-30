import Image from "next/image"
import logo from "@/public/images/vittimul-logo.webp"
import logoIcon from "@/public/images/vittimul-logo-icon.png"
import { cn } from "@/lib/utils"

interface BrandLogoProps {
  size?: "sm" | "md" | "lg"
  onDarkSurface?: boolean
  className?: string
}

export function BrandLogoMark({
  className = "size-9",
}: {
  className?: string
}) {
  return (
    <span
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-md",
        "dark:bg-white/95 dark:p-1 dark:shadow-2xs",
        className
      )}
    >
      <Image
        src={logoIcon}
        alt=""
        aria-hidden="true"
        fill
        sizes="56px"
        className="object-contain"
      />
    </span>
  )
}

export function BrandLogo({
  size = "md",
  onDarkSurface = false,
  className,
}: BrandLogoProps) {
  const heightClass =
    size === "lg"
      ? "h-14 sm:h-16"
      : size === "sm"
        ? "h-9 sm:h-10"
        : "h-11 sm:h-12"
  const imageSizes = size === "lg" ? "200px" : size === "sm" ? "128px" : "160px"

  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center",
        onDarkSurface
          ? "rounded-md bg-white/95 px-2 py-0.5 shadow-2xs"
          : "dark:rounded-md dark:bg-white/95 dark:px-2 dark:py-0.5 dark:shadow-2xs",
        className
      )}
    >
      <Image
        src={logo}
        alt="Vittimul MCQ"
        width={640}
        height={250}
        priority
        sizes={imageSizes}
        className={cn("w-auto object-contain", heightClass)}
      />
    </span>
  )
}
