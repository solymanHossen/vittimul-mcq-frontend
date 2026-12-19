import Image from "next/image"
import logo from "@/public/images/vittimul-logo.png"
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
        "relative inline-flex shrink-0 items-center justify-center",
        "dark:rounded-lg dark:bg-white dark:p-1",
        className
      )}
    >
      <Image
        src={logo}
        alt=""
        aria-hidden="true"
        fill
        sizes="56px"
        className="object-cover object-left"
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
          ? "rounded-md bg-white px-1.5"
          : "dark:rounded-md dark:bg-white dark:px-1.5",
        className
      )}
    >
      <Image
        src={logo}
        alt="Vittimul MCQ"
        width={2007}
        height={783}
        priority
        sizes={imageSizes}
        className={cn("w-auto object-contain", heightClass)}
      />
    </span>
  )
}
