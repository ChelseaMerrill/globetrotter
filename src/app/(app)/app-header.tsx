import Link from "next/link";
import { Suspense } from "react";
import { Icon } from "@/components/icon";
import { getNavYears } from "@/data/years";
import { YearNav, YearNavSkeleton } from "./year-nav";
import styles from "./app-shell.module.css";

/** Loads years per request, so it streams in after the static header. */
async function Years() {
  const { years, currentYear } = await getNavYears();
  return <YearNav years={years} currentYear={currentYear} />;
}

/**
 * App header: brand, years, settings (F4).
 * Trips pass `laptopOnly`: on the phone the trip's own header replaces it (P-Itinerary).
 */
export function AppHeader({ laptopOnly = false }: { laptopOnly?: boolean }) {
  return (
    <header className={laptopOnly ? `${styles.header} ${styles.laptopOnly}` : styles.header}>
      <Link href="/" className={`disp ${styles.brand}`}>
        Globetrotter
      </Link>
      <div className={styles.nav}>
        <Suspense fallback={<YearNavSkeleton />}>
          <Years />
        </Suspense>
      </div>
      <Link href="/settings" className={`iconbtn ${styles.settings}`} aria-label="App settings">
        <Icon name="settings" />
      </Link>
    </header>
  );
}
