"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useActionState, useEffect, useRef, useState } from "react";
import { Icon } from "@/components/icon";
import { NEEDS_CONNECTION, useOnline } from "@/components/offline";
import { Dialog } from "@/components/overlays";
import { Button, Field, TextInput } from "@/components/ui";
import { addYear, type AddYearState } from "./actions";
import styles from "./app-shell.module.css";

/**
 * Home, one tab per year, then + (F4). On the phone the row scrolls
 * sideways and starts on the current page's tab (or the current year).
 */
export function YearNav({ years, currentYear }: { years: number[]; currentYear: number }) {
  const pathname = usePathname();
  const listRef = useRef<HTMLUListElement>(null);
  const [adding, setAdding] = useState(false);
  const online = useOnline();
  const activeYear = pathname.match(/^\/year\/(\d{4})/)?.[1];

  useEffect(() => {
    const list = listRef.current;
    const target =
      list?.querySelector<HTMLElement>('[aria-current="page"]') ??
      list?.querySelector<HTMLElement>(`[data-year="${currentYear}"]`);
    if (!list || !target) return;
    // Scroll only the bar (not the page) so the active tab is in view.
    list.scrollLeft = target.offsetLeft - list.offsetLeft - 16;
  }, [pathname, currentYear]);

  return (
    <nav aria-label="Years">
      <ul ref={listRef} className={styles.tabs}>
        <li>
          <Link
            href="/"
            className={`ynav ${pathname === "/" ? "on" : ""}`}
            aria-current={pathname === "/" ? "page" : undefined}
          >
            <Icon name="home" size="s" />
            Home
          </Link>
        </li>
        {years.map((y) => {
          const on = activeYear === String(y);
          return (
            <li key={y}>
              <Link
                href={`/year/${y}`}
                data-year={y}
                className={`ynav ${on ? "on" : ""}`}
                aria-current={on ? "page" : undefined}
              >
                {y}
              </Link>
            </li>
          );
        })}
        <li>
          <button
            type="button"
            className="ynav add"
            aria-label={online ? "Add year" : `Add year · ${NEEDS_CONNECTION}`}
            disabled={!online}
            data-offline={online ? undefined : ""}
            onClick={() => setAdding(true)}
          >
            <Icon name="plus" size="s" />
          </button>
        </li>
      </ul>
      <AddYearDialog
        open={adding}
        onClose={() => setAdding(false)}
        suggestion={(years.at(-1) ?? currentYear) + 1}
      />
    </nav>
  );
}

function AddYearDialog({
  open,
  onClose,
  suggestion,
}: {
  open: boolean;
  onClose: () => void;
  suggestion: number;
}) {
  const [state, action, pending] = useActionState<AddYearState, FormData>(addYear, {});
  return (
    <Dialog open={open} onClose={onClose} title="Add a year">
      <p className="muted small" style={{ margin: 0 }}>
        The year gets its own tab, ready for trips.
      </p>
      <form action={action} className="col" style={{ gap: 12 }}>
        <Field id="add-year" label="Year">
          <TextInput
            id="add-year"
            name="year"
            inputMode="numeric"
            autoComplete="off"
            defaultValue={suggestion}
            required
            pattern="\d{4}"
            state={state.error ? "error" : undefined}
            aria-describedby={state.error ? "add-year-error" : undefined}
            aria-invalid={state.error ? true : undefined}
          />
        </Field>
        {state.error && (
          <p
            id="add-year-error"
            className="small"
            role="alert"
            style={{ margin: 0, color: "var(--err)" }}
          >
            {state.error}
          </p>
        )}
        <div className="row" style={{ justifyContent: "flex-end" }}>
          <Button variant="ghost" small onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" small icon="plus" disabled={pending}>
            Add year
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

export function YearNavSkeleton() {
  return (
    <div className={styles.tabs} aria-hidden="true">
      {[96, 72, 72, 44].map((w, i) => (
        <span key={i} className="sk" style={{ width: w, height: 44, borderRadius: 22 }} />
      ))}
    </div>
  );
}
