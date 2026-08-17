-- Sector targeting: hunts that are not tied to a city.
--
-- This project has no drizzle-kit setup, so apply this by hand against
-- DATABASE_URL before deploying the matching code:
--
--   psql "$DATABASE_URL" -f lib/db/migrations/0001_sector_targeting.sql
--
-- Safe to re-run: every statement is idempotent.

BEGIN;

-- City becomes optional everywhere. Sector hunts have no geography.
ALTER TABLE targets ALTER COLUMN city DROP NOT NULL;
ALTER TABLE hunts ALTER COLUMN city DROP NOT NULL;

-- Existing rows are all local hunts, which is exactly the column default.
ALTER TABLE targets ADD COLUMN IF NOT EXISTS mode text NOT NULL DEFAULT 'local';
ALTER TABLE hunts ADD COLUMN IF NOT EXISTS mode text NOT NULL DEFAULT 'local';
ALTER TABLE leads ADD COLUMN IF NOT EXISTS mode text NOT NULL DEFAULT 'local';

-- The qualifying profile for a sector target (size, e-commerce, tone, team).
ALTER TABLE targets
  ADD COLUMN IF NOT EXISTS criteria jsonb NOT NULL DEFAULT '{}'::jsonb;

-- Fit is a second, independent axis from badness. Null means never evaluated,
-- which is the correct value for every lead saved before this migration.
ALTER TABLE leads ADD COLUMN IF NOT EXISTS fit_score integer;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS fit_verdict text;
ALTER TABLE leads
  ADD COLUMN IF NOT EXISTS fit_signals jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS team_size_estimate integer;
-- Nullable on purpose: unknown is not the same as "does not sell online".
ALTER TABLE leads ADD COLUMN IF NOT EXISTS has_ecommerce boolean;

CREATE INDEX IF NOT EXISTS leads_fit_score_idx ON leads (fit_score DESC NULLS LAST);
CREATE INDEX IF NOT EXISTS leads_mode_idx ON leads (mode);

COMMIT;
