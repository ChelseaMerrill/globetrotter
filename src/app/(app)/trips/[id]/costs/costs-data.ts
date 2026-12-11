import "server-only";
import { notFound } from "next/navigation";
import { balancesFor, listPayments } from "@/data/balances";
import { listCosts } from "@/data/costs";
import { failIfAsked } from "@/data/faults";
import { getHomeCurrency } from "@/data/settings";
import { getTrip } from "@/data/trips";
import { todayIn } from "@/lib/home";

/** Everything the Costs and Balances views show, loaded together. */
export async function loadCosts(id: string) {
  await failIfAsked("costs");
  const trip = await getTrip(id);
  if (!trip) notFound();
  const [costs, payments, currency] = await Promise.all([
    listCosts(id),
    listPayments(id),
    getHomeCurrency(),
  ]);
  const travelers = trip.travelers.map((t) => ({
    id: t.id,
    name: t.name,
    isMe: t.isMe,
    colorIndex: t.colorIndex,
  }));
  const { balances, debts, settled } = balancesFor(
    travelers.map((t) => t.id),
    costs,
    payments,
  );
  // "Lisbon, Portugal" → "Portugal" for the Settled stamp.
  const first = trip.destinations[0]?.name ?? trip.title;
  const place = first.split(",").at(-1)!.trim();
  return {
    trip,
    travelers,
    costs,
    payments,
    currency,
    balances,
    debts,
    settled,
    place,
    today: todayIn(trip.timeZone, new Date()),
  };
}

export type CostsData = Awaited<ReturnType<typeof loadCosts>>;
