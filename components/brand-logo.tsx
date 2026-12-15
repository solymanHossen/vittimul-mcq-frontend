import Image from "next/image"
import logoLight from "@/public/images/vittimul-logo.png"
import logoDark from "@/public/images/vittimul-logo-dark.png"
import logoMark from "@/public/images/vittimul-logo-mark.png"
import { cn } from "@/lib/utils"

interface BrandLogoProps {
  size?: "sm" | "md" | "lg"
  forceDark?: boolean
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
        className
      )}
    >
      <Image
        src={logoMark}
        alt=""
        aria-hidden="true"
        fill
        sizes="48px"
        className="object-contain"
      />
    </span>
  )
}

export function BrandLogo({
  size = "md",
  forceDark = false,
  className,
}: BrandLogoProps) {
  const heightClass =
    size === "lg"
      ? "h-14 sm:h-16"
      : size === "sm"
        ? "h-9 sm:h-10"
        : "h-11 sm:h-12"

  return (
    <span className={cn("inline-flex shrink-0 items-center", className)}>
      {forceDark ? (
        <Image
          src={logoDark}
          alt="Vittimul MCQ"
          width={748}
          height={321}
          priority
          className={cn("w-auto object-contain", heightClass)}
        />
      ) : (
        <>
          <Image
            src={logoLight}
            alt="Vittimul MCQ"
            width={748}
            height={321}
            priority
            className={cn("w-auto object-contain dark:hidden", heightClass)}
          />
          <Image
            src={logoDark}
            alt="Vittimul MCQ"
            width={748}
            height={321}
            priority
            className={cn(
              "hidden w-auto object-contain dark:block",
              heightClass
            )}
          />
        </>
      )}
    </span>
  )
}
