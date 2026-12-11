import { Suspense } from "react";
import { Icon } from "@/components/icon";
import { OnlineButtonLink } from "@/components/offline";
import { Skeleton } from "@/components/ui";
import { SavedToast } from "./saved-toast";
import styles from "../trip.module.css";
import { BalancesPanel } from "./balances-panel";
import { loadCosts } from "./costs-data";
import { CostsSwitch } from "./costs-switch";
import { CostsView } from "./costs-view";

/**
 * Costs (F17, F19, F20): trip total, totals by category and person, and
 * every cost, filterable; Balances beside them on laptop (#21).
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
  const d = await loadCosts(id);
  const empty = !d.costs.length && !d.payments.length;

  return (
    <>
      <CostsSwitch tripId={id} current="costs" toSettle={d.debts.length} />
      {empty ? (
        <div className={styles.placeholder}>
          <div className={styles.badge}>
            <Icon name="wallet" size="xl" />
          </div>
          <h2 className="h2">No costs yet</h2>
          <p className="muted" style={{ margin: 0, maxWidth: 300 }}>
            Log what you spend as you go — or snap a receipt and split it item by item.
          </p>
          <div className="col" style={{ marginTop: 6, gap: 10 }}>
            <OnlineButtonLink href={`/trips/${id}/costs/new`} icon="plus">
              Add a cost
            </OnlineButtonLink>
            <OnlineButtonLink href={`/trips/${id}/costs/scan`} variant="sec" icon="camera">
              Scan a receipt
            </OnlineButtonLink>
          </div>
        </div>
      ) : (
        <CostsView
          tripId={id}
          currency={d.currency}
          costs={d.costs}
          travelers={d.travelers}
          aside={
            <BalancesPanel
              compact
              tripId={id}
              travelers={d.travelers}
              currency={d.currency}
              balances={d.balances}
              debts={d.debts}
              settled={d.settled}
              payments={d.payments}
              place={d.place}
              today={d.today}
            />
          }
        />
      )}
    </>
  );
}
