"use client"

import { useRef, useState, useTransition } from "react"
import { MapPin, Plus, Target as TargetIcon, X } from "lucide-react"
import { toast } from "sonner"

import { addTarget, removeTarget } from "@/app/actions"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import type { HuntMode, Target } from "@/lib/db/schema"

const ECOMMERCE_LABELS: Record<string, string> = {
  any: "Doesn't matter",
  required: "Must sell online",
  excluded: "Must not sell online",
}

/** Render a sector target's criteria as a readable one-liner. */
function describeCriteria(target: Target) {
  const { businessSize, maxTeamSize, ecommerce, toneAndMission, extraNotes } =
    target.criteria ?? {}

  return [
    maxTeamSize != null ? `≤ ${maxTeamSize} people` : null,
    businessSize,
    ecommerce && ecommerce !== "any" ? ECOMMERCE_LABELS[ecommerce] : null,
    toneAndMission,
    extraNotes,
  ]
    .filter(Boolean)
    .join(" · ")
}

export function TargetsManager({ targets }: { targets: Target[] }) {
  const [pending, startTransition] = useTransition()
  const [mode, setMode] = useState<HuntMode>("local")
  const [ecommerce, setEcommerce] = useState("any")
  const formRef = useRef<HTMLFormElement>(null)

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 className="font-mono text-xs uppercase tracking-widest text-muted-foreground">
          Daily targets
        </h2>
        <p className="text-sm leading-relaxed text-muted-foreground">
          Scout hunts these every morning at 07:00 UTC.
        </p>
      </div>

      <Tabs value={mode} onValueChange={(value) => setMode(value as HuntMode)}>
        <TabsList className="w-full">
          <TabsTrigger value="local" className="flex-1">
            Local
          </TabsTrigger>
          <TabsTrigger value="sector" className="flex-1">
            Sector
          </TabsTrigger>
        </TabsList>
      </Tabs>

      <p className="text-xs leading-relaxed text-muted-foreground">
        {mode === "local"
          ? "A niche in a city. Scout qualifies these on how bad the website is."
          : "A market segment anywhere, filtered by a client profile. Scout qualifies these on how well the business matches — the site may already be decent."}
      </p>

      <form
        ref={formRef}
        action={(formData) =>
          startTransition(async () => {
            const result = await addTarget(formData)
            if (result.ok) {
              toast.success("Target added")
              formRef.current?.reset()
              setEcommerce("any")
            } else {
              toast.error(result.error)
            }
          })
        }
        className="flex flex-col gap-3"
      >
        <input type="hidden" name="mode" value={mode} />

        {mode === "local" ? (
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input
              name="niche"
              placeholder="Niche (dentist)"
              aria-label="Niche"
              required
            />
            <Input name="city" placeholder="City (Lyon)" aria-label="City" required />
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            <Input
              name="niche"
              placeholder="Segment (sustainable skincare brand)"
              aria-label="Market segment"
              required
            />

            <div className="flex flex-col gap-1.5">
              <Label
                htmlFor="target-max-team"
                className="font-mono text-xs uppercase tracking-widest text-muted-foreground"
              >
                Max team size
              </Label>
              <Input
                id="target-max-team"
                name="maxTeamSize"
                type="number"
                min={1}
                inputMode="numeric"
                placeholder="15"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label
                htmlFor="target-ecommerce"
                className="font-mono text-xs uppercase tracking-widest text-muted-foreground"
              >
                E-commerce
              </Label>
              <Select value={ecommerce} onValueChange={(v) => setEcommerce(v ?? "any")}>
                <SelectTrigger id="target-ecommerce" className="w-full">
                  <SelectValue>
                    {(value: string | null) => ECOMMERCE_LABELS[value ?? "any"]}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(ECOMMERCE_LABELS).map(([value, label]) => (
                    <SelectItem key={value} value={value}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <input type="hidden" name="ecommerce" value={ecommerce} />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label
                htmlFor="target-size"
                className="font-mono text-xs uppercase tracking-widest text-muted-foreground"
              >
                Business size
              </Label>
              <Input
                id="target-size"
                name="businessSize"
                placeholder="independent brand, not part of a group"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label
                htmlFor="target-tone"
                className="font-mono text-xs uppercase tracking-widest text-muted-foreground"
              >
                Tone &amp; mission
              </Label>
              <Input
                id="target-tone"
                name="toneAndMission"
                placeholder="craft, sustainability, warm and personal"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label
                htmlFor="target-notes"
                className="font-mono text-xs uppercase tracking-widest text-muted-foreground"
              >
                Anything else
              </Label>
              <Input
                id="target-notes"
                name="extraNotes"
                placeholder="sells direct to consumer, no resellers"
              />
            </div>
          </div>
        )}

        <Button type="submit" disabled={pending} className="self-start">
          <Plus className="size-4" aria-hidden="true" />
          Add target
        </Button>
      </form>

      <ul className="flex flex-col gap-2">
        {targets.map((target) => {
          const criteria = target.mode === "sector" ? describeCriteria(target) : null

          return (
            <li
              key={target.id}
              className="flex items-start justify-between gap-3 rounded-md border border-border px-3 py-2"
            >
              <span className="flex min-w-0 flex-col gap-0.5 text-sm">
                <span className="flex items-center gap-1.5">
                  {target.mode === "sector" ? (
                    <TargetIcon
                      className="size-3 shrink-0 text-signal"
                      aria-hidden="true"
                    />
                  ) : (
                    <MapPin
                      className="size-3 shrink-0 text-muted-foreground"
                      aria-hidden="true"
                    />
                  )}
                  <span className="font-medium">{target.niche}</span>
                  {target.city && (
                    <span className="text-muted-foreground">in {target.city}</span>
                  )}
                </span>
                {criteria && (
                  <span className="text-pretty text-xs leading-relaxed text-muted-foreground">
                    {criteria}
                  </span>
                )}
              </span>
              <Button
                size="sm"
                variant="ghost"
                aria-label={`Remove ${target.niche}${
                  target.city ? ` in ${target.city}` : ""
                }`}
                disabled={pending}
                onClick={() =>
                  startTransition(async () => {
                    await removeTarget(target.id)
                    toast.success("Target removed")
                  })
                }
              >
                <X className="size-3.5" aria-hidden="true" />
              </Button>
            </li>
          )
        })}
        {targets.length === 0 && (
          <li className="rounded-md border border-dashed border-border px-3 py-6 text-center text-sm text-muted-foreground">
            No targets yet. The daily run stays idle until you add one.
          </li>
        )}
      </ul>
    </div>
  )
}
