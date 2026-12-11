import Link from "next/link";
import { Suspense } from "react";
import { Icon } from "@/components/icon";
import { OnlineButtonLink, OnlineLink } from "@/components/offline";
import { PassportStamp } from "@/components/ui";
import { getHome, type HomeData } from "@/data/home";
import { formatMoneyCompact } from "@/lib/money/format";
import { OFFLINE_TRIP_LIMIT } from "@/lib/offline";
import { stampFor, TripCard } from "../trip-card";
import styles from "../home.module.css";
import { OfflineOnly } from "./offline-only";
import { HomeSkeleton } from "./skeletons";

/** Home (F2, F3; P-Home, L-Home, S-Entry). */
export default function Home() {
  return (
    <main className={`page ${styles.home}`}>
      <h1 className="sr-only">Home</h1>
      <Suspense fallback={<HomeSkeleton />}>
        <HomeContent />
      </Suspense>
      <OnlineLink href="/trips/new" className={`fab nobar ${styles.fab}`}>
        <Icon name="plus" />
        New trip
      </OnlineLink>
    </main>
  );
}

async function HomeContent() {
  const home = await getHome();
  if (home.isEmpty) return <FirstUse />;

  return (
    <div className={styles.layout}>
      <div className={styles.primary}>
        <section className={styles.section} aria-labelledby="coming-up">
          <div className="row">
            <h2 id="coming-up" className={`sp ${styles.title}`}>
              Coming up
            </h2>
            <OnlineButtonLink href="/trips/new" icon="plus" className={styles.newTrip}>
              New trip
            </OnlineButtonLink>
          </div>
          {home.comingUp.length > 0 ? (
            <div className={styles.grid}>
              {home.comingUp.map((t, i) => (
                <TripCard
                  key={t.id}
                  trip={t}
                  coverHeight={170}
                  savedOffline={i < OFFLINE_TRIP_LIMIT}
                />
              ))}
            </div>
          ) : (
            <p className="muted" style={{ margin: 0 }}>
              Nothing booked yet. <OnlineLink href="/trips/new">Plan a trip</OnlineLink>
            </p>
          )}
        </section>

        {home.someday.length > 0 && (
          <section className={styles.section} aria-labelledby="someday">
            <h2 id="someday" className={styles.title}>
              Someday
            </h2>
            <div className={styles.grid}>
              {home.someday.map((t) => (
                <TripCard key={t.id} trip={t} coverHeight={130} />
              ))}
            </div>
          </section>
        )}

        {home.past.length > 0 && (
          <section className={`${styles.section} ${styles.past}`} aria-labelledby="past">
            <h2 id="past" className={styles.title}>
              Past trips
            </h2>
            <div className={styles.grid}>
              {home.past.map((t) => (
                <TripCard key={t.id} trip={t} coverHeight={150} />
              ))}
            </div>
          </section>
        )}

        {notSaved(home) && (
          <OfflineOnly>
            <p className="small muted" style={{ margin: 0 }}>
              {notSaved(home)}
            </p>
          </OfflineOnly>
        )}
      </div>

      <aside className={styles.aside}>
        <Passport home={home} />
      </aside>
    </div>
  );
}

function Passport({ home }: { home: HomeData }) {
  const { stats } = home;
  const figures = [
    { value: String(stats.trips), label: stats.trips === 1 ? "trip" : "trips" },
    { value: String(stats.countries), label: stats.countries === 1 ? "country" : "countries" },
    { value: String(stats.days), label: stats.days === 1 ? "day" : "days" },
    { value: formatMoneyCompact(stats.spent, home.homeCurrency), label: "spent" },
  ];
  return (
    <section className={`card col ${styles.passport}`} aria-labelledby="passport">
      <div className="row">
        <h2 id="passport" className="h2 sp" style={{ fontSize: 21 }}>
          Passport
        </h2>
        <span className="small muted">
          {stats.countries > 0
            ? `${plural(stats.countries, "country", "countries")} · ${plural(stats.cities, "city", "cities")}`
            : "all years"}
        </span>
      </div>

      {home.past.length > 0 ? (
        <ul className={styles.stamps}>
          {home.past.slice(0, 8).map((t, i) => {
            const stamp = stampFor(t);
            const rect = i % 3 === 1;
            return (
              <li key={t.id}>
                <Link
                  href={`/trips/${t.id}`}
                  className={styles.stamp}
                  style={{ width: rect ? 104 : 80 }}
                  aria-label={`${t.title}, ${stamp.bottom.toLowerCase()}`}
                >
                  <PassportStamp
                    {...stamp}
                    shape={rect ? "rect" : "round"}
                    size={rect ? 104 : 80}
                    rotate={[-8, 5, -3, 9][i % 4]}
                    style={{ left: 0, top: 0 }}
                  />
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="small muted" style={{ margin: 0, textAlign: "center" }}>
          Stamps collect here after each trip.
        </p>
      )}

      <dl className={styles.figures}>
        {figures.map((f) => (
          <div key={f.label} className="col">
            <dt className="tiny muted">{f.label}</dt>
            <dd className="disp num">{f.value}</dd>
          </div>
        ))}
      </dl>
      <p className="tiny muted" style={{ margin: 0 }}>
        {stats.perYear.map((y) => `${y.year}: ${plural(y.trips, "trip")}`).join(" · ")}
      </p>
    </section>
  );
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Offline, which cards won't open: only coming-up trips are saved (F30, S-Entry). */
function notSaved({ past, someday }: HomeData): string | null {
  if (past.length > 0 && someday.length > 0) return "Someday and past trips aren’t saved offline.";
  if (past.length > 0) return "Past trips aren’t saved offline.";
  if (someday.length > 0) return "Someday trips aren’t saved offline.";
  return null;
}

/** S-Entry · Home first use. */
function FirstUse() {
  return (
    <div
      className="col"
      style={{ alignItems: "center", textAlign: "center", gap: 12, padding: "40px 20px" }}
    >
      <div className={styles.emptyBadge}>
        <Icon name="globe" size="xl" />
      </div>
      <h2 className="h2">Your travel board is empty</h2>
      <p className="muted" style={{ margin: 0, maxWidth: 290 }}>
        Add your first trip — dates can wait. Ideas, plans and costs all live inside it.
      </p>
      <OnlineButtonLink href="/trips/new" icon="plus" style={{ marginTop: 6 }}>
        Plan a trip
      </OnlineButtonLink>
    </div>
  );
}
