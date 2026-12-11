import Link from "next/link";
import { notFound } from "next/navigation";
import { Icon } from "@/components/icon";
import { OnlineLink } from "@/components/offline";
import { AvatarStack, CoverWash, TripStatusPill } from "@/components/ui";
import { getTrip } from "@/data/trips";
import { formatTripDates, formatTripDatesLong } from "@/lib/dates";
import { fileUrl } from "@/lib/files";
import { todayIn, tripStatus } from "@/lib/home";
import { placesText, washTone } from "../../trip-card";
import styles from "./trip.module.css";

/**
 * Trip header: P-Itinerary's top bar on the phone, L-Itinerary's band on laptop.
 * Long titles get two lines on the phone and wrap in full on laptop (S-Long).
 */
export async function TripHeader({ params }: { params: LayoutProps<"/trips/[id]">["params"] }) {
  const trip = await getTrip((await params).id);
  if (!trip) notFound();

  const where = placesText(trip.destinations);
  const fullWhere = trip.destinations.map((d) => d.name).join(" · ");
  const short = formatTripDates(trip.startDate, trip.endDate);
  const status = tripStatus(trip, todayIn(trip.timeZone, new Date()));
  const settings = `/trips/${trip.id}/settings`;
  const yearHref = `/year/${trip.year}`;

  return (
    <header className={styles.header}>
      <Link
        className={`iconbtn ${styles.phoneOnly}`}
        href={yearHref}
        aria-label={`Back to ${trip.year}`}
      >
        <Icon name="chevronLeft" />
      </Link>

      <div className={styles.cover}>
        {trip.coverBlob ? (
          // eslint-disable-next-line @next/next/no-img-element -- private file served by /files
          <img src={fileUrl(trip.coverBlob)} alt="" />
        ) : (
          <CoverWash tone={washTone(trip.id)} name={where} height={0} radius={0} />
        )}
      </div>

      <div className={styles.titles}>
        <div className={`row ${styles.laptopOnly}`} style={{ gap: 8 }}>
          <Link href={yearHref} className={`small ${styles.crumb}`}>
            {trip.year}
          </Link>
          <span className="muted small">/</span>
          <TripStatusPill status={status.status} label={status.label} />
        </div>
        <h1 className={`disp ${styles.title}`}>{trip.title}</h1>
        <div className={`tiny muted ${styles.phoneOnly} ${styles.sub}`}>
          {where ? `${short} · ${where}` : short}
        </div>
        <div
          className={`row small muted ${styles.laptopOnly}`}
          style={{ gap: 14, flexWrap: "wrap" }}
        >
          <span className="row" style={{ gap: 6 }}>
            <Icon name="calendar" size="s" />
            {formatTripDatesLong(trip.startDate, trip.endDate)}
          </span>
          {fullWhere && (
            <span className="row" style={{ gap: 6 }}>
              <Icon name="pin" size="s" />
              {fullWhere}
            </span>
          )}
        </div>
      </div>

      <div className={styles.people}>
        <span className={styles.phoneOnly}>
          <AvatarStack people={trip.travelers} max={2} />
        </span>
        <span className={`row ${styles.laptopOnly}`} style={{ gap: 12 }}>
          <AvatarStack people={trip.travelers} />
          <span className={`small ${styles.names}`}>
            {trip.travelers.map((t) => t.name).join(", ")}
          </span>
          <OnlineLink className="btn sec sm" href={settings}>
            <Icon name="settings" />
            Trip settings
          </OnlineLink>
        </span>
        <OnlineLink
          className={`iconbtn ${styles.phoneOnly}`}
          href={settings}
          aria-label="Trip settings"
        >
          <Icon name="settings" />
        </OnlineLink>
      </div>
    </header>
  );
}
