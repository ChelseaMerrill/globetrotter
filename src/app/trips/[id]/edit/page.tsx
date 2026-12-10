import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Icon } from "@/components/icon";
import { Skeleton } from "@/components/ui";
import { getTrip } from "@/data/trips";
import { fileUrl } from "@/lib/files";
import { NewTripForm } from "../../new/new-trip-form";
import styles from "../../new/new-trip.module.css";

export const metadata: Metadata = { title: "Edit trip · Globetrotter" };

function Header({ close }: { close: React.ReactNode }) {
  return (
    <header className="topbar">
      {close}
      <h1 className="h3 sp" style={{ textAlign: "center", fontSize: 17 }}>
        Edit trip
      </h1>
      <span style={{ width: 44 }} />
    </header>
  );
}

async function Screen({ params }: { params: PageProps<"/trips/[id]/edit">["params"] }) {
  const trip = await getTrip((await params).id);
  if (!trip) notFound();
  return (
    <>
      <Header
        close={
          <Link className="iconbtn" href={`/trips/${trip.id}/settings`} aria-label="Close">
            <Icon name="close" />
          </Link>
        }
      />
      <NewTripForm
        currentYear={new Date().getFullYear()}
        trip={{
          id: trip.id,
          title: trip.title,
          destinations: trip.destinations.map((d) => d.name),
          startDate: trip.startDate,
          endDate: trip.endDate,
          year: trip.year,
          timeZone: trip.timeZone,
          coverUrl: trip.coverBlob ? fileUrl(trip.coverBlob) : null,
        }}
      />
    </>
  );
}

/** Edit trip (F31): the New trip form, filled in. Travelers are managed in Trip settings. */
export default function EditTripPage({ params }: PageProps<"/trips/[id]/edit">) {
  return (
    <div className={styles.screen}>
      <Suspense
        fallback={
          <>
            <Header close={<span style={{ width: 44 }} />} />
            <div className="col" style={{ gap: 18, padding: "6px 16px" }}>
              <Skeleton width="100%" height={72} />
              <Skeleton width="100%" height={72} />
            </div>
          </>
        }
      >
        <Screen params={params} />
      </Suspense>
    </div>
  );
}
