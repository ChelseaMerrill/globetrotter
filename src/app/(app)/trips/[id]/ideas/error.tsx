"use client";

import { LoadError } from "@/components/load-error";
import styles from "../trip.module.css";

/** The ideas board couldn't load (F33): inline error with Retry, under the trip's header and tabs. */
export default function IdeasError({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <main className={`page ${styles.main}`}>
      <LoadError title="Couldn’t load ideas" retry={retry} error={error} />
    </main>
  );
}
