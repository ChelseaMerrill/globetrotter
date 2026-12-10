import { neon } from "@neondatabase/serverless";

/** Safety net: tests delete their own trips, but a failure can leave one behind. */
export default async function globalTeardown() {
  if (!process.env.DATABASE_URL) return;
  const sql = neon(process.env.DATABASE_URL);
  const left = await sql`delete from trip where title like 'E2E %' returning title`;
  if (left.length) console.log(`Removed ${left.length} leftover test trip(s)`);
}
