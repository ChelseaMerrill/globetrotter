import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Icon } from "@/components/icon";
import { Skeleton } from "@/components/ui";
import { requireOwner } from "@/lib/auth-guard";
import { NewTripForm } from "./new-trip-form";
import styles from "./new-trip.module.css";

export const metadata: Metadata = { title: "New trip · Globetrotter" };

async function Form() {
  await requireOwner();
  return <NewTripForm currentYear={new Date().getFullYear()} />;
}

/** New trip (F6, P-NewTrip). */
export default function NewTripPage() {
  return (
    <div className={styles.screen}>
      <header className="topbar">
        <Link className="iconbtn" href="/" aria-label="Close">
          <Icon name="close" />
        </Link>
        <h1 className="h3 sp" style={{ textAlign: "center", fontSize: 17 }}>
          New trip
        </h1>
        <span style={{ width: 44 }} />
      </header>
      <Suspense
        fallback={
          <div className="col" style={{ gap: 18, padding: "6px 16px" }}>
            <Skeleton width="100%" height={72} />
            <Skeleton width="100%" height={72} />
            <Skeleton width="100%" height={120} />
          </div>
        }
      >
        <Form />
      </Suspense>
    </div>
  );
}
