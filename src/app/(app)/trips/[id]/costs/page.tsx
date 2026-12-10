import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Icon } from "@/components/icon";
import { ButtonLink, Skeleton, Stamp } from "@/components/ui";
import { listCosts } from "@/data/costs";
import { getTrip } from "@/data/trips";
import { formatMoney } from "@/lib/money/format";
import { SavedToast } from "./saved-toast";
import styles from "../trip.module.css";
import c from "./costs.module.css";

const shortDate = new Intl.DateTimeFormat("en-US", {
  weekday: "short",
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

/**
 * Costs (F19): add, open and edit costs. The table with totals and filters
 * arrives with #20, balances with #21.
 */
export default function CostsPage({ params, searchParams }: PageProps<"/trips/[id]/costs">) {
  return (
    <main className={`page ${styles.main}`}>
      <Suspense fallback={<Skeleton width="100%" height={180} />}>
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
  const costs = await listCosts(id);
  const add = (
    <ButtonLink href={`/trips/${id}/costs/new`} icon="plus">
      Add cost
    </ButtonLink>
  );

  if (!costs.length) {
    return (
      <div className={styles.placeholder}>
        <div className={styles.badge}>
          <Icon name="wallet" size="xl" />
        </div>
        <h2 className="h2">No costs yet</h2>
        <p className="muted" style={{ margin: 0, maxWidth: 300 }}>
          Add what you spend as you go. Splits and balances work themselves out.
        </p>
        <div style={{ marginTop: 6 }}>{add}</div>
      </div>
    );
  }

  return (
    <>
      <div className="row" style={{ gap: 12 }}>
        <h2 className="h2 sp">
          {costs.length} {costs.length === 1 ? "cost" : "costs"}
        </h2>
        {add}
      </div>
      <ul className={`card ${c.list}`} aria-label="Costs">
        {costs.map((cost) => (
          <li key={cost.id}>
            <Link href={`/trips/${id}/costs/${cost.id}`} className={c.row}>
              <Stamp kind="cost" category={cost.category} />
              <span className="col sp" style={{ minWidth: 0 }}>
                <strong className={c.desc}>{cost.description}</strong>
                <span className="small muted">
                  {shortDate.format(new Date(`${cost.date}T00:00:00Z`))} · paid by {cost.paidBy}
                  {cost.hasReceipt ? " · receipt" : ""}
                </span>
              </span>
              <strong className="money">{formatMoney(cost.amountHome, cost.homeCurrency)}</strong>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
