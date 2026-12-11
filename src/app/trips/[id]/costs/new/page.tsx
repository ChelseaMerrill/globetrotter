import type { Metadata } from "next";
import { Suspense } from "react";
import { CostScreen } from "../cost-screen";
import { FormSkeleton } from "../form-skeleton";
import styles from "../cost-form.module.css";

export const metadata: Metadata = { title: "Add cost · Globetrotter" };

/**
 * Add cost (F19). `?item=` links it to an itinerary item and uses that item's
 * date; `?draft=` starts from a reviewed receipt scan (F24).
 */
export default function NewCostPage({ params, searchParams }: PageProps<"/trips/[id]/costs/new">) {
  return (
    <div className={styles.screen}>
      <Suspense fallback={<FormSkeleton />}>
        <Screen params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Screen({ params, searchParams }: PageProps<"/trips/[id]/costs/new">) {
  const [{ id }, { item, draft }] = await Promise.all([params, searchParams]);
  return (
    <CostScreen
      tripId={id}
      itemId={typeof item === "string" ? item : undefined}
      draftId={typeof draft === "string" ? draft : undefined}
    />
  );
}
