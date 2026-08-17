import { defineTool } from "eve/tools"
import { z } from "zod"

import { db } from "../../lib/db"
import { hunts } from "../../lib/db/schema"

export default defineTool({
  description:
    "Record a completed hunt in the run history. Call this exactly once at the end of every hunt, after all save_lead calls.",
  inputSchema: z.object({
    niche: z.string().describe("The niche or market segment hunted"),
    city: z
      .string()
      .optional()
      .describe("Omit on sector hunts, which are not tied to a place"),
    mode: z.enum(["local", "sector"]).default("local"),
    source: z.literal("web_search").default("web_search"),
    businessesChecked: z.number().int().min(0),
    leadsFound: z.number().int().min(0),
    summary: z.string().describe("One or two sentences on what you found"),
  }),
  async execute(input) {
    const [row] = await db
      .insert(hunts)
      .values({ ...input, city: input.city ?? null, status: "complete" })
      .returning({ id: hunts.id })

    return { logged: true, huntId: row.id }
  },
})
