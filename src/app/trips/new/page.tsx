import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Icon } from "@/components/icon";
import { Skeleton } from "@/components/ui";
import { requireOwner } from "@/lib/auth-guard";
import { parseYear } from "@/lib/years";
import { NewTripForm } from "./new-trip-form";
import styles from "./new-trip.module.css";

export const metadata: Metadata = { title: "New trip · Globetrotter" };

type Search = PageProps<"/trips/new">["searchParams"];

/** "New trip in 2027" links here with ?year=2027. */
async function presetYear(searchParams: Search) {
  const { year } = await searchParams;
  return parseYear(typeof year === "string" ? year : undefined);
}

/** Header and form load together, so Close always knows where to return. */
async function Screen({ searchParams }: { searchParams: Search }) {
  await requireOwner();
  const year = await presetYear(searchParams);
  return (
    <>
      <Header close={<CloseLink href={year ? `/year/${year}` : "/"} />} />
      <NewTripForm currentYear={new Date().getFullYear()} presetYear={year} />
    </>
  );
}

function Header({ close }: { close: React.ReactNode }) {
  return (
    <header className="topbar">
      {close}
      <h1 className="h3 sp" style={{ textAlign: "center", fontSize: 17 }}>
        New trip
      </h1>
      <span style={{ width: 44 }} />
    </header>
  );
}

function CloseLink({ href }: { href: string }) {
  return (
    <Link className="iconbtn" href={href} aria-label="Close">
      <Icon name="close" />
    </Link>
  );
}

/** New trip (F6, P-NewTrip). */
export default function NewTripPage({ searchParams }: PageProps<"/trips/new">) {
  return (
    <div className={styles.screen}>
      <Suspense
        fallback={
          <>
            <Header close={<span style={{ width: 44 }} />} />
            <div className="col" style={{ gap: 18, padding: "6px 16px" }}>
              <Skeleton width="100%" height={72} />
              <Skeleton width="100%" height={72} />
              <Skeleton width="100%" height={120} />
            </div>
          </>
        }
      >
        <Screen searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
