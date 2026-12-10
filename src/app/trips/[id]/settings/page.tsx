import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Icon } from "@/components/icon";
import { Skeleton } from "@/components/ui";
import { getTrip, travelerUsage, tripContents } from "@/data/trips";
import { formatTripDates } from "@/lib/dates";
import { MAX_TRAVELERS, removalBlocker } from "@/lib/trips";
import { DeleteTrip } from "./delete-trip";
import { Travelers } from "./travelers";
import shared from "@/app/settings/settings.module.css";
import styles from "./trip-settings.module.css";

export const metadata: Metadata = { title: "Trip settings · Globetrotter" };

type Params = PageProps<"/trips/[id]/settings">["params"];

function Screen({ back, children }: { back: string; children: React.ReactNode }) {
  return (
    <div className={shared.screen}>
      <header className="topbar">
        <Link className="iconbtn" href={back} aria-label="Back to trip">
          <Icon name="chevronLeft" />
        </Link>
        <h1 className="h3 sp" style={{ fontSize: 17 }}>
          Trip settings
        </h1>
      </header>
      <main className={shared.body}>{children}</main>
    </div>
  );
}

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

function usageText(u: { costs: number; payments: number } | undefined) {
  if (!u || (u.costs === 0 && u.payments === 0)) return "Not on any costs yet";
  return [u.costs && `On ${plural(u.costs, "cost")}`, u.payments && plural(u.payments, "payment")]
    .filter(Boolean)
    .join(" · ");
}

async function Settings({ params }: { params: Params }) {
  const trip = await getTrip((await params).id);
  if (!trip) notFound();
  const [contents, usage] = await Promise.all([tripContents(trip.id), travelerUsage(trip.id)]);
  const edit = `/trips/${trip.id}/edit`;

  const details = [
    { label: "Name", value: trip.title },
    {
      label: "Dates",
      value: trip.startDate
        ? formatTripDates(trip.startDate, trip.endDate)
        : `No dates yet · filed under ${trip.year}`,
    },
    {
      label: "Destinations",
      value: trip.destinations.map((d) => d.name).join(" · ") || "None yet",
    },
    { label: "Time zone", value: trip.timeZone.replace(/_/g, " ") },
    { label: "Cover photo", value: trip.coverBlob ? "Change photo" : "Add a photo" },
  ];

  return (
    <Screen back={`/trips/${trip.id}`}>
      <ul className={`card ${styles.list}`} aria-label="Trip details">
        {details.map((d) => (
          <li key={d.label}>
            <Link href={edit} className={styles.link}>
              <span className="col sp" style={{ minWidth: 0 }}>
                <span className="tiny muted">{d.label}</span>
                <strong className={styles.truncate}>{d.value}</strong>
              </span>
              <Icon name="chevronRight" />
            </Link>
          </li>
        ))}
      </ul>

      <h2 className="lbl" style={{ marginTop: 8 }}>
        Travelers
      </h2>
      <Travelers
        tripId={trip.id}
        max={MAX_TRAVELERS}
        people={trip.travelers.map((t) => ({
          id: t.id,
          name: t.name,
          isMe: t.isMe,
          colorIndex: t.colorIndex,
          usage: usageText(usage.get(t.id)),
          blocker: removalBlocker(t.name, usage.get(t.id)),
        }))}
      />

      <div style={{ marginTop: 8 }}>
        <DeleteTrip tripId={trip.id} title={trip.title} contents={contents} />
      </div>
    </Screen>
  );
}

/** Trip settings (F31, P-TripSettings): details, travelers, delete. */
export default function TripSettingsPage({ params }: PageProps<"/trips/[id]/settings">) {
  return (
    <Suspense
      fallback={
        <Screen back="/">
          <Skeleton width="100%" height={280} />
          <Skeleton width="100%" height={180} />
        </Screen>
      }
    >
      <Settings params={params} />
    </Suspense>
  );
}
