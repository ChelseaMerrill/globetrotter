"use client";

import { useOptimistic, useState, useTransition } from "react";
import { Icon } from "@/components/icon";
import { Sheet } from "@/components/overlays";
import { Alert } from "@/components/ui";
import type { CurrencyInfo } from "@/lib/currencies";
import { setHomeCurrency } from "./actions";
import styles from "./settings.module.css";

/** Home currency row; opens a sheet with every supported currency. */
export function CurrencyPicker({
  current,
  options,
}: {
  current: CurrencyInfo;
  options: CurrencyInfo[];
}) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [shown, setShown] = useOptimistic(current);

  function choose(next: CurrencyInfo) {
    setOpen(false);
    if (next.code === current.code) return;
    setError(null);
    startTransition(async () => {
      setShown(next);
      const result = await setHomeCurrency(next.code).catch(() => ({
        ok: false as const,
        error: "Couldn’t save. Check your connection and try again.",
      }));
      if (!result.ok) setError(result.error);
    });
  }

  return (
    <>
      <div className="card col">
        <button
          type="button"
          className={styles.row}
          onClick={() => setOpen(true)}
          aria-haspopup="dialog"
          aria-busy={pending || undefined}
        >
          <span className={styles.rowIcon}>
            <Icon name="wallet" />
          </span>
          <span className="col sp" style={{ gap: 2 }}>
            <strong style={{ fontSize: 15 }}>Home currency</strong>
            <span className="small muted">
              {shown.name} · {shown.code}
            </span>
          </span>
          <span className="small muted" aria-hidden="true">
            {shown.symbol}
          </span>
          <Icon name="chevronRight" />
        </button>
      </div>
      {error && <Alert title={error} />}

      <Sheet open={open} onClose={() => setOpen(false)} label="Home currency">
        <h2 className="h3" style={{ margin: "4px 4px 10px" }}>
          Home currency
        </h2>
        <div className={styles.options} role="group" aria-label="Currencies">
          {options.map((o) => {
            const selected = o.code === shown.code;
            return (
              <button
                key={o.code}
                type="button"
                aria-current={selected || undefined}
                className={styles.option}
                onClick={() => choose(o)}
              >
                <span className="col sp" style={{ gap: 0 }}>
                  <span>{o.name}</span>
                  <span className="small muted">{o.code}</span>
                </span>
                <span className="small muted" aria-hidden="true">
                  {o.symbol}
                </span>
                <span className={styles.check} aria-hidden="true">
                  {selected && <Icon name="check" size="s" />}
                </span>
              </button>
            );
          })}
        </div>
      </Sheet>
    </>
  );
}
