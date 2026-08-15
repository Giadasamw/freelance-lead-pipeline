import { AlertTriangle } from "lucide-react"

type Props = {
  reason: "no-url" | "unreachable" | "no-schema"
  message: string
}

const HEADLINES: Record<Props["reason"], string> = {
  "no-url": "No database configured",
  unreachable: "Database unreachable",
  "no-schema": "Database has no tables yet",
}

const STEPS: Record<Props["reason"], string[]> = {
  "no-url": [
    "Add a Postgres database to the Vercel project (Storage → Create / Connect).",
    "Make sure the connection string is exposed as DATABASE_URL to Production.",
    "Redeploy, then run `pnpm db:setup` against that database.",
  ],
  unreachable: [
    "Check DATABASE_URL: host, credentials, and that `?sslmode=require` is present for hosted Postgres.",
    "Confirm the database is running and accepts connections from Vercel.",
  ],
  "no-schema": [
    "Run `pnpm db:setup` with DATABASE_URL pointing at this database.",
    "That applies lib/db/migrations/0001_init.sql, which creates leads, hunts, and targets.",
  ],
}

export function SetupNotice({ reason, message }: Props) {
  return (
    <div className="rounded-lg border border-border bg-card p-6">
      <div className="flex items-center gap-2">
        <AlertTriangle className="size-4 text-signal" aria-hidden="true" />
        <h2 className="font-mono text-xs uppercase tracking-widest">
          {HEADLINES[reason]}
        </h2>
      </div>

      <ol className="mt-4 flex list-decimal flex-col gap-2 pl-5 text-sm leading-relaxed text-muted-foreground">
        {STEPS[reason].map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>

      <pre className="mt-4 overflow-x-auto rounded border border-border bg-background p-3 font-mono text-xs text-muted-foreground">
        {message}
      </pre>
    </div>
  )
}
