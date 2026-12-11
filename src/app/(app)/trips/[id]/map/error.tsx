"use client";

import { LoadError } from "@/components/load-error";
import styles from "../trip.module.css";

/** The map couldn't load (F33): the trip header and tabs stay, with Retry. */
export default function MapError({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <main className={`page ${styles.main}`}>
      <LoadError title="Couldn’t load the map" retry={retry} error={error} />
    </main>
  );
}
