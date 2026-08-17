import { defineTool } from "eve/tools"
import { z } from "zod"

import { fetchPage, internalLinks, textContent } from "../../lib/html"

/**
 * `audit_website` answers "is this site bad?". This tool answers a different
 * question: "is this business the client I want?".
 *
 * Those two are independent — a business can be a perfect fit with a fine
 * site, or a terrible site belonging to a company far too big to hire a
 * freelancer. So this returns fit evidence and leaves the judgment to the
 * agent, the same way the audit tool does.
 *
 * The homepage alone is a poor source for this: size, mission and voice live
 * on the about and team pages. So we follow up to a few internal links.
 */

const ABOUT_PATTERNS =
  /\/(about|about-us|aboutus|our-story|story|who-we-are|company|chi-siamo|nosotros|a-propos|apropos|ueber-uns|über-uns|mission|values)\b/i
const TEAM_PATTERNS =
  /\/(team|our-team|meet-the-team|people|staff|equipe|équipe|il-team|leadership|founders)\b/i
const CAREERS_PATTERNS = /\/(careers|jobs|join-us|work-with-us|lavora-con-noi|hiring)\b/i

type EcommercePlatform = {
  name: string
  pattern: RegExp
}

/**
 * Match on asset paths and script handles, never on the bare brand name: a page
 * that merely mentions Shopify or Squarespace is not running on it. Patterns
 * must also stay anchored — an unbounded `.*` will happily join two unrelated
 * words from opposite ends of a large document and invent a platform.
 */
