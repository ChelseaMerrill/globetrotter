import { Suspense } from "react";
import { notFound } from "next/navigation";
import { Icon } from "@/components/icon";
import { OnlineButtonLink } from "@/components/offline";
import { Skeleton } from "@/components/ui";
import { getItinerary } from "@/data/itinerary";
import { getTrip } from "@/data/trips";
import { todayIn } from "@/lib/home";
import { eachDate, initialDay } from "@/lib/itinerary";
import { destinationZones } from "@/lib/trips";
import { Calendar } from "./calendar";
import styles from "./trip.module.css";
import cal from "./itinerary.module.css";

/**
 * Itinerary (F11, F12, F15): a day grid on the phone, a week or whole-trip grid on laptop.
 * Items are added by tapping an empty slot or the add button.
 */
export default function ItineraryPage({ params, searchParams }: PageProps<"/trips/[id]">) {
  return (
    <main className={`page ${styles.main} ${cal.main}`}>
      <Suspense fallback={<CalendarSkeleton />}>
        <Itinerary params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Itinerary({ params, searchParams }: PageProps<"/trips/[id]">) {
  const { id } = await params;
  const trip = await getTrip(id);
  if (!trip) notFound();

  if (!trip.startDate) {
    return (
      <Empty
        title="No dates yet"
        text="Add the trip’s dates to start planning your days."
        action={
          <OnlineButtonLink href={`/trips/${id}/edit`} icon="calendar">
            Add dates
          </OnlineButtonLink>
        }
      />
    );
  }

  const { items, ideas } = await getItinerary(id);

  // Cover the trip's dates, stretched to any item booked outside them.
  const tripEnd = trip.endDate ?? trip.startDate;
  const first = items.reduce((d, i) => (i.startDate < d ? i.startDate : d), trip.startDate);
  const last = items.reduce((d, i) => (i.endDate > d ? i.endDate : d), tripEnd);
  const dates = eachDate(first, last);
  const today = todayIn(trip.timeZone, new Date());
  const { day } = await searchParams;

  return (
    <Calendar
      tripId={id}
      ideas={ideas}
      items={items}
      dates={dates}
      tripDates={[trip.startDate, tripEnd]}
      tripZone={trip.timeZone}
      destinationZones={destinationZones(trip.destinations)}
      today={today}
      initial={initialDay(dates, today, typeof day === "string" ? day : undefined)}
    />
  );
}

function Empty({ title, text, action }: { title: string; text: string; action: React.ReactNode }) {
  return (
    <div className={styles.placeholder}>
      <div className={styles.badge}>
        <Icon name="calendar" size="xl" />
      </div>
      <h2 className="h2">{title}</h2>
      <p className="muted" style={{ margin: 0, maxWidth: 290 }}>
        {text}
      </p>
      <div style={{ marginTop: 6 }}>{action}</div>
    </div>
  );
}

/** S-Itinerary "Loading": the day strip, the day's heading, then a few hours of blocks. */
function CalendarSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading itinerary" role="status">
      <div className={cal.phone}>
        <div className={cal.strip} style={{ overflow: "hidden" }}>
          {Array.from({ length: 9 }, (_, i) => (
            <span key={i} style={{ flex: "none" }}>
              <Skeleton width={46} height={60} />
            </span>
          ))}
        </div>
        <div className="col" style={{ gap: 14, padding: "12px 16px 0" }}>
          <Skeleton width="55%" height={20} round />
          <Skeleton width="100%" height={44} light />
          {[60, 90, 60].map((h, i) => (
            <div key={i} className="row" style={{ gap: 10, alignItems: "flex-start" }}>
              <Skeleton width={40} height={12} round />
              <span className="sp">
                <Skeleton width="100%" height={h} light={i === 1} />
              </span>
            </div>
          ))}
        </div>
      </div>
      <div className={cal.laptop}>
        <div className={cal.toolbar}>
          <Skeleton width={220} height={28} round />
          <span className="sp" />
          <Skeleton width={300} height={40} round />
        </div>
        <div className={cal.board}>
          <div className="row" style={{ gap: 12, alignItems: "flex-start", paddingLeft: 56 }}>
            {Array.from({ length: 7 }, (_, i) => (
              <div key={i} className="col sp" style={{ gap: 10 }}>
                <Skeleton width="60%" height={40} />
                <Skeleton width="100%" height={i % 2 ? 90 : 60} light={i % 3 === 0} />
                {i % 2 === 0 && <Skeleton width="100%" height={60} />}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
