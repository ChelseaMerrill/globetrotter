import "server-only";
import { asc, eq, inArray, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { failIfAsked } from "@/data/faults";
import { getHomeCurrency } from "@/data/settings";
import { requireOwner } from "@/lib/auth-guard";
import { arrangeTrips, todayIn, travelStats, tripStatus } from "@/lib/home";
import { groupByMonth, yearSummary } from "@/lib/year";

/** Trips with what a card needs: travelers and the total of saved costs. All years, or one. */
async function loadCardTrips(year?: number) {
  const inYear = year === undefined ? undefined : eq(schema.trip.year, year);
  const tripIds = db().select({ id: schema.trip.id }).from(schema.trip).where(inYear);
  const [trips, travelers, costs] = await Promise.all([
    db().select().from(schema.trip).where(inYear),
    db()
      .select({
        tripId: schema.traveler.tripId,
        name: schema.traveler.name,
        isMe: schema.traveler.isMe,
        colorIndex: schema.traveler.colorIndex,
      })
      .from(schema.traveler)
      .where(inYear && inArray(schema.traveler.tripId, tripIds))
      .orderBy(asc(schema.traveler.sortOrder)),
    db()
      .select({
        tripId: schema.cost.tripId,
        spent: sql<string>`coalesce(sum(${schema.cost.amountHome}), 0)`,
      })
      .from(schema.cost)
      .where(inYear && inArray(schema.cost.tripId, tripIds))
      .groupBy(schema.cost.tripId),
  ]);

  const spentBy = new Map(costs.map((c) => [c.tripId, Number(c.spent)]));
  return trips.map((t) => ({
    ...t,
    spent: spentBy.get(t.id) ?? 0,
    travelers: travelers.filter((p) => p.tripId === t.id),
  }));
}

/** Everything Home shows (F2, F3): arranged trip cards and passport stats. */
export async function getHome() {
  await requireOwner();
  await failIfAsked("home");
  const [trips, homeCurrency] = await Promise.all([loadCardTrips(), getHomeCurrency()]);
  const now = new Date();
  return {
    ...arrangeTrips(trips, now),
    stats: travelStats(trips, now),
    homeCurrency,
    isEmpty: trips.length === 0,
  };
}

export type HomeData = Awaited<ReturnType<typeof getHome>>;

/** One year (F5, P-Year): summary, dated trips by month, then Someday. */
export async function getYear(year: number) {
  await requireOwner();
  await failIfAsked("year");
  const [trips, homeCurrency] = await Promise.all([loadCardTrips(year), getHomeCurrency()]);
  const now = new Date();
  const withStatus = trips.map((t) => ({ ...t, status: tripStatus(t, todayIn(t.timeZone, now)) }));
  return {
    summary: yearSummary(trips),
    months: groupByMonth(withStatus),
    someday: withStatus
      .filter((t) => !t.startDate)
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime()),
    homeCurrency,
  };
}
