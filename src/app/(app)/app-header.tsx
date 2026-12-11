import Link from "next/link";
import { Suspense } from "react";
import { Icon } from "@/components/icon";
import { OfflineReady } from "@/components/offline";
import { getNavYears } from "@/data/years";
import { YearNav, YearNavSkeleton } from "./year-nav";
import styles from "./app-shell.module.css";

/** Loads years per request, so it streams in after the static header. */
async function Years() {
  const { years, currentYear } = await getNavYears();
  return <YearNav years={years} currentYear={currentYear} />;
}

/**
 * App header: brand, years, settings (F4), and on laptop whether trips are saved offline (F30).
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
      <div className={styles.settings}>
        <OfflineReady className={styles.laptopOnly} />
        <Link href="/settings" className="iconbtn" aria-label="App settings">
          <Icon name="settings" />
        </Link>
      </div>
    </header>
  );
}
