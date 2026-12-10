import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Icon } from "@/components/icon";
import { ButtonLink, Skeleton } from "@/components/ui";
import { listTripsForYear } from "@/data/trips";
import { formatTripDates } from "@/lib/dates";
import { parseYear } from "@/lib/years";

async function YearContent({ params }: { params: PageProps<"/year/[year]">["params"] }) {
  const year = parseYear((await params).year);
  if (year === null) notFound();
  const trips = await listTripsForYear(year);

  // Placeholder until the Year view (#8): trip cards, Someday group and summary.
  return (
    <>
      <div className="row" style={{ justifyContent: "space-between", gap: 12 }}>
        <h1 className="h1">{year}</h1>
        {trips.length > 0 && (
          <ButtonLink href="/trips/new" variant="sec" small icon="plus">
            Plan a trip
          </ButtonLink>
        )}
      </div>
      {trips.length === 0 ? (
        <div
          className="col"
          style={{ alignItems: "center", textAlign: "center", gap: 12, padding: "40px 20px" }}
        >
          <Icon name="calendar" size="xl" />
          <h2 className="h2">No trips in {year} yet</h2>
          <p className="muted" style={{ margin: 0, maxWidth: 290 }}>
            Add a trip — dates can wait. Ideas, plans and costs all live inside it.
          </p>
          <ButtonLink href="/trips/new" icon="plus">
            Plan a trip
          </ButtonLink>
        </div>
      ) : (
        <ul className="col" style={{ listStyle: "none", margin: 0, padding: 0, gap: 10 }}>
          {trips.map((t) => (
            <li key={t.id}>
              <Link
                href={`/trips/${t.id}`}
                className="card col"
                style={{ padding: 16, gap: 4, color: "inherit", textDecoration: "none" }}
              >
                <strong className="h3">{t.title}</strong>
                <span className="small muted">
                  {formatTripDates(t.startDate, t.endDate)}
                  {t.destinations.length > 0 &&
                    ` · ${t.destinations.map((d) => d.name).join(", ")}`}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

export default function YearPage({ params }: PageProps<"/year/[year]">) {
  return (
    <main className="page">
      <Suspense fallback={<Skeleton width={120} height={34} />}>
        <YearContent params={params} />
      </Suspense>
    </main>
  );
}
