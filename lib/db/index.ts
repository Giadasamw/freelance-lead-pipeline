import { drizzle } from "drizzle-orm/node-postgres"
import { Pool } from "pg"

import * as schema from "./schema"

const globalForDb = globalThis as unknown as { __leadPool?: Pool }

// Not thrown at import time: `next build` imports this module to collect page
// data, and a missing env var there would fail the build instead of surfacing
// as a fixable message in the dashboard.
const connectionString = process.env.DATABASE_URL

export const pool =
  globalForDb.__leadPool ?? new Pool({ connectionString, max: 3 })

if (process.env.NODE_ENV !== "production") globalForDb.__leadPool = pool

export const db = drizzle(pool, { schema })
export { schema }

/**
 * True when the connection works and the schema has been applied. Used by the
 * dashboard to show setup instructions instead of crashing the whole render.
 */
export async function checkDatabase(): Promise<
  | { ok: true }
  | {
      ok: false
      reason: "no-url" | "unreachable" | "no-schema"
      message: string
    }
> {
  if (!connectionString) {
    return {
      ok: false,
      reason: "no-url",
      message:
        "DATABASE_URL is not set on this deployment. Attach a Postgres database in the Vercel project settings and redeploy.",
    }
  }

  try {
    await pool.query("select 1 from leads limit 1")
    return { ok: true }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    // 42P01 = undefined_table: connected fine, migrations never ran.
    const code = (error as { code?: string }).code
    return {
      ok: false,
      reason: code === "42P01" ? "no-schema" : "unreachable",
      message,
    }
  }
}
