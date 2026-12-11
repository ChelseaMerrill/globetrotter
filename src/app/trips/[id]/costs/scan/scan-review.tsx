"use client";

import { useId, useState } from "react";
import { Icon } from "@/components/icon";
import { Segmented } from "@/components/overlays";
import { Alert, Button } from "@/components/ui";
import { currencyOptions } from "@/lib/currencies";
import { formatMoney, parseMoney } from "@/lib/money/format";
import { blanks, totalsCheck, type ReceiptDraft } from "@/lib/receipt";
import { isIsoDate } from "@/lib/trips";
import { toText } from "./scan-shared";
import s from "./scan.module.css";

type Line = {
  key: number;
  name: string;
  quantity: string;
  price: string;
  travelerIds?: string[];
};

/** Step 2 (P-ScanReview, L-Receipt): every value editable, checked against the total. */
export function ScanReview({
  imageUrl,
  draft,
  onNext,
}: {
  imageUrl: string;
  draft: ReceiptDraft;
  onNext: (draft: ReceiptDraft) => Promise<string | null>;
}) {
  const uid = useId();
  const [merchant, setMerchant] = useState(draft.merchant);
  const [date, setDate] = useState(draft.date ?? "");
  const [currency, setCurrency] = useState(draft.currency);
  const c = currency;
  const [lines, setLines] = useState<Line[]>(() =>
    draft.lines.map((l, i) => ({
      key: i,
      name: l.name,
      quantity: String(l.quantity),
      price: toText(l.amount, draft.currency),
      travelerIds: l.travelerIds,
    })),
  );
  const [nextKey, setNextKey] = useState(draft.lines.length);
  const [totals, setTotals] = useState({
    subtotal: toText(draft.subtotal, draft.currency),
    tax: toText(draft.tax, draft.currency),
    tip: toText(draft.tip, draft.currency),
    total: toText(draft.total, draft.currency),
  });
  const [view, setView] = useState<"items" | "photo">("items");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const blankCount = blanks(draft).length;

  const money = (t: string) => (t.trim() ? parseMoney(t, c) : null);
  const current: ReceiptDraft = {
    merchant: merchant.trim(),
    date: isIsoDate(date) ? date : null,
    currency: c,
    lines: lines.map((l) => ({
      name: l.name.trim(),
      quantity: Math.max(1, Number.parseInt(l.quantity, 10) || 1),
      amount: money(l.price),
      ...(l.travelerIds ? { travelerIds: l.travelerIds } : {}),
    })),
    subtotal: money(totals.subtotal),
    tax: money(totals.tax),
    tip: money(totals.tip),
    total: money(totals.total),
  };
  const check = totalsCheck(current);
  const badNumber =
    lines.some((l) => l.price.trim() && money(l.price) === null) ||
    Object.values(totals).some((t) => t.trim() && money(t) === null);

  async function next() {
    setError(null);
    if (!current.lines.length) return setError("Add at least one line.");
    if (current.lines.some((l) => !l.name || l.amount === null) || current.total === null) {
      return setError("Fill in the highlighted fields first.");
    }
    if (badNumber) return setError("Check the amounts: numbers only.");
    setSaving(true);
    const problem = await onNext(current);
    if (problem) {
      setError(problem);
      setSaving(false);
    }
  }

  const setLine = (key: number, patch: Partial<Line>) =>
    setLines((ls) => ls.map((x) => (x.key === key ? { ...x, ...patch } : x)));
  const warn = (empty: boolean) => (empty ? "input sm warn" : "input sm");

  return (
    <div className={s.review}>
      <div className={s.segWrap}>
        <Segmented
          label="Show"
          value={view}
          onChange={setView}
          options={[
            { value: "items", label: "Items" },
            { value: "photo", label: "Photo" },
          ]}
        />
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element -- private, auth-checked file */}
      <img src={imageUrl} alt="Receipt photo" className={s.photo} data-shown={view === "photo"} />

      <div className={s.reviewMain} data-hidden={view === "photo"}>
        {blankCount > 0 && (
          <div className="note-warn" role="status">
            <Icon name="warning" size="s" />
            {blankCount === 1
              ? "1 field couldn’t be read — it’s highlighted"
              : `${blankCount} fields couldn’t be read — they’re highlighted`}
          </div>
        )}

        <div className={s.meta}>
          <div className={`field ${s.metaWide}`}>
            <label htmlFor={`${uid}m`}>Merchant</label>
            <input
              id={`${uid}m`}
              className="input sm"
              value={merchant}
              maxLength={120}
              onChange={(e) => setMerchant(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor={`${uid}d`}>Date</label>
            <input
              id={`${uid}d`}
              type="date"
              className="input sm num"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor={`${uid}c`}>Currency</label>
            <select
              id={`${uid}c`}
              className="input sm"
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
            >
              {currencyOptions().map((o) => (
                <option key={o.code} value={o.code}>
                  {o.code}
                </option>
              ))}
            </select>
          </div>
        </div>

        <ul className={s.lines} aria-label="Line items">
          {lines.map((l, i) => (
            <li key={l.key} className="row" style={{ gap: 6 }}>
              <input
                className={`${warn(!l.name.trim())} ${s.lineName}`}
                aria-label={`Item ${i + 1} name`}
                placeholder="Item name"
                value={l.name}
                onChange={(e) => setLine(l.key, { name: e.target.value })}
              />
              <input
                className={`input sm num ${s.qty}`}
                aria-label={`Item ${i + 1} quantity`}
                inputMode="numeric"
                value={l.quantity}
                onChange={(e) => setLine(l.key, { quantity: e.target.value })}
              />
              <input
                className={`${warn(!l.price.trim())} num ${s.price}`}
                aria-label={`Item ${i + 1} price`}
                inputMode="decimal"
                placeholder={toText(0, c)}
                value={l.price}
                onChange={(e) => setLine(l.key, { price: e.target.value })}
              />
              <button
                type="button"
                className="iconbtn"
                aria-label={`Delete ${l.name.trim() || `item ${i + 1}`}`}
                onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))}
              >
                <Icon name="trash" size="s" />
              </button>
            </li>
          ))}
        </ul>
        <Button
          variant="ghost"
          small
          icon="plus"
          className={s.addLine}
          onClick={() => {
            setLines((ls) => [...ls, { key: nextKey, name: "", quantity: "1", price: "" }]);
            setNextKey((k) => k + 1);
          }}
        >
          Add line
        </Button>

        <div className={`card col ${s.totals}`}>
          {(
            [
              ["subtotal", "Subtotal"],
              ["tax", "Tax"],
              ["tip", "Tip / service"],
              ["total", "Total"],
            ] as const
          ).map(([k, label]) => (
            <div key={k} className="row">
              <label
                className={`sp ${k === "total" ? s.totalLabel : "muted"}`}
                htmlFor={`${uid}${k}`}
              >
                {label}
              </label>
              <input
                id={`${uid}${k}`}
                className={`${warn(k === "total" && !totals.total.trim())} num ${s.price}`}
                inputMode="decimal"
                placeholder={k === "total" ? toText(0, c) : "—"}
                value={totals[k]}
                onChange={(e) => setTotals((t) => ({ ...t, [k]: e.target.value }))}
              />
            </div>
          ))}
        </div>
        {badNumber ? null : !check.ok ? (
          <div className="alert" role="alert">
            <Icon name="warning" />
            <div className="col sp" style={{ gap: 2 }}>
              <strong style={{ fontSize: 14.5 }}>
                Off by {formatMoney(Math.abs(check.off), c)}
              </strong>
              <span className="small">{check.message} A line may be missing.</span>
            </div>
          </div>
        ) : current.total !== null ? (
          <div className="note-ok" role="status">
            <Icon name="check" size="s" />
            Items, tax and tip add up to the total
          </div>
        ) : null}
        {error && <Alert title={error} />}
      </div>

      <div className={s.footer}>
        <Button block disabled={saving} onClick={() => void next()}>
          {saving ? "Saving…" : check.ok ? "Next: who had what" : "Next anyway: who had what"}
        </Button>
      </div>
    </div>
  );
}
