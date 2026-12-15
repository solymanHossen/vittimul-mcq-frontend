import Image from "next/image"
import logoTopLight from "@/public/images/vittimul-logo-top.png"
import logoTopDark from "@/public/images/vittimul-logo-top-dark.png"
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
  const lockupHeight =
    size === "lg"
      ? "h-10.5 sm:h-12"
      : size === "sm"
        ? "h-6.5 sm:h-7"
        : "h-7.5 sm:h-8.5"

  const taglineClass =
    size === "lg"
      ? "mt-1.5 gap-2 text-[12px] sm:text-[13px]"
      : size === "sm"
        ? "mt-0.5 gap-1 text-[9px]"
        : "mt-1 gap-1.5 text-[10px] sm:text-[10.5px]"

  const dotClass = size === "lg" ? "size-1.5" : "size-1"

  return (
    <span
      className={cn(
        "inline-flex shrink-0 flex-col items-center leading-none",
        className
      )}
    >
      {forceDark ? (
        <Image
          src={logoTopDark}
          alt="Vittimul MCQ"
          width={748}
          height={256}
          priority
          className={cn("w-auto object-contain", lockupHeight)}
        />
      ) : (
        <>
          <Image
            src={logoTopLight}
            alt="Vittimul MCQ"
            width={748}
            height={256}
            priority
            className={cn("w-auto object-contain dark:hidden", lockupHeight)}
          />
          <Image
            src={logoTopDark}
            alt="Vittimul MCQ"
            width={748}
            height={256}
            priority
            className={cn(
              "hidden w-auto object-contain dark:block",
              lockupHeight
            )}
          />
        </>
      )}
      <span
        lang="bn"
        className={cn(
          "inline-flex items-center font-semibold tracking-normal whitespace-nowrap",
          forceDark ? "text-[#e2e8f0]" : "text-[#081c59] dark:text-[#e2e8f0]",
          taglineClass
        )}
      >
        <span>শিখুন</span>
        <span
          aria-hidden="true"
          className={cn("rounded-full bg-[#0057ff]", dotClass)}
        />
        <span>অনুশীলন করুন</span>
        <span
          aria-hidden="true"
          className={cn("rounded-full bg-[#f97316]", dotClass)}
        />
        <span>এগিয়ে যান</span>
      </span>
    </span>
  )
}
