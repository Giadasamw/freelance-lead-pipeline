import { defineTool } from "eve/tools"
import { z } from "zod"

/**
 * Discovery is intentionally web-search based.
 *
 * The Google Places API is NOT used here: Google Maps Platform terms prohibit
 * storing Maps Content (business names, addresses, ratings) in a permanent
 * database. Only place IDs may be kept indefinitely, and lat/lng for at most
 * 30 days. A durable lead pipeline is exactly the warehousing that is
 * disallowed, so this tool builds a web-search plan instead.
 *
 * Two shapes of hunt share this tool:
 *
 * - `local`: a niche anchored to a city. Geography carries the search.
 * - `sector`: a market segment with no geography. The qualifying profile
 *   (size, e-commerce, tone, team) has to carry the search instead, so the
 *   queries are built from those criteria rather than from a place name.
 */

const DIRECTORY_DOMAINS =
  "yelp, tripadvisor, pagesjaunes, yellowpages, facebook, doctolib, crunchbase, " +
  "linkedin, indeed, glassdoor, trustpilot"

function localQueries(niche: string, city: string) {
  return [
    `${niche} ${city}`,
    `${niche} ${city} contact`,
    `best ${niche} in ${city}`,
    `${niche} ${city} annuaire`,
    `${niche} ${city} site officiel`,
    `"${niche}" "${city}" -yelp -tripadvisor`,
  ]
}

function sectorQueries(
  niche: string,
  criteria: {
    businessSize?: string
    maxTeamSize?: number
    ecommerce?: "any" | "required" | "excluded"
    toneAndMission?: string
    extraNotes?: string
  }
) {
  const { businessSize, maxTeamSize, ecommerce, toneAndMission, extraNotes } =
    criteria

  const queries = [
    `${niche} brands`,
    `independent ${niche} companies`,
    `small ${niche} businesses "about us"`,
  ]

  if (ecommerce === "required") {
    // Platform footprints are the most reliable way to surface real storefronts.
    queries.push(
      `${niche} online shop`,
      `${niche} store "powered by shopify"`,
      `${niche} "add to cart" -amazon -etsy -ebay`
    )
  } else if (ecommerce === "excluded") {
    queries.push(`${niche} studio services -shop -store -"add to cart"`)
  }

  if (maxTeamSize != null || businessSize) {
    // Small teams describe themselves; big ones publish org charts.
    queries.push(
      `${niche} "our team" small team`,
      `${niche} "founded by" independent`
    )
  }
  if (businessSize) queries.push(`${niche} ${businessSize}`)
  if (toneAndMission) {
    queries.push(`${niche} ${toneAndMission}`, `${niche} "our mission" ${toneAndMission}`)
  }
  if (extraNotes) queries.push(`${niche} ${extraNotes}`)

  return queries
}

export default defineTool({
  description:
    "Build a web-search plan for finding businesses to audit. Use mode 'local' " +
    "for a niche in a city, or mode 'sector' for a market segment with no " +
    "geography, qualified by a profile (size, e-commerce, tone, team size). " +
    "Returns a prioritised list of search queries to run with your built-in " +
    "web_search tool. Does not call any paid API.",
  inputSchema: z.object({
    mode: z
      .enum(["local", "sector"])
      .default("local")
      .describe(
        "'local' hunts a niche in a city; 'sector' hunts a market segment " +
          "anywhere, filtered by the criteria below"
      ),
    niche: z
      .string()
      .describe(
        "Business category or market segment, e.g. 'dentist', 'plumber', " +
          "'sustainable skincare brand'"
      ),
    city: z
      .string()
      .optional()
      .describe("City or area. Required for mode 'local', omit for 'sector'."),
    criteria: z
      .object({
        businessSize: z
          .string()
          .optional()
          .describe("Free text on company size, e.g. 'indie brand, not a group'"),
        maxTeamSize: z
          .number()
          .int()
          .min(1)
          .optional()
          .describe("Hard ceiling on headcount. Reject businesses above it."),
        ecommerce: z
          .enum(["any", "required", "excluded"])
          .optional()
          .describe("Whether the business must sell online"),
        toneAndMission: z
          .string()
          .optional()
          .describe("The voice and values wanted, e.g. 'craft, sustainable'"),
        extraNotes: z.string().optional(),
      })
      .default({})
      .describe("The qualifying profile. Mostly used in mode 'sector'."),
    limit: z
      .number()
      .int()
      .min(1)
      .max(30)
      .default(15)
      .describe("Target number of businesses to gather before auditing"),
  }),
  async execute({ mode, niche, city, criteria, limit }) {
    if (mode === "local" && !city) {
      return {
        error:
          "mode 'local' needs a city. Either pass one, or switch to mode " +
          "'sector' and describe the qualifying profile in `criteria`.",
        queries: [],
      }
    }

    const queries =
      mode === "local" ? localQueries(niche, city!) : sectorQueries(niche, criteria)

    const scope =
      mode === "local"
        ? `${niche} businesses in ${city}`
        : `${niche} businesses matching the target profile, anywhere`

    const constraints: string[] = []
    if (criteria.maxTeamSize != null) {
      constraints.push(
        `Team size must be ${criteria.maxTeamSize} people or fewer. This is a ` +
          `hard filter: if qualify_business estimates more, reject the candidate.`
      )
    }
    if (criteria.businessSize) {
      constraints.push(`Business size should read as: ${criteria.businessSize}.`)
    }
    if (criteria.ecommerce === "required") {
      constraints.push(
        "The business must sell online. Reject it if qualify_business finds no " +
          "store or checkout."
      )
    }
    if (criteria.ecommerce === "excluded") {
      constraints.push("Reject any business that runs an online store.")
    }
    if (criteria.toneAndMission) {
      constraints.push(
        `Tone and mission should match: ${criteria.toneAndMission}. Judge this ` +
          `from the about/mission copy qualify_business returns, not from the ` +
          `business name.`
      )
    }
    if (criteria.extraNotes) constraints.push(criteria.extraNotes)

    const instruction =
      `Run these queries with your built-in web_search tool until you have about ` +
      `${limit} distinct ${scope}. For each result, capture the business name, its ` +
      `own website URL (not a directory listing), and a phone number or address if ` +
      `visible. Skip aggregator and directory domains such as ${DIRECTORY_DOMAINS} — ` +
      `those are not the business's own site.` +
      (mode === "local"
        ? ` A business that ONLY has a directory listing and no real site is an ` +
          `excellent lead: save it with hasWebsite false and a badnessScore of 90 ` +
          `or above.`
        : ` In sector mode a business with no website of its own cannot be ` +
          `qualified against the profile, so skip it rather than saving it.`) +
      ` Then audit every real website URL with audit_website` +
      (mode === "sector"
        ? ` AND qualify_business, and score both axes before saving.`
        : `.`) +
      ` Save qualifying businesses with save_lead using source "web_search" and ` +
      `mode "${mode}".`

    return {
      source: "web_search" as const,
      mode,
      target: limit,
      queries,
      constraints,
      instruction,
    }
  },
})
