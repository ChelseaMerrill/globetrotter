"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { LoadError } from "@/components/load-error";
import styles from "./trip.module.css";

const weekday = new Intl.DateTimeFormat("en-US", { weekday: "long", timeZone: "UTC" });

/**
 * The itinerary couldn't load (S-Itinerary "Error"): say so inline under the trip
 * header and offer Retry. Also the fallback for a trip section without its own.
 */
export default function TripError({ error, retry }: { error: unknown; retry: () => void }) {
  const path = usePathname();
  const day = useSearchParams().get("day");
  return (
    <main className={`page ${styles.main}`}>
      <LoadError title={title(path, day)} retry={retry} error={error} />
    </main>
  );
}

function title(path: string, day: string | null) {
  if (!/^\/trips\/[^/]+\/?$/.test(path)) return "Couldn’t load this page";
  if (day && /^\d{4}-\d{2}-\d{2}$/.test(day)) {
    const date = new Date(`${day}T00:00:00Z`);
    if (!Number.isNaN(date.getTime())) return `Couldn’t load ${weekday.format(date)}’s plans`;
  }
  return "Couldn’t load your plans";
}
