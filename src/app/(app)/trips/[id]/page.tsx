import { Suspense } from "react";
import { notFound } from "next/navigation";
import { Icon } from "@/components/icon";
import { ButtonLink, Skeleton } from "@/components/ui";
import { getItinerary } from "@/data/itinerary";
import { getTrip } from "@/data/trips";
import { todayIn } from "@/lib/home";
import { eachDate, initialDay } from "@/lib/itinerary";
import { Calendar } from "./calendar";
import styles from "./trip.module.css";
import cal from "./itinerary.module.css";

/** Itinerary (F11, F12, F15): a day grid on the phone, a week or whole-trip grid on laptop. */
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
          <ButtonLink href={`/trips/${id}/edit`} icon="calendar">
            Add dates
          </ButtonLink>
        }
      />
    );
  }

  const { items, ideaCount } = await getItinerary(id);
  if (!items.length) {
    return (
      <Empty
        title="No plans yet"
        text={
          ideaCount
            ? `You’ve saved ${ideaCount} ${ideaCount === 1 ? "idea" : "ideas"}. Schedule a few to start building your days.`
            : "Save a few ideas, then schedule them to start building your days."
        }
        action={
          <ButtonLink href={`/trips/${id}/ideas`}>
            {ideaCount ? "Schedule an idea" : "Go to Ideas"}
          </ButtonLink>
        }
      />
    );
  }

  // Cover the trip's dates, stretched to any item booked outside them.
  const tripEnd = trip.endDate ?? trip.startDate;
  const first = items.reduce((d, i) => (i.startDate < d ? i.startDate : d), trip.startDate);
  const last = items.reduce((d, i) => (i.endDate > d ? i.endDate : d), tripEnd);
  const dates = eachDate(first, last);
  const today = todayIn(trip.timeZone, new Date());
  const { day } = await searchParams;

  return (
    <Calendar
      items={items}
      dates={dates}
      tripDates={[trip.startDate, tripEnd]}
      tripZone={trip.timeZone}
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

function CalendarSkeleton() {
  return (
    <div className="col" style={{ gap: 12 }} aria-busy="true" aria-label="Loading itinerary">
      <div className="row" style={{ gap: 6 }}>
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} width={46} height={60} />
        ))}
      </div>
      <Skeleton width="60%" height={24} />
      <Skeleton width="100%" height={88} />
      <Skeleton width="100%" height={88} />
    </div>
  );
}
