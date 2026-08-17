import { cn } from "@/lib/utils"

export function fitLabelOf(score: number) {
  if (score >= 85) return "Strong fit"
  if (score >= 70) return "Good fit"
  if (score >= 60) return "Partial fit"
  return "Weak fit"
}

/**
 * Fit is the second, independent axis next to badness: how well the business
 * matches the target profile. Deliberately quieter than ScoreMeter so the two
 * numbers never compete for attention in the same row.
 */
export function FitBadge({
  score,
  size = "sm",
}: {
  score: number
  size?: "sm" | "lg"
}) {
  const label = fitLabelOf(score)
  const strong = score >= 70

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 font-mono",
        size === "lg" ? "text-sm" : "text-xs",
        strong
          ? "border-signal/40 text-signal"
          : "border-border text-muted-foreground"
      )}
      title={`${label} — ${score}/100 against the target profile`}
    >
      <span className="tabular font-medium">{score}</span>
      <span className="uppercase tracking-widest">fit</span>
      <span className="sr-only">{label}</span>
    </span>
  )
}
