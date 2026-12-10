import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AvatarStack, Skeleton } from "@/components/ui";
import { getTrip, tripContents } from "@/data/trips";
import { formatTripDates } from "@/lib/dates";
import { fileUrl } from "@/lib/files";
import { DeleteTrip } from "./delete-trip";
import styles from "./trip.module.css";

async function Trip({ params }: { params: PageProps<"/trips/[id]">["params"] }) {
  const trip = await getTrip((await params).id);
  if (!trip) notFound();
  const contents = await tripContents(trip.id);

  // Placeholder until the trip header and tabs (#9) and trip settings (#10).
  return (
    <>
      {trip.coverBlob && (
        // eslint-disable-next-line @next/next/no-img-element -- private file served by /files
        <img src={fileUrl(trip.coverBlob)} alt="" className={styles.cover} />
      )}
      <div className="col" style={{ gap: 6 }}>
        <h1 className="h1">{trip.title}</h1>
        <p className="muted" style={{ margin: 0 }}>
          {formatTripDates(trip.startDate, trip.endDate)}
          {trip.destinations.length > 0 && ` · ${trip.destinations.map((d) => d.name).join(", ")}`}
        </p>
      </div>
      <div className="row" style={{ gap: 10 }}>
        <AvatarStack
          people={trip.travelers.map((t) => ({
            name: t.name,
            isMe: t.isMe,
            colorIndex: t.colorIndex,
          }))}
        />
        <span className="small muted">{trip.travelers.map((t) => t.name).join(", ")}</span>
      </div>
      <p className="small muted" style={{ margin: 0 }}>
        Times shown in {trip.timeZone.replace(/_/g, " ")}.
      </p>

      <div
        className="col"
        style={{ alignItems: "center", textAlign: "center", gap: 10, padding: "32px 12px" }}
      >
        <h2 className="h2">Your trip is ready</h2>
        <p className="muted" style={{ margin: 0, maxWidth: 320 }}>
          The itinerary, ideas, costs and map arrive in the next updates.
        </p>
      </div>

      <DeleteTrip tripId={trip.id} title={trip.title} contents={contents} />
    </>
  );
}

export default function TripPage({ params }: PageProps<"/trips/[id]">) {
  return (
    <main className="page">
      <Suspense
        fallback={
          <>
            <Skeleton width="60%" height={34} />
            <Skeleton width="40%" height={18} />
          </>
        }
      >
        <Trip params={params} />
      </Suspense>
    </main>
  );
}
