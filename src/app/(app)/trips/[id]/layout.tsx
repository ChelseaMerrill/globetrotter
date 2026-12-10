import { Suspense } from "react";
import { Skeleton } from "@/components/ui";
import { AppHeader } from "../../app-header";
import { TripHeader } from "./trip-header";
import { TripTabs, TripTabsPlaceholder } from "./trip-tabs";
import styles from "./trip.module.css";

/** Trip shell (F7): header with cover, title, dates, places and people, then the four sections. */
export default function TripLayout({ children, params }: LayoutProps<"/trips/[id]">) {
  return (
    <>
      <AppHeader laptopOnly />
      <div className={styles.band}>
        <div className={styles.bandInner}>
          <Suspense fallback={<HeaderSkeleton />}>
            <TripHeader params={params} />
          </Suspense>
          <Suspense fallback={<TripTabsPlaceholder />}>
            <TripTabs />
          </Suspense>
        </div>
      </div>
      {children}
    </>
  );
}

function HeaderSkeleton() {
  return (
    <div className={styles.header} aria-hidden="true">
      <Skeleton width={44} height={44} />
      <div className="col sp" style={{ gap: 6 }}>
        <Skeleton width="70%" height={22} />
        <Skeleton width="45%" height={14} />
      </div>
    </div>
  );
}
