import Link from "next/link"

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-background px-4 py-12">
      <Link
        href="/"
        className="mb-8 text-2xl font-semibold tracking-tight text-foreground"
      >
        Vittimul MCQ
      </Link>
      <div className="flex w-full max-w-md justify-center">{children}</div>
    </main>
  )
}
