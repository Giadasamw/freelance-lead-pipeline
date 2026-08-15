"use client"

import { AlertTriangle } from "lucide-react"

import { Button } from "@/components/ui/button"

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-2xl flex-col justify-center gap-4 px-4 py-8">
      <div className="flex items-center gap-2">
        <AlertTriangle className="size-4 text-signal" aria-hidden="true" />
        <h1 className="font-mono text-xs uppercase tracking-widest">
          Something broke while loading the pipeline
        </h1>
      </div>
      <p className="text-sm leading-relaxed text-muted-foreground">
        {error.message || "An unexpected server error occurred."}
        {error.digest && (
          <>
            {" "}
            <span className="font-mono text-xs">({error.digest})</span>
          </>
        )}
      </p>
      <div>
        <Button onClick={reset} size="sm">
          Try again
        </Button>
      </div>
    </main>
  )
}
