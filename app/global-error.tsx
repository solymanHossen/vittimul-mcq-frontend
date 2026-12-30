"use client"

import { useEffect } from "react"
import "./globals.css"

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
      <head>
        <title>Unexpected Error | Vittimul MCQ</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </head>
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: "#f4f6f8",
          padding: "1.5rem",
          fontFamily: "system-ui, -apple-system, sans-serif",
          color: "#1e293b",
        }}
      >
        <main
          style={{
            width: "100%",
            maxWidth: "32rem",
            borderRadius: "0.75rem",
            border: "1px solid #d6dce2",
            backgroundColor: "#ffffff",
            padding: "2rem",
            textAlign: "center",
            boxShadow: "0 2px 8px rgba(15, 23, 42, 0.06)",
          }}
        >
          <h1
            style={{
              margin: 0,
              fontSize: "1.5rem",
              fontWeight: 800,
              color: "#0f172a",
            }}
          >
            Vittimul MCQ hit an unexpected error
          </h1>
          <p
            style={{
              marginTop: "0.75rem",
              fontSize: "0.9375rem",
              lineHeight: 1.6,
              color: "#475569",
            }}
          >
            Please try reloading the application. Your exam history and study
            progress are safely stored on the server.
          </p>
          <div
            style={{
              marginTop: "1.5rem",
              display: "flex",
              flexWrap: "wrap",
              justifyContent: "center",
              gap: "0.75rem",
            }}
          >
            <button
              type="button"
              onClick={() => retry()}
              style={{
                display: "inline-flex",
                height: "2.5rem",
                cursor: "pointer",
                alignItems: "center",
                justifyContent: "center",
                borderRadius: "0.5rem",
                border: "none",
                backgroundColor: "#0369a1",
                padding: "0 1.25rem",
                fontSize: "0.875rem",
                fontWeight: 700,
                color: "#ffffff",
              }}
            >
              Try again
            </button>
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a
              href="/"
              style={{
                display: "inline-flex",
                height: "2.5rem",
                alignItems: "center",
                justifyContent: "center",
                borderRadius: "0.5rem",
                border: "1px solid #cbd5e1",
                backgroundColor: "#ffffff",
                padding: "0 1.25rem",
                fontSize: "0.875rem",
                fontWeight: 700,
                color: "#0f172a",
                textDecoration: "none",
              }}
            >
              Back to home
            </a>
          </div>
        </main>
      </body>
    </html>
  )
}
