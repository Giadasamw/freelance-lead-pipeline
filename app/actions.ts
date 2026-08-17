"use server"

import { revalidatePath } from "next/cache"
import { eq } from "drizzle-orm"

import { db } from "@/lib/db"
import {
  ECOMMERCE_REQUIREMENTS,
  HUNT_MODES,
  LEAD_STATUSES,
  leads,
  targets,
  type EcommerceRequirement,
  type HuntMode,
  type LeadStatus,
  type TargetCriteria,
} from "@/lib/db/schema"

export async function updateLeadStatus(leadId: number, status: string) {
  if (!LEAD_STATUSES.includes(status as LeadStatus)) {
    return { ok: false as const, error: "Unknown status" }
  }

  await db
    .update(leads)
    .set({ status, updatedAt: new Date() })
    .where(eq(leads.id, leadId))

  revalidatePath("/")
  return { ok: true as const }
}

export async function updateLeadNotes(leadId: number, notes: string) {
  await db
    .update(leads)
    .set({ notes: notes.slice(0, 5000), updatedAt: new Date() })
    .where(eq(leads.id, leadId))

  revalidatePath("/")
  return { ok: true as const }
}

export async function deleteLead(leadId: number) {
  await db.delete(leads).where(eq(leads.id, leadId))
  revalidatePath("/")
  return { ok: true as const }
}

function field(formData: FormData, name: string) {
  const value = String(formData.get(name) ?? "").trim()
  return value || undefined
}

export async function addTarget(formData: FormData) {
  const rawMode = String(formData.get("mode") ?? "local")
  const mode = (
    HUNT_MODES.includes(rawMode as HuntMode) ? rawMode : "local"
  ) as HuntMode

  const niche = field(formData, "niche")
  if (!niche) {
    return { ok: false as const, error: "A niche or market segment is required" }
  }

  if (mode === "local") {
    const city = field(formData, "city")
    if (!city) {
      return { ok: false as const, error: "A local target needs a city" }
    }

    await db.insert(targets).values({ niche, city, mode, criteria: {} })
    revalidatePath("/")
    return { ok: true as const }
  }

  const rawEcommerce = String(formData.get("ecommerce") ?? "any")
  const ecommerce = (
    ECOMMERCE_REQUIREMENTS.includes(rawEcommerce as EcommerceRequirement)
      ? rawEcommerce
      : "any"
  ) as EcommerceRequirement

  const rawMaxTeam = field(formData, "maxTeamSize")
  const maxTeamSize = rawMaxTeam ? Number(rawMaxTeam) : undefined
  if (
    maxTeamSize !== undefined &&
    (!Number.isInteger(maxTeamSize) || maxTeamSize < 1)
  ) {
    return { ok: false as const, error: "Max team size must be a whole number above 0" }
  }

  const criteria: TargetCriteria = {
    businessSize: field(formData, "businessSize"),
    maxTeamSize,
    ecommerce,
    toneAndMission: field(formData, "toneAndMission"),
    extraNotes: field(formData, "extraNotes"),
  }

  // A sector target with no criteria at all is just an unfiltered niche search,
  // which floods the pipeline. Require at least one real constraint.
  const hasConstraint =
    criteria.businessSize ||
    criteria.maxTeamSize !== undefined ||
    criteria.ecommerce !== "any" ||
    criteria.toneAndMission ||
    criteria.extraNotes

  if (!hasConstraint) {
    return {
      ok: false as const,
      error: "Add at least one criterion, otherwise the search has nothing to filter on",
    }
  }

  await db.insert(targets).values({ niche, city: null, mode, criteria })
  revalidatePath("/")
  return { ok: true as const }
}

export async function removeTarget(targetId: number) {
  await db.delete(targets).where(eq(targets.id, targetId))
  revalidatePath("/")
  return { ok: true as const }
}
