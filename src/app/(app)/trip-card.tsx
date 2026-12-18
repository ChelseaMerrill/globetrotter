import Link from "next/link";
import {
  AvatarStack,
  CoverWash,
  PassportStamp,
  TripStatusPill,
  type WashTone,
} from "@/components/ui";
import { formatTripDates } from "@/lib/dates";
import { CoverImage } from "@/components/cover-image";
import { placeParts, type StatusInfo } from "@/lib/home";
import { tripCoverUrl } from "@/lib/places";
import { OfflineOnly } from "./(board)/offline-only";
import styles from "./home.module.css";

export type CardTrip = {
  id: string;
  title: string;
  startDate: string | null;
  endDate: string | null;
  year: number;
  coverBlob: string | null;
  destinations: { name: string; country?: string; googlePlaceId?: string }[];
  travelers: { name: string; isMe: boolean; colorIndex: number }[];
  status: StatusInfo;
};

// Stamp inks, dark enough to read at the stamp's 84% opacity on paper (WCAG AA, 4.5:1).
const inks = ["#1F5A7C", "#8F3F22", "#6E4572", "#3A5D41", "#6A4E22"];
const tones: WashTone[] = ["ocean", "terra", "plum", "sage", "sand"];

/** Stable pick per trip, so a card keeps its colors. */
function pick<T>(list: T[], id: string): T {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return list[h % list.length];
}

/** The color wash a trip without a cover uses, everywhere it appears. */
export const washTone = (tripId: string) => pick(tones, tripId);

const upper = (s: string, max = 12) => s.toUpperCase().slice(0, max);
const monthDay = (iso: string) =>
  new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" })
    .format(new Date(`${iso}T00:00:00Z`))
    .toUpperCase();
const monthYear = (iso: string) =>
  new Intl.DateTimeFormat("en-US", { month: "short", year: "numeric", timeZone: "UTC" })
    .format(new Date(`${iso}T00:00:00Z`))
    .toUpperCase();

/** "Lisbon & Porto", "Kyoto, Osaka & Nara". */
export function placesText(destinations: CardTrip["destinations"]): string {
  const names = destinations.map((d) => placeParts(d).city ?? d.name);
  return names.length > 1 ? `${names.slice(0, -1).join(", ")} & ${names.at(-1)}` : (names[0] ?? "");
}

/** Stamp wording: where and when, in the passport style of the designs. */
export function stampFor(trip: CardTrip) {
  const first = trip.destinations[0];
  const { city, country } = first ? placeParts(first) : { city: null, country: null };
  const place = city ?? country ?? trip.title;
  const color = pick(inks, trip.id);
  if (!trip.startDate) {
    return { top: "SOMEDAY", middle: "✦", bottom: upper(place), color, dashed: true };
  }
  if (trip.status.status === "past") {
    return {
      top: upper(country ?? place),
      middle: upper(place.split(" ")[0], 9),
      bottom: monthYear(trip.startDate),
      color,
    };
  }
  return {
    top: upper(place),
    middle: monthDay(trip.startDate),
    bottom: upper(country ?? String(trip.year)),
    color,
  };
}

/**
 * Trip card (P-Home / L-Home `.pinc`): cover or color wash, stamp, title, when · where, status.
 * `savedOffline`: the trip opens offline, which the card says while offline (S-Entry).
 */
export function TripCard({
  trip,
  coverHeight,
  savedOffline,
}: {
  trip: CardTrip;
  coverHeight: number;
  savedOffline?: boolean;
}) {
  const stamp = stampFor(trip);
  const where = placesText(trip.destinations);
  const when = trip.startDate
    ? formatTripDates(trip.startDate, trip.endDate)
    : `No dates yet · filed under ${trip.year}`;
  const size = Math.min(88, Math.round(coverHeight * 0.56));
  const cover = tripCoverUrl(trip);
  const wash = (
    <CoverWash
      tone={washTone(trip.id)}
      name={where || trip.title}
      height={coverHeight}
      radius={0}
    />
  );

  return (
    <Link href={`/trips/${trip.id}`} className={`pinc ${styles.card}`}>
      <div className="pinimg">
        {cover ? (
          <CoverImage
            src={cover}
            className={styles.cover}
            style={{ height: coverHeight }}
            lazy
            fallback={wash}
          />
        ) : (
          wash
        )}
        <PassportStamp {...stamp} size={size} onPhoto style={{ right: 10, top: 10 }} />
      </div>
      <div className="pinmeta">
        <strong className={`disp ${styles.cardTitle}`} style={{ fontSize: 19 }}>
          {trip.title}
        </strong>
        <span className="small muted">
          {where ? `${when} · ${where}` : when}
          {savedOffline && <OfflineOnly> · saved offline</OfflineOnly>}
        </span>
        <div className="row" style={{ marginTop: 2, flexWrap: "wrap", rowGap: 6 }}>
          <TripStatusPill status={trip.status.status} label={trip.status.label} />
          <span className="sp" />
          <AvatarStack people={trip.travelers} />
        </div>
      </div>
    </Link>
  );
}
