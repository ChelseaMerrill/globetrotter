import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Icon } from "@/components/icon";
import { Skeleton } from "@/components/ui";
import { getTrip, tripContents } from "@/data/trips";
import { DeleteTrip } from "./delete-trip";
import styles from "@/app/settings/settings.module.css";

export const metadata: Metadata = { title: "Trip settings · Globetrotter" };

type Params = PageProps<"/trips/[id]/settings">["params"];

function Screen({ back, children }: { back: string; children: React.ReactNode }) {
  return (
    <div className={styles.screen}>
      <header className="topbar">
        <Link className="iconbtn" href={back} aria-label="Back to trip">
          <Icon name="chevronLeft" />
        </Link>
        <h1 className="h3 sp" style={{ fontSize: 17 }}>
          Trip settings
        </h1>
      </header>
      <main className={styles.body}>{children}</main>
    </div>
  );
}

async function Settings({ params }: { params: Params }) {
  const trip = await getTrip((await params).id);
  if (!trip) notFound();
  const contents = await tripContents(trip.id);
  // Editing details, travelers and cover comes with trip settings (#10).
  return (
    <Screen back={`/trips/${trip.id}`}>
      <p className="muted" style={{ margin: "0 4px" }}>
        {trip.title}
      </p>
      <DeleteTrip tripId={trip.id} title={trip.title} contents={contents} />
    </Screen>
  );
}

/** Trip settings (P-TripSettings). For now: delete the trip. */
export default function TripSettingsPage({ params }: PageProps<"/trips/[id]/settings">) {
  return (
    <Suspense
      fallback={
        <Screen back="/">
          <Skeleton width="100%" height={60} />
        </Screen>
      }
    >
      <Settings params={params} />
    </Suspense>
  );
}