const ECOMMERCE_PLATFORMS: EcommercePlatform[] = [
  { name: "Shopify", pattern: /cdn\.shopify\.com|shopify\.com\/s\/files|Shopify\.theme/i },
  { name: "WooCommerce", pattern: /wc-ajax|wp-content\/plugins\/woocommerce|woocommerce-page/i },
  { name: "Magento", pattern: /mage\/cookies|static\/version\d+\/frontend|Magento_Theme/i },
  { name: "PrestaShop", pattern: /prestashop\/|var prestashop|presta-shop/i },
  { name: "BigCommerce", pattern: /cdn\d*\.bigcommerce\.com|bigcommerce\.com\/s-/i },
  { name: "Squarespace Commerce", pattern: /sqs-cart|squarespace\.com\/commerce/i },
  { name: "Wix Stores", pattern: /wixstores|wix-stores/i },
  { name: "Ecwid", pattern: /ecwid\.com|ecwid_script|id=["']ecwid/i },
  { name: "Snipcart", pattern: /snipcart\.com|snipcart\.js/i },
  { name: "Shopware", pattern: /shopware\.com|\/shopware\//i },
]

// Roles that appear once per person on a typical team page. Counting distinct
// role mentions is a rough but workable proxy for headcount when the company
// does not state a number outright.
const ROLE_WORDS = [
  "founder",
  "co-founder",
  "ceo",
  "cto",
  "coo",
  "cfo",
  "director",
  "head of",
  "manager",
  "designer",
  "developer",
  "engineer",
  "marketing",
  "sales",
  "account",
  "producer",
  "strategist",
  "consultant",
  "partner",
  "creative",
  "copywriter",
  "photographer",
  "artisan",
  "chef",
  "fondatore",
  "socio",
  "responsabile",
]

function detectEcommerce(html: string, text: string) {
  const platforms = ECOMMERCE_PLATFORMS.filter((p) => p.pattern.test(html)).map(
    (p) => p.name
  )

  const cartSignals = [
    /add to cart/i,
    /aggiungi al carrello/i,
    /ajouter au panier/i,
    /\/cart\b/i,
    /\/checkout\b/i,
    /<[^>]+\bclass=["'][^"']*\bcart\b/i,
  ].filter((p) => p.test(html) || p.test(text)).length

  // A currency figure alone means nothing; paired with cart wiring it does.
  const hasPrices = /(?:[$€£]\s?\d|\d+[.,]\d{2}\s?(?:€|EUR|USD|GBP))/.test(text)

  return {
    platforms,
    cartSignals,
    hasPrices,
    // Platform footprint is strong evidence; cart wiring alone needs a price.
    sellsOnline: platforms.length > 0 || (cartSignals >= 2 && hasPrices),
  }
}

const STATED_SIZE_PATTERNS = [
  /team of (?:about |around |roughly |over |more than )?(\d{1,4})/i,
  /(\d{1,4})\s+(?:employees|people|staff|persone|dipendenti|collaborateurs)/i,
  /we(?:'| a)re (?:a )?(?:team of )?(\d{1,4})(?: people| strong)/i,
  /siamo (?:in )?(\d{1,4})/i,
]

/**
 * Self-descriptions of a one-person business. Kept deliberately narrow: loose
 * words like "freelance" match any agency that merely mentions hiring
 * freelancers, which would collapse a 24-person studio to a single person.
 */
const SOLO_PATTERNS =
  /\b(?:sole trader|one-man band|one-woman band|a one-person (?:studio|business|shop)|solo founder|(?:i'm|i am) the only)\b/i

/**
 * Estimate headcount, preferring a number the company states about itself over
 * any counting heuristic.
 *
 * `texts` must be ordered most- to least-authoritative (team page, then about,
 * then homepage). Searching the pages as one blob is wrong: a jobs page
 * boasting "join 500 people" would be read as the team size.
 */
function estimateTeamSize(texts: string[], roleMentions: number) {
  for (const text of texts) {
    for (const pattern of STATED_SIZE_PATTERNS) {
      const value = Number(text.match(pattern)?.[1])
      if (Number.isFinite(value) && value > 0 && value < 100_000) {
        return { estimate: value, basis: "stated" as const, conflict: false }
      }
    }
  }

  // A solo claim next to a wall of distinct roles is a contradiction — almost
  // always the phrase was about something else. Trust the roles instead.
  if (texts.some((text) => SOLO_PATTERNS.test(text))) {
    if (roleMentions < 4) {
      return { estimate: 1, basis: "stated" as const, conflict: false }
    }
    return {
      estimate: roleMentions,
      basis: "counted-roles" as const,
      conflict: true,
    }
  }

  if (roleMentions > 0) {
    return { estimate: roleMentions, basis: "counted-roles" as const, conflict: false }
  }

  return { estimate: null, basis: "unknown" as const, conflict: false }
}

function countRoleMentions(text: string) {
  const lower = text.toLowerCase()
  return ROLE_WORDS.reduce((total, role) => {
    const matches = lower.match(new RegExp(`\\b${role}\\b`, "g"))
    return total + (matches?.length ?? 0)
  }, 0)
}

/** Signals that the business is too big to hire a freelancer. */
function detectScaleSignals(html: string, text: string) {
  const signals: string[] = []

  if (/\b(?:nasdaq|nyse|listed company|publicly traded|plc\b|s\.p\.a\.)/i.test(text)) {
    signals.push("Reads as a listed or large corporate entity")
  }
  if (/\b(?:series [a-e]\b|raised \$?\d+ ?(?:m|million)|venture[- ]backed)/i.test(text)) {
    signals.push("Venture-funded — likely has an in-house team")
  }
  if (/\b(?:our offices|global offices|worldwide|\d+ countries|\d+ locations)\b/i.test(text)) {
    signals.push("Multi-location or international footprint")
  }
  if (/\b(?:subsidiary|a .{0,30} group company|part of the .{0,30} group)\b/i.test(text)) {
    signals.push("Part of a larger group")
  }
  if ((html.match(/<a\b[^>]*\/(?:careers|jobs)\b/gi) ?? []).length > 0) {
    signals.push("Has a careers section — actively hiring")
  }

  return signals
}

/** Pull the copy that actually carries voice and mission. */
function extractNarrative(html: string, text: string) {
  const headings = (html.match(/<h[12][^>]*>([\s\S]*?)<\/h[12]>/gi) ?? [])
    .map((h) => textContent(h))
    .filter((h) => h.length > 2 && h.length < 160)
    .slice(0, 12)

  const missionMatch = text.match(
    /((?:our mission|our story|our values|we believe|we exist|la nostra missione|notre mission)[\s\S]{0,600})/i
  )
  const mission = missionMatch?.[1]?.trim() ?? null

  // These phrases also appear as nav labels, where the 600 characters that
  // follow are a list of menu items rather than a mission. Real prose has
  // sentences, so require at least one before reporting it as a statement.
  const isProse = mission != null && mission.length > 120 && /[.!?]\s/.test(mission)

  return {
    headings,
    missionStatement: isProse ? mission : null,
    aboutSample: text.slice(0, 2500),
  }
}

export default defineTool({
  description:
    "Check whether a business matches a target client profile: rough team size, " +
    "whether it sells online, scale signals, and the about/mission copy that " +
    "carries its tone. Fetches the homepage plus its about and team pages. Use " +
    "this on sector hunts alongside audit_website, then judge fit yourself from " +
    "the evidence returned — this tool never decides fit on its own.",
  inputSchema: z.object({
    url: z.string().describe("The business website URL. Scheme optional."),
    maxPages: z
      .number()
      .int()
      .min(1)
      .max(4)
      .default(3)
      .describe("How many pages to fetch in total, homepage included"),
  }),
  async execute({ url, maxPages }) {
    const home = await fetchPage(url)
    if (!home.ok) {
      return {
        url: home.url,
        reachable: false,
        error: home.error,
        note:
          "Site did not load, so fit cannot be judged. In sector mode, skip this " +
          "candidate rather than guessing.",
      }
    }

    // Prefer team, then about, then careers: team pages are the densest source
    // of headcount evidence.
    const links = internalLinks(home.html, home.url)
    const pick = (pattern: RegExp) => links.find((link) => pattern.test(link))
    const followed = [
      pick(TEAM_PATTERNS),
      pick(ABOUT_PATTERNS),
      pick(CAREERS_PATTERNS),
    ].filter((link): link is string => Boolean(link))

    const pagesToFetch = followed.slice(0, Math.max(0, maxPages - 1))
    const extraPages = await Promise.all(
      pagesToFetch.map((link) => fetchPage(link, 10_000))
    )
    const fetched = extraPages.filter(
      (page): page is Extract<typeof page, { ok: true }> => page.ok
    )

    const allHtml = [home.html, ...fetched.map((p) => p.html)].join("\n")
    const allText = [home.text, ...fetched.map((p) => p.text)].join(" \n ")

    const teamPage = fetched.find((p) => TEAM_PATTERNS.test(p.url))
    const aboutPage = fetched.find((p) => ABOUT_PATTERNS.test(p.url))

    // Count roles on the team page only — role words scattered across a whole
    // site inflate the estimate badly.
    const roleMentions = teamPage ? countRoleMentions(teamPage.text) : 0
    // Most authoritative page first — see estimateTeamSize.
    const team = estimateTeamSize(
      [teamPage?.text, aboutPage?.text, home.text].filter(
        (text): text is string => Boolean(text)
      ),
      roleMentions
    )
    const ecommerce = detectEcommerce(allHtml, allText)
    const scaleSignals = detectScaleSignals(allHtml, allText)
    const narrative = extractNarrative(
      aboutPage?.html ?? home.html,
      aboutPage?.text ?? home.text
    )

    const foundedYear = Number(
      allText.match(/\b(?:since|founded in|est\.|dal|fondata nel)\s+(19\d{2}|20\d{2})/i)?.[1]
    )

    return {
      url: home.url,
      domain: new URL(home.url).hostname.replace(/^www\./, ""),
      reachable: true,
      pagesFetched: [home.url, ...fetched.map((p) => p.url)],
      hasAboutPage: Boolean(aboutPage),
      hasTeamPage: Boolean(teamPage),

      teamSizeEstimate: team.estimate,
      teamSizeBasis: team.basis,
      roleMentionsOnTeamPage: roleMentions,

      sellsOnline: ecommerce.sellsOnline,
      ecommercePlatforms: ecommerce.platforms,
      cartSignals: ecommerce.cartSignals,
      hasPrices: ecommerce.hasPrices,

      scaleSignals,
      foundedYear: Number.isFinite(foundedYear) ? foundedYear : null,

      headings: narrative.headings,
      missionStatement: narrative.missionStatement,
      aboutSample: narrative.aboutSample,

      caveats: [
        team.basis === "counted-roles"
          ? "Team size is inferred by counting role words on the team page. It is " +
            "a rough lower bound, not a headcount — treat a borderline number as " +
            "uncertain rather than as a hard reject."
          : null,
        team.basis === "unknown"
          ? "No team size evidence found. Do not assume the team is small."
          : null,
        team.conflict
          ? "The site contains a one-person phrase but the team page lists many " +
            "distinct roles. The solo phrase was ignored as unreliable — verify " +
            "before treating this business as a solo operation."
          : null,
        !ecommerce.sellsOnline && ecommerce.cartSignals > 0
          ? "Some cart markup was found but no platform or prices — the store may " +
            "be JavaScript-rendered and therefore invisible to this tool."
          : null,
        "This tool reads server-rendered HTML only. Sites built in JavaScript may " +
          "return little text even when they are rich in a browser.",
      ].filter(Boolean),
    }
  },
})
