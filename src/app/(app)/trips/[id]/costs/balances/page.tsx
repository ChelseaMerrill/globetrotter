import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui";
import { BalancesPanel } from "../balances-panel";
import { loadCosts } from "../costs-data";
import { CostsSwitch } from "../costs-switch";
import styles from "../../trip.module.css";

export const metadata: Metadata = { title: "Balances · Globetrotter" };

/** Balances (F22, F23): net balances, who owes whom, payments, settled. */
export default function BalancesPage({ params }: PageProps<"/trips/[id]/costs/balances">) {
  return (
    <main className={`page ${styles.main}`}>
      <Suspense
        fallback={
          <div className="col" style={{ gap: 10 }} aria-busy="true">
            <Skeleton width="100%" height={220} />
            <Skeleton width="100%" height={140} />
          </div>
        }
      >
        <Balances params={params} />
      </Suspense>
    </main>
  );
}

async function Balances({ params }: Pick<PageProps<"/trips/[id]/costs/balances">, "params">) {
  const { id } = await params;
  const d = await loadCosts(id);
  return (
    <>
      <CostsSwitch tripId={id} current="balances" toSettle={d.debts.length} />
      <BalancesPanel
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
    </>
  );
}
