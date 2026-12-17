import type { Metadata, Viewport } from "next"
import {
  Anek_Bangla,
  Geist_Mono,
  Google_Sans,
  Noto_Sans_Bengali,
} from "next/font/google"
import "./globals.css"
import { Providers } from "@/components/providers"
import { cn } from "@/lib/utils"

const fontSans = Google_Sans({
  subsets: ["latin"],
  variable: "--font-google-sans",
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

const fontDisplayBangla = Anek_Bangla({
  subsets: ["bengali"],
  axes: ["wdth"],
  variable: "--font-anek-bangla",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
})

const fontMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-geist-mono",
  display: "swap",
})

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
}

export const metadata: Metadata = {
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
    locale: "en_US",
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
        fontMono.variable,
        "font-sans",
        fontSans.variable,
        fontBangla.variable,
        fontDisplayBangla.variable
      )}
    >
      <body className="min-h-screen bg-background text-foreground selection:bg-primary/20 selection:text-foreground">
        <Providers>{children}</Providers>
      </body>
    </html>
  )
}
