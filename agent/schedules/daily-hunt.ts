import { defineSchedule } from "eve/schedules"

export default defineSchedule({
  // 07:00 UTC every day. Vercel evaluates cron expressions in UTC.
  cron: "0 7 * * *",
  markdown: [
    "Run the daily lead hunt.",
    "",
    "1. Call list_targets to get the active targets.",
    "2. If there are no active targets, stop immediately without doing anything else.",
    "3. Otherwise hunt each target in order, using the workflow that matches its",
    "   mode:",
    "   - mode 'local': find_businesses, list_saved_leads, audit_website,",
    "     save_lead, log_hunt.",
    "   - mode 'sector': same, but pass the target's criteria to find_businesses",
    "     and call qualify_business alongside audit_website before saving.",
    "4. Write a short outreach message and attach it with save_outreach_draft for",
    "   every lead you save with a badnessScore of 70 or above, and for every",
    "   sector lead you save with a fitScore of 80 or above.",
    "",
    "Audit at most 15 websites per target so the run stays bounded.",
  ].join("\n"),
})
