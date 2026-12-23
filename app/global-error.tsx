"use client"

import { useEffect } from "react"
import Link from "next/link"

export default function GlobalError({
  error,
  retry,
}: {
  error: unknown
  retry: () => void
}) {
  useEffect(() => {
    console.error("[global-error]", error)
  }, [error])

  return (
    <html lang="en">
      <body className="flex min-h-screen items-center justify-center bg-[#f4f6f8] p-6 font-sans text-[#1e293b] antialiased">
        <main className="w-full max-w-lg rounded-lg border border-[#d6dce2] bg-white p-8 text-center shadow-sm">
          <h1 className="text-2xl font-extrabold tracking-tight text-[#0f172a]">
            Vittimul MCQ hit an unexpected error
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-[#475569]">
            Please try reloading the application. Your exam history and study
            progress are safely stored on the server.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => retry()}
              className="inline-flex h-10 cursor-pointer items-center justify-center rounded-md bg-[#0369a1] px-5 text-sm font-bold text-white hover:bg-[#075985]"
            >
              Try again
            </button>
            <Link
              href="/"
              className="inline-flex h-10 items-center justify-center rounded-md border border-[#cbd5e1] bg-white px-5 text-sm font-bold text-[#0f172a] hover:bg-[#f1f5f9]"
            >
              Back to home
            </Link>
          </div>
        </main>
      </body>
    </html>
  )
}
