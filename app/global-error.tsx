"use client"

import { useEffect } from "react"
import "./globals.css"

import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"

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
      <body className="flex min-h-screen items-center justify-center bg-background p-6 font-sans text-foreground antialiased">
        <main className="w-full max-w-lg">
          <Card className="p-2 text-center shadow-sm">
            <CardHeader className="items-center gap-2 pt-6">
              <CardTitle className="font-display text-2xl font-extrabold text-foreground">
                Vittimul MCQ hit an unexpected error
              </CardTitle>
              <CardDescription className="max-w-md text-sm leading-relaxed text-muted-foreground">
                Please try reloading the application. Your exam history and
                study progress are safely stored on the server.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0" />
            <CardFooter className="flex-wrap justify-center gap-3 border-t-0 bg-transparent pt-4 pb-6">
              <Button type="button" onClick={() => retry()}>
                Try again
              </Button>
              <Button asChild variant="outline">
                {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
                <a href="/">Back to home</a>
              </Button>
            </CardFooter>
          </Card>
        </main>
      </body>
    </html>
  )
}
