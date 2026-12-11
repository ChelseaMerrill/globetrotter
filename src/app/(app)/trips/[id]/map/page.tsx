import { Suspense } from "react";
import { Skeleton } from "@/components/ui";
import { notFound } from "next/navigation";
import { getMapPlaces } from "@/data/map";
import { getTrip } from "@/data/trips";
import { TripMap, type MapSetup } from "./trip-map";
import styles from "../trip.module.css";

/** Trip map (F26–F28): the trip's places pinned, near me, and a preview with Navigate. */
export default function MapPage({ params }: PageProps<"/trips/[id]/map">) {
  return (
    <main className={`page ${styles.main}`}>
      <Suspense
        fallback={
          <div aria-busy="true">
            <span className="st">Loading map…</span>
            <Skeleton width="100%" height={420} />
          </div>
        }
      >
        <TripMapLoader params={params} />
      </Suspense>
    </main>
  );
}

async function TripMapLoader({ params }: Pick<PageProps<"/trips/[id]/map">, "params">) {
  const { id } = await params;
  const [trip, places] = await Promise.all([getTrip(id), getMapPlaces(id)]);
  if (!trip) notFound();
  return <TripMap tripId={id} title={trip.title} places={places} setup={mapSetup()} />;
}

/** Google's map when a key is set; otherwise (and in tests) the sketch map. */
function mapSetup(): MapSetup {
  const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
  if (process.env.MAPS_PROVIDER === "fake") return { kind: "sketch" };
  if (!apiKey)
    return { kind: "sketch", note: "Sketch map · streets appear once Google Maps is set up" };
  return {
    kind: "google",
    apiKey,
    mapId: process.env.NEXT_PUBLIC_GOOGLE_MAP_ID || "DEMO_MAP_ID",
  };
}
