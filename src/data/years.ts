import "server-only";
import { db, schema } from "@/db";
import { requireOwner } from "@/lib/auth-guard";
import { navYears } from "@/lib/years";

/** Years for the navigation bar (F4). */
export async function getNavYears(): Promise<{ years: number[]; currentYear: number }> {
  await requireOwner();
  const [tripRows, settings] = await Promise.all([
    db().selectDistinct({ year: schema.trip.year }).from(schema.trip),
    db().select({ extraYears: schema.userSettings.extraYears }).from(schema.userSettings).limit(1),
  ]);
  const currentYear = new Date().getFullYear();
  const years = navYears(
    tripRows.map((r) => r.year),
    settings[0]?.extraYears ?? [],
    currentYear,
  );
  return { years, currentYear };
}
