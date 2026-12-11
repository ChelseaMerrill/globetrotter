import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Icon } from "@/components/icon";
import { ButtonLink, Skeleton } from "@/components/ui";
import { listCosts } from "@/data/costs";
import { getTrip } from "@/data/trips";
import { getHomeCurrency } from "@/data/settings";
import { SavedToast } from "./saved-toast";
import styles from "../trip.module.css";
import { CostsView } from "./costs-view";

/**
 * Costs (F17, F19, F20): trip total, totals by category and person, and
 * every cost, filterable. Balances arrive with #21.
 */
export default function CostsPage({ params, searchParams }: PageProps<"/trips/[id]/costs">) {
  return (
    <main className={`page ${styles.main}`}>
      <Suspense
        fallback={
          <div className="col" style={{ gap: 10 }} aria-busy="true">
            <Skeleton width="100%" height={180} />
            <Skeleton width="100%" height={96} />
            <Skeleton width="100%" height={96} />
          </div>
        }
      >
        <Costs params={params} />
      </Suspense>
      <Suspense>
        <Toast searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

const messages = {
  added: "Cost saved",
  updated: "Changes saved",
  deleted: "Cost deleted",
} as const;

async function Toast({ searchParams }: Pick<PageProps<"/trips/[id]/costs">, "searchParams">) {
  const { saved, n } = await searchParams;
  const message =
    typeof saved === "string" && saved in messages
      ? messages[saved as keyof typeof messages]
      : null;
  // Keyed per save: this page stays mounted between visits.
  return message ? <SavedToast key={String(n)} message={message} /> : null;
}

async function Costs({ params }: Pick<PageProps<"/trips/[id]/costs">, "params">) {
  const { id } = await params;
  const trip = await getTrip(id);
  if (!trip) notFound();
  const [costs, currency] = await Promise.all([listCosts(id), getHomeCurrency()]);

  if (!costs.length) {
    return (
      <div className={styles.placeholder}>
        <div className={styles.badge}>
          <Icon name="wallet" size="xl" />
        </div>
        <h2 className="h2">No costs yet</h2>
        <p className="muted" style={{ margin: 0, maxWidth: 300 }}>
          Log what you spend as you go. Splits and balances work themselves out.
        </p>
        <div style={{ marginTop: 6 }}>
          <ButtonLink href={`/trips/${id}/costs/new`} icon="plus">
            Add a cost
          </ButtonLink>
        </div>
      </div>
    );
  }

  return (
    <CostsView
      tripId={id}
      currency={currency}
      costs={costs}
      travelers={trip.travelers.map((t) => ({
        id: t.id,
        name: t.name,
        isMe: t.isMe,
        colorIndex: t.colorIndex,
      }))}
    />
  );
}
