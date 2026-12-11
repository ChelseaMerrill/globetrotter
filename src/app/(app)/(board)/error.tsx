"use client";

import { Icon } from "@/components/icon";
import { LoadError } from "@/components/load-error";
import { OnlineLink } from "@/components/offline";
import { Bone } from "./skeletons";
import styles from "../home.module.css";

/** S-Entry · Home error: inline alert with Retry, under the header and year tabs. */
export default function HomeError({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <main className={`page ${styles.home}`}>
      <h1 className="sr-only">Home</h1>
      <LoadError title="Couldn’t load your trips" retry={retry} error={error} />
      <Bone width="100%" height={200} radius={22} light />
      <OnlineLink href="/trips/new" className={`fab nobar ${styles.fab}`}>
        <Icon name="plus" />
        New trip
      </OnlineLink>
    </main>
  );
}
