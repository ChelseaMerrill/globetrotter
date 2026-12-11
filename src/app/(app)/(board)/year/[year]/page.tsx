import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Icon } from "@/components/icon";
import { OnlineButtonLink, OnlineLink } from "@/components/offline";
import { getYear } from "@/data/home";
import { formatMoney } from "@/lib/money/format";
import { parseYear } from "@/lib/years";
import { TripCard } from "../../../trip-card";
import home from "../../../home.module.css";
import { YearSkeleton } from "../../skeletons";
import styles from "./year.module.css";

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

async function YearContent({ params }: { params: PageProps<"/year/[year]">["params"] }) {
  const year = parseYear((await params).year);
  if (year === null) notFound();
  const { summary, months, someday, homeCurrency } = await getYear(year);
  const newTrip = `/trips/new?year=${year}`;

  const header = [
    plural(summary.trips, "trip"),
    plural(summary.days, "day"),
    summary.spent > 0 && `${formatMoney(summary.spent, homeCurrency, { whole: true })} logged`,
  ].filter(Boolean);

  return (
    <>
      <div className={styles.header}>
        <h1 className={`disp ${styles.year}`}>{year}</h1>
        {summary.trips > 0 && <span className="small muted num">{header.join(" · ")}</span>}
        <span className="sp" />
        {summary.trips > 0 && (
          <OnlineButtonLink href={newTrip} icon="plus" className={home.newTrip}>
            New trip in {year}
          </OnlineButtonLink>
        )}
      </div>

      {summary.trips === 0 ? (
        <div className={styles.empty}>
          <div className={styles.badge}>
            <Icon name="calendar" size="xl" />
          </div>
          <h2 className="h2">Nothing planned for {year}</h2>
          <p className="muted" style={{ margin: 0, maxWidth: 290 }}>
            A blank page. Start a trip with dates, or file a someday idea here.
          </p>
          <OnlineButtonLink href={newTrip} icon="plus" style={{ marginTop: 6 }}>
            New trip in {year}
          </OnlineButtonLink>
        </div>
      ) : (
        <>
          {months.map((m) => (
            <section key={m.key} className={styles.section} aria-labelledby={`m-${m.key}`}>
              <h2 id={`m-${m.key}`} className="lbl">
                {m.month}
              </h2>
              <div className={home.grid}>
                {m.trips.map((t) => (
                  <TripCard
                    key={t.id}
                    trip={t}
                    coverHeight={190}
                    savedOffline={t.status.status === "now" || t.status.status === "upcoming"}
                  />
                ))}
              </div>
            </section>
          ))}
          {someday.length > 0 && (
            <section className={styles.section} aria-labelledby="someday">
              <h2 id="someday" className="lbl">
                Someday
              </h2>
              <div className={home.grid}>
                {someday.map((t) => (
                  <TripCard key={t.id} trip={t} coverHeight={120} />
                ))}
              </div>
            </section>
          )}
          <OnlineLink href={newTrip} className={`fab nobar ${home.fab}`}>
            <Icon name="plus" />
            New trip in {year}
          </OnlineLink>
        </>
      )}
    </>
  );
}

/** Year view (F5, P-Year; empty state from S-Entry). */
export default function YearPage({ params }: PageProps<"/year/[year]">) {
  return (
    <main className={`page ${styles.page}`}>
      <Suspense fallback={<YearSkeleton />}>
        <YearContent params={params} />
      </Suspense>
    </main>
  );
}
