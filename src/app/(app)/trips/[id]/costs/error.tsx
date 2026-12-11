"use client";

import { useParams, usePathname } from "next/navigation";
import { LoadError } from "@/components/load-error";
import styles from "../trip.module.css";
import { CostsSwitch } from "./costs-switch";

/** Costs or Balances couldn't load (S-Costs "Error"): the switch stays, with an inline Retry. */
export default function CostsError({ error, retry }: { error: unknown; retry: () => void }) {
  const { id } = useParams<{ id: string }>();
  const balances = usePathname().endsWith("/balances");
  return (
    <main className={`page ${styles.main}`}>
      <div className="col" style={{ gap: 12 }}>
        <CostsSwitch tripId={id} current={balances ? "balances" : "costs"} toSettle={0} />
        <LoadError
          title={balances ? "Couldn’t load balances" : "Couldn’t load costs"}
          retry={retry}
          error={error}
        />
      </div>
    </main>
  );
}
