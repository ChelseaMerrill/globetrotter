import "server-only";
import { asc, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { getHomeCurrency } from "@/data/settings";
import { requireOwner } from "@/lib/auth-guard";
import { arrangeTrips, travelStats } from "@/lib/home";

/** Everything Home shows (F2, F3): arranged trip cards and passport stats. */
export async function getHome() {
  await requireOwner();
  const [trips, travelers, costs, homeCurrency] = await Promise.all([
    db().select().from(schema.trip),
    db()
      .select({
        tripId: schema.traveler.tripId,
        name: schema.traveler.name,
        isMe: schema.traveler.isMe,
        colorIndex: schema.traveler.colorIndex,
      })
      .from(schema.traveler)
      .orderBy(asc(schema.traveler.sortOrder)),
    db()
      .select({
        tripId: schema.cost.tripId,
        spent: sql<string>`coalesce(sum(${schema.cost.amountHome}), 0)`,
      })
      .from(schema.cost)
      .groupBy(schema.cost.tripId),
    getHomeCurrency(),
  ]);

  const spentBy = new Map(costs.map((c) => [c.tripId, Number(c.spent)]));
  const homeTrips = trips.map((t) => ({
    ...t,
    spent: spentBy.get(t.id) ?? 0,
    travelers: travelers.filter((p) => p.tripId === t.id),
  }));
  const now = new Date();
  return {
    ...arrangeTrips(homeTrips, now),
    stats: travelStats(homeTrips, now),
    homeCurrency,
    isEmpty: trips.length === 0,
  };
}

export type HomeData = Awaited<ReturnType<typeof getHome>>;
export type HomeCard = HomeData["comingUp"][number];
