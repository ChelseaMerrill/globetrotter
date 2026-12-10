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

/** App shell for Home, year views and settings (F4). */
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <div className={styles.shell}>
      <header className={styles.header}>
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
      {children}
    </div>
  );
}
