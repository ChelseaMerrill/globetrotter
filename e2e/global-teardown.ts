import { neon } from "@neondatabase/serverless";

/**
 * Safety net: tests delete their own trips, but a failure can leave one behind.
 * Only trips over an hour old are removed, so a run never deletes the trips of
 * another run still going against the same database.
 */
export default async function globalTeardown() {
  if (!process.env.DATABASE_URL) return;
  const sql = neon(process.env.DATABASE_URL);
  const left = await sql`
    delete from trip
    where title like 'E2E %' and created_at < now() - interval '1 hour'
    returning title`;
  if (left.length) console.log(`Removed ${left.length} leftover test trip(s)`);
}
