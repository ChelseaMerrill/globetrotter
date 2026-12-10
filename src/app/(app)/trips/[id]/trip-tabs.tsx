"use client";

import Link from "next/link";
import { useParams, useSelectedLayoutSegment } from "next/navigation";
import { Icon, type IconName } from "@/components/icon";
import styles from "./trip.module.css";

const sections: { segment: string | null; label: string; icon: IconName }[] = [
  { segment: null, label: "Itinerary", icon: "calendar" },
  { segment: "ideas", label: "Ideas", icon: "ideas" },
  { segment: "costs", label: "Costs", icon: "wallet" },
  { segment: "map", label: "Map", icon: "map" },
];

/** Trip sections: bottom tab bar on the phone (P-Itinerary), top tabs on laptop (L-Itinerary). */
export function TripTabs() {
  const { id } = useParams<{ id: string }>();
  const current = useSelectedLayoutSegment();
  return (
    <nav className={styles.tabs} aria-label="Trip sections">
      {sections.map((s) => {
        const on = s.segment === current;
        return (
          <Link
            key={s.label}
            href={s.segment ? `/trips/${id}/${s.segment}` : `/trips/${id}`}
            className={on ? styles.on : undefined}
            aria-current={on ? "page" : undefined}
          >
            <span className={styles.pill}>
              <Icon name={s.icon} />
            </span>
            {s.label}
          </Link>
        );
      })}
    </nav>
  );
}

/** Same bar before the URL is known (the tabs read it on the client). */
export function TripTabsPlaceholder() {
  return (
    <div className={styles.tabs} aria-hidden="true">
      {sections.map((s) => (
        <span key={s.label}>
          <span className={styles.pill}>
            <Icon name={s.icon} />
          </span>
          {s.label}
        </span>
      ))}
    </div>
  );
}
