import type { Metadata, Viewport } from "next"
import { Open_Sans, Noto_Sans_Bengali } from "next/font/google"
import "./globals.css"
import { Providers } from "@/components/providers"
import { cn } from "@/lib/utils"

const fontSans = Open_Sans({
  subsets: ["latin"],
  variable: "--font-open-sans",
  display: "swap",
  adjustFontFallback: false,
  fallback: ["ui-sans-serif", "system-ui", "sans-serif"],
})

const fontBangla = Noto_Sans_Bengali({
  subsets: ["bengali"],
  variable: "--font-noto-sans-bengali",
  display: "swap",
  adjustFontFallback: false,
})

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f4f6f8" },
    { media: "(prefers-color-scheme: dark)", color: "#141923" },
  ],
}

const appBaseUrl =
  process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "") || "https://vittimul.com"

export const metadata: Metadata = {
  metadataBase: new URL(appBaseUrl),
  alternates: {
    canonical: "/",
  },
  title: {
    default: "Vittimul MCQ — Live MCQ & Exam Preparation Platform",
    template: "%s | Vittimul MCQ",
  },
  description:
    "Next-generation live competitive examination, model test, and MCQ preparation platform with real-time rankings and in-depth performance analytics.",
  keywords: [
    "Vittimul MCQ",
    "Live MCQ",
    "Online Exam",
    "Job Preparation",
    "BCS",
    "Model Test",
    "Quiz",
    "Competitive Exams",
  ],
  authors: [{ name: "Solyman Hossen" }],
  creator: "Solyman Hossen",
  openGraph: {
    title: "Vittimul MCQ — Live MCQ & Exam Preparation Platform",
    description:
      "Prepare for competitive exams with real-time live MCQs, instant rankings, and comprehensive topic analytics.",
    type: "website",
    locale: "bn_BD",
    images: [
      {
        url: "/images/vittimul-students-app-hero.webp",
        width: 1200,
        height: 630,
        alt: "Vittimul MCQ — Exam Preparation Platform",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Vittimul MCQ — Live MCQ & Exam Preparation Platform",
    description:
      "Prepare for BCS, Bank, NTRCA, and competitive exams with live model tests, spaced review, and analytics.",
    images: ["/images/vittimul-students-app-hero.webp"],
  },
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={cn(
        "antialiased",
        "font-sans",
        fontSans.variable,
        fontBangla.variable
      )}
    >
      <body className="min-h-screen bg-background text-foreground selection:bg-primary/20 selection:text-foreground">
        <Providers>{children}</Providers>
      </body>
    </html>
  )
}
