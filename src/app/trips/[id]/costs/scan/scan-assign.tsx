"use client";

import Link from "next/link";
import { useState } from "react";
import { Icon } from "@/components/icon";
import { Alert, Avatar, Button } from "@/components/ui";
import { formatMoney } from "@/lib/money/format";
import { equalSplit } from "@/lib/money/splits";
import { splitReceipt, type ReceiptDraft } from "@/lib/receipt";
import type { ScanTraveler } from "./scan-shared";
import s from "./scan.module.css";

/** Step 3 (P-ScanAssign): tap the people who had each line. */
export function ScanAssign({
  draft,
  travelers,
  otherSplitHref,
  onNext,
}: {
  draft: ReceiptDraft;
  travelers: ScanTraveler[];
  /** Add cost, prefilled from this scan, for splitting it another way. */
  otherSplitHref: (draft: ReceiptDraft) => Promise<string | null>;
  onNext: (draft: ReceiptDraft) => Promise<string | null>;
}) {
  const order = travelers.map((t) => t.id);
  const [assigned, setAssigned] = useState<string[][]>(() =>
    draft.lines.map((l) => order.filter((id) => l.travelerIds?.includes(id))),
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const c = draft.currency;
  const current: ReceiptDraft = {
    ...draft,
    lines: draft.lines.map((l, i) => ({ ...l, travelerIds: assigned[i] })),
  };
  const r = splitReceipt(current, order);
  const left = r.unassigned.reduce((a, i) => a + (draft.lines[i].amount ?? 0), 0);

  const toggle = (line: number, id: string) =>
    setAssigned((all) =>
      all.map((ids, i) =>
        i !== line
          ? ids
          : ids.includes(id)
            ? ids.filter((x) => x !== id)
            : order.filter((x) => x === id || ids.includes(x)),
      ),
    );

  async function go(action: (d: ReceiptDraft) => Promise<string | null>, needsAll: boolean) {
    setError(null);
    if (needsAll && r.unassigned.length) return setError("Assign every item first.");
    setSaving(true);
    const problem = await action(current);
    if (problem) {
      setError(problem);
      setSaving(false);
    }
  }

  return (
    <div className={s.assign}>
      <ul className={s.running} aria-label="Running totals">
        {travelers.map((t) => (
          <li key={t.id}>
            <Avatar person={t} />
            <span className="tiny num" style={{ fontWeight: 600 }}>
              <span className="sr-only">{t.name}: </span>
              {formatMoney(r.split.find((p) => p.travelerId === t.id)?.items ?? 0, c)}
            </span>
          </li>
        ))}
      </ul>

      <ul className={s.assignList} aria-label="Items">
        {draft.lines.map((l, i) => {
          const who = assigned[i];
          const each = who.length > 1 ? equalSplit(l.amount ?? 0, who)[who.length - 1].amount : 0;
          const label = l.quantity > 1 ? `${l.name} ×${l.quantity}` : l.name;
          return (
            <li key={i} className={`card col ${s.assignCard}`} data-open={who.length === 0}>
              <div className="row">
                <strong className="sp" style={{ fontSize: 14.5 }}>
                  {label}
                </strong>
                <span className="money">{formatMoney(l.amount ?? 0, c)}</span>
              </div>
              <div className="row" style={{ gap: 6 }} role="group" aria-label={`Who had ${l.name}`}>
                {travelers.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    className={s.who}
                    aria-pressed={who.includes(t.id)}
                    aria-label={t.name}
                    onClick={() => toggle(i, t.id)}
                  >
                    <Avatar person={t} />
                  </button>
                ))}
                <span className="sp" />
                <span className="tiny muted num">
                  {who.length === 0 ? (
                    <span className={s.notAssigned}>Not assigned</span>
                  ) : who.length > 1 ? (
                    `${formatMoney(each, c)} each`
                  ) : null}
                </span>
              </div>
            </li>
          );
        })}
      </ul>

      <div className={`${s.footer} col`} style={{ gap: 10 }}>
        {r.unassigned.length > 0 && (
          <div className="note-warn" style={{ justifyContent: "space-between" }} role="status">
            <span>
              {r.unassigned.length === 1 ? "1 item left" : `${r.unassigned.length} items left`} ·{" "}
              {formatMoney(left, c)}
            </span>
            <Button
              variant="sec"
              small
              icon="people"
              onClick={() =>
                setAssigned((all) => all.map((ids) => (ids.length ? ids : [...order])))
              }
            >
              Assign to everyone
            </Button>
          </div>
        )}
        {error && <Alert title={error} />}
        <Button block disabled={saving} onClick={() => void go(onNext, true)}>
          Review split
        </Button>
        <Link
          href="#"
          className={`small ${s.otherSplit}`}
          onClick={(e) => {
            e.preventDefault();
            void go(otherSplitHref, false);
          }}
        >
          <Icon name="edit" size="s" />
          Split it another way instead
        </Link>
      </div>
    </div>
  );
}
