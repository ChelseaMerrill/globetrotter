import { notFound } from "next/navigation";
import { getCostForm } from "@/data/costs";
import { getTrip } from "@/data/trips";
import { todayIn } from "@/lib/home";
import { CostForm } from "./cost-form";

/** Loads the trip, travelers and items, then shows the Add/Edit cost form. */
export async function CostScreen({
  tripId,
  costId,
  itemId,
}: {
  tripId: string;
  costId?: string;
  itemId?: string;
}) {
  const trip = await getTrip(tripId);
  if (!trip) notFound();
  const data = await getCostForm(trip.id, costId);
  if (!data) notFound();

  // Default date: today during the trip, else its first day, else today.
  const today = todayIn(trip.timeZone, new Date());
  const during =
    trip.startDate && today >= trip.startDate && today <= (trip.endDate ?? trip.startDate);
  const defaultDate = during || !trip.startDate ? today : trip.startDate;
  const linked = data.items.find((i) => i.id === itemId);

  return (
    <CostForm
      tripId={trip.id}
      travelers={trip.travelers.map((t) => ({
        id: t.id,
        name: t.name,
        isMe: t.isMe,
        colorIndex: t.colorIndex,
      }))}
      items={data.items}
      homeCurrency={data.homeCurrency}
      defaultCurrency={data.defaultCurrency}
      defaultDate={linked?.startDate ?? defaultDate}
      defaultItemId={linked?.id ?? null}
      cost={data.cost}
    />
  );
}
