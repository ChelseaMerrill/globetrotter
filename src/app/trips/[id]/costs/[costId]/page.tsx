import type { Metadata } from "next";
import { Suspense } from "react";
import { CostScreen } from "../cost-screen";
import { FormSkeleton } from "../form-skeleton";
import styles from "../cost-form.module.css";

export const metadata: Metadata = { title: "Edit cost · Globetrotter" };

/** Edit cost (F19): the Add cost form, filled in, with Delete. */
export default function EditCostPage({ params }: PageProps<"/trips/[id]/costs/[costId]">) {
  return (
    <div className={styles.screen}>
      <Suspense fallback={<FormSkeleton />}>
        <Screen params={params} />
      </Suspense>
    </div>
  );
}

async function Screen({ params }: { params: PageProps<"/trips/[id]/costs/[costId]">["params"] }) {
  const { id, costId } = await params;
  return <CostScreen tripId={id} costId={costId} />;
}
