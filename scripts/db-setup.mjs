// Applies lib/db/migrations/*.sql against DATABASE_URL.
// Usage: DATABASE_URL=postgres://... pnpm db:setup

import { readFileSync, readdirSync } from "node:fs"
import { join } from "node:path"

import pg from "pg"

const connectionString = process.env.DATABASE_URL

if (!connectionString) {
  console.error(
    "DATABASE_URL is not set. Pull it from Vercel with `vercel env pull` or export it inline."
  )
  process.exit(1)
}

const dir = join(process.cwd(), "lib", "db", "migrations")
const files = readdirSync(dir)
  .filter((f) => f.endsWith(".sql"))
  .sort()

const client = new pg.Client({ connectionString })
await client.connect()

try {
  for (const file of files) {
    process.stdout.write(`applying ${file} ... `)
    await client.query(readFileSync(join(dir, file), "utf8"))
    console.log("ok")
  }
} finally {
  await client.end()
}

console.log(`Done. ${files.length} migration(s) applied.`)
