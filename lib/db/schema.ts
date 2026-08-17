import {
  boolean,
  integer,
  jsonb,
  numeric,
  pgTable,
  serial,
  text,
  timestamp,
} from "drizzle-orm/pg-core"

/**
 * A hunt is either anchored to a place ("dentists in Lyon") or to a market
 * segment with no geography at all ("sustainable skincare brands, e-commerce,
 * team under 15"). Sector hunts are why `city` is nullable everywhere.
 */
export const HUNT_MODES = ["local", "sector"] as const
export type HuntMode = (typeof HUNT_MODES)[number]

export const ECOMMERCE_REQUIREMENTS = ["any", "required", "excluded"] as const
export type EcommerceRequirement = (typeof ECOMMERCE_REQUIREMENTS)[number]

/**
 * The qualifying profile for a sector hunt. Every field is optional: whatever
 * is filled in becomes a constraint, whatever is left out is simply not
 * checked. Free-text fields are judged by the agent, numeric ones are hard
 * filters.
 */
export type TargetCriteria = {
  /** Free text on company size, e.g. "indie brand, not a corporate group". */
  businessSize?: string
  /** Hard ceiling on headcount. A business above this is rejected. */
  maxTeamSize?: number
  /** Whether the business must sell online, must not, or either way. */
  ecommerce?: EcommerceRequirement
  /** Free text on the voice and mission you want, e.g. "craft, sustainable". */
  toneAndMission?: string
  /** Anything else that should weigh on the fit judgment. */
  extraNotes?: string
}

export const leads = pgTable("leads", {
  id: serial("id").primaryKey(),
  businessName: text("business_name").notNull(),
  niche: text("niche"),
  city: text("city"),
  address: text("address"),
  phone: text("phone"),
  mapsUrl: text("maps_url"),
  websiteUrl: text("website_url"),
  domain: text("domain").unique(),
  rating: numeric("rating"),
  reviewCount: integer("review_count"),
  badnessScore: integer("badness_score").notNull().default(0),
  verdict: text("verdict"),
  issues: jsonb("issues").$type<string[]>().notNull().default([]),
  evidence: text("evidence"),
  pitchAngle: text("pitch_angle"),
  outreachDraft: text("outreach_draft"),
  hasWebsite: boolean("has_website").notNull().default(true),
  source: text("source").notNull().default("web_search"),
  status: text("status").notNull().default("new"),
  notes: text("notes"),
  // Which kind of hunt produced this lead.
  mode: text("mode").$type<HuntMode>().notNull().default("local"),
  // How well the business matches the target profile, 0-100. Null means fit
  // was never evaluated — every lead from a plain local hunt.
  fitScore: integer("fit_score"),
  fitVerdict: text("fit_verdict"),
  fitSignals: jsonb("fit_signals").$type<string[]>().notNull().default([]),
  // Null means "could not tell", which is different from false.
  teamSizeEstimate: integer("team_size_estimate"),
  hasEcommerce: boolean("has_ecommerce"),
  auditedAt: timestamp("audited_at", { withTimezone: true }).notNull().defaultNow(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
})

export const hunts = pgTable("hunts", {
  id: serial("id").primaryKey(),
  niche: text("niche").notNull(),
  // Null on sector hunts, which are not tied to a place.
  city: text("city"),
  mode: text("mode").$type<HuntMode>().notNull().default("local"),
  source: text("source").notNull().default("web_search"),
  status: text("status").notNull().default("running"),
  businessesChecked: integer("businesses_checked").notNull().default(0),
  leadsFound: integer("leads_found").notNull().default(0),
  summary: text("summary"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
})

export const targets = pgTable("targets", {
  id: serial("id").primaryKey(),
  niche: text("niche").notNull(),
  // Required for local targets, always null for sector targets.
  city: text("city"),
  mode: text("mode").$type<HuntMode>().notNull().default("local"),
  criteria: jsonb("criteria").$type<TargetCriteria>().notNull().default({}),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
})

export type Lead = typeof leads.$inferSelect
export type Hunt = typeof hunts.$inferSelect
export type Target = typeof targets.$inferSelect

export const LEAD_STATUSES = ["new", "contacted", "replied", "won", "dead"] as const
export type LeadStatus = (typeof LEAD_STATUSES)[number]
