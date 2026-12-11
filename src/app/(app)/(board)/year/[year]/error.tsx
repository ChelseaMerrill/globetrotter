"use client";

import { useParams } from "next/navigation";
import { Icon } from "@/components/icon";
import { LoadError } from "@/components/load-error";
import { OnlineLink } from "@/components/offline";
import { parseYear } from "@/lib/years";
import { Bone } from "../../skeletons";
import home from "../../../home.module.css";
import styles from "./year.module.css";

/** Year view error (S-Entry): the year, then an inline alert with Retry. */
export default function YearError({ error, retry }: { error: unknown; retry: () => void }) {
  const year = parseYear(String(useParams<{ year: string }>().year));
  const newTrip = year === null ? "/trips/new" : `/trips/new?year=${year}`;
  return (
    <main className={`page ${styles.page}`}>
      {year !== null && (
        <div className={styles.header}>
          <h1 className={`disp ${styles.year}`}>{year}</h1>
        </div>
      )}
      <LoadError title="Couldn’t load your trips" retry={retry} error={error} />
      <Bone width="100%" height={190} radius={20} light />
      <OnlineLink href={newTrip} className={`fab nobar ${home.fab}`}>
        <Icon name="plus" />
        {year === null ? "New trip" : `New trip in ${year}`}
      </OnlineLink>
    </main>
  );
}
