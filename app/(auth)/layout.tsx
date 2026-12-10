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
        className="mb-8 flex items-center gap-1 text-2xl font-normal tracking-tight"
      >
        <span className="font-semibold text-primary">Vittimul</span>
        <span className="text-muted-foreground">MCQ</span>
      </Link>
      <div className="flex w-full max-w-md justify-center">{children}</div>
      <p className="mt-8 text-center text-xs text-muted-foreground">
        Secure Next.js REST Auth · Prisma MySQL · Vittimul MCQ
      </p>
    </main>
  )
}
