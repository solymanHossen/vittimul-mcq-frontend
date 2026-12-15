import { Suspense } from "react"
import { Google_Sans_Flex } from "next/font/google"
import { AuthShell } from "@/components/auth/auth-shell"
import { AuthLoading } from "@/components/auth/auth-loading"

const authDisplay = Google_Sans_Flex({
  subsets: ["latin"],
  axes: ["opsz", "wdth"],
  variable: "--font-auth-display",
  display: "swap",
  adjustFontFallback: false,
  fallback: ["ui-sans-serif", "system-ui", "sans-serif"],
})

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <div className={authDisplay.variable}>
      <Suspense fallback={<AuthLoading />}>
        <AuthShell>{children}</AuthShell>
      </Suspense>
    </div>
  )
}
