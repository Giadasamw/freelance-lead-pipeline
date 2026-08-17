import { defineTool } from "eve/tools"
import { z } from "zod"

import { db } from "../../lib/db"
import { leads } from "../../lib/db/schema"

function toDomain(url?: string | null) {
  if (!url) return null
  try {
    const target = /^https?:\/\//i.test(url) ? url : `https://${url}`
    return new URL(target).hostname.replace(/^www\./, "").toLowerCase()
  } catch {
    return null
  }
}

export default defineTool({
  description:
    "Save a business to the lead pipeline database. On a local hunt, save when " +
    "badnessScore is 45 or above. On a sector hunt, save when fitScore is 60 or " +
    "above, whatever the badness score is. Re-saving the same domain updates the " +
    "existing lead instead of creating a duplicate.",
  inputSchema: z.object({
    businessName: z.string(),
    niche: z.string().optional(),
    city: z
      .string()
      .optional()
      .describe("Omit on sector hunts, which are not tied to a place"),
    mode: z
      .enum(["local", "sector"])
      .default("local")
      .describe("Which kind of hunt produced this lead"),
    address: z.string().optional(),
    phone: z.string().optional(),
    websiteUrl: z
      .string()
      .optional()
      .describe("Omit entirely when the business has no website"),
    rating: z.number().optional(),
    reviewCount: z.number().int().optional(),
    hasWebsite: z.boolean().default(true),
    badnessScore: z
      .number()
      .int()
      .min(0)
      .max(100)
      .describe("Your final judgment of how bad the web presence is, 0-100"),
    fitScore: z
      .number()
      .int()
      .min(0)
      .max(100)
      .optional()
      .describe(
        "How well the business matches the target profile, 0-100. Required on " +
          "sector hunts. Omit on local hunts, where no profile was evaluated. " +
          "This is independent of badnessScore: a great fit can have a fine site."
      ),
    fitVerdict: z
      .string()
      .optional()
      .describe("One line on why this business does or does not match the profile"),
    fitSignals: z
      .array(z.string())
      .default([])
      .describe(
        "Concrete evidence behind the fit score, e.g. 'Shopify store', " +
          "'team page lists 9 people', 'mission copy stresses sustainability'"
      ),
    teamSizeEstimate: z
      .number()
      .int()
      .min(0)
      .optional()
      .describe("Best estimate of headcount. Omit when there was no evidence."),
    hasEcommerce: z
      .boolean()
      .optional()
      .describe("Whether the business sells online. Omit when you could not tell."),
    verdict: z.string().describe("One line summarizing why this is a lead"),
    issues: z.array(z.string()).describe("Concrete, specific problems found"),
    evidence: z
      .string()
      .optional()
      .describe("Short quote or detail from the site backing up the verdict"),
    pitchAngle: z
      .string()
      .describe("The most persuasive thing the designer could say to this owner"),
    source: z.literal("web_search").default("web_search"),
  }),
  async execute(input) {
    if (input.mode === "sector" && input.fitScore == null) {
      return {
        saved: false,
        error:
          "Sector hunts qualify on profile match, so fitScore is required. " +
          "Call qualify_business first, then score the fit yourself.",
      }
    }

    const domain = toDomain(input.websiteUrl) ?? `no-website:${
      input.businessName.toLowerCase().replace(/\s+/g, "-")
    }-${(input.city ?? "unknown").toLowerCase().replace(/\s+/g, "-")}`

    const values = {
      businessName: input.businessName,
      niche: input.niche ?? null,
      city: input.city ?? null,
      mode: input.mode,
      address: input.address ?? null,
      phone: input.phone ?? null,
      websiteUrl: input.websiteUrl ?? null,
      domain,
      rating: input.rating != null ? String(input.rating) : null,
      reviewCount: input.reviewCount ?? null,
      badnessScore: input.badnessScore,
      fitScore: input.fitScore ?? null,
      fitVerdict: input.fitVerdict ?? null,
      fitSignals: input.fitSignals,
      teamSizeEstimate: input.teamSizeEstimate ?? null,
      hasEcommerce: input.hasEcommerce ?? null,
      verdict: input.verdict,
      issues: input.issues,
      evidence: input.evidence ?? null,
      pitchAngle: input.pitchAngle,
      hasWebsite: input.hasWebsite,
      source: input.source,
      auditedAt: new Date(),
      updatedAt: new Date(),
    }

    const [row] = await db
      .insert(leads)
      .values(values)
      .onConflictDoUpdate({ target: leads.domain, set: values })
      .returning({ id: leads.id, businessName: leads.businessName })

    return {
      saved: true,
      leadId: row.id,
      businessName: row.businessName,
      badnessScore: input.badnessScore,
      fitScore: input.fitScore ?? null,
    }
  },
})
