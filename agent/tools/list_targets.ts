import { desc, eq } from "drizzle-orm"
import { defineTool } from "eve/tools"
import { z } from "zod"

import { db } from "../../lib/db"
import { targets } from "../../lib/db/schema"

export default defineTool({
  description:
    "List the active targets the freelancer wants hunted. Each target is either " +
    "mode 'local' (a niche in a city) or mode 'sector' (a market segment with no " +
    "geography, qualified by the criteria attached to it). Use this at the start " +
    "of a scheduled run to decide what to hunt.",
  inputSchema: z.object({}),
  async execute() {
    const rows = await db
      .select({
        id: targets.id,
        niche: targets.niche,
        city: targets.city,
        mode: targets.mode,
        criteria: targets.criteria,
      })
      .from(targets)
      .where(eq(targets.active, true))
      .orderBy(desc(targets.createdAt))
      .limit(10)

    const hasSector = rows.some((row) => row.mode === "sector")

    return {
      count: rows.length,
      targets: rows,
      instruction: rows.length
        ? "Hunt each of these targets in order, using the workflow that matches " +
          "its mode." +
          (hasSector
            ? " For sector targets, pass the target's `criteria` straight through " +
              "to find_businesses and qualify each candidate against it."
            : "")
        : "No active targets configured. Reply that there is nothing to hunt and stop.",
    }
  },
})
