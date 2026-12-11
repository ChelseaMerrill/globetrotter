"use client";

import { useEffect, useId, useState, useTransition } from "react";
import { Icon } from "@/components/icon";
import { Alert, Avatar, Button } from "@/components/ui";
import { saveScanCost } from "@/app/trips/scan-actions";
import { previewConversion } from "@/data/fx-actions";
import { costCategories, type CostCategory } from "@/lib/categories";
import type { CostErrors } from "@/lib/costs";
import { formatMoney } from "@/lib/money/format";
import { splitReceipt, type ReceiptDraft } from "@/lib/receipt";
import { toText, type ScanTraveler } from "./scan-shared";
import s from "./scan.module.css";

/** Step 4 (P-ScanSummary): each person's items + share of tax and tip, then save. */
export function ScanSummary({
  tripId,
  draftId,
  draft,
  travelers,
  homeCurrency,
  defaultDate,
}: {
  tripId: string;
  draftId: string;
  draft: ReceiptDraft;
  travelers: ScanTraveler[];
  homeCurrency: string;
  defaultDate: string;
}) {
  const uid = useId();
  const c = draft.currency;
  const r = splitReceipt(
    draft,
    travelers.map((t) => t.id),
  );
  const me = travelers.find((t) => t.isMe) ?? travelers[0];
  const [paidBy, setPaidBy] = useState(me.id);
  const [category, setCategory] = useState<CostCategory>("food");
  const [description, setDescription] = useState(draft.merchant);
  const [date, setDate] = useState(draft.date ?? defaultDate);
  const [errors, setErrors] = useState<CostErrors & { form?: string }>({});
  const [pending, startTransition] = useTransition();
  const plain = (m: number) => toText(m, c);

  // "€187.40 → saved as $203.33" when the receipt is in another currency.
  const wanted = c !== homeCurrency ? `${r.total}|${date}` : null;
  const [fetched, setFetched] = useState<{ key: string; text: string } | null>(null);
  useEffect(() => {
    if (!wanted) return;
    let live = true;
    previewConversion({ amount: plain(r.total), currency: c, date })
      .catch(() => null)
      .then((p) => {
        if (live) {
          setFetched({
            key: wanted,
            text: p?.ok ? formatMoney(p.conversion.amountHome, homeCurrency) : "",
          });
        }
      });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed by `wanted`
  }, [wanted]);
  const converted = wanted && fetched?.key === wanted ? fetched.text : null;

  function save() {
    setErrors({});
    startTransition(async () => {
      const res = await saveScanCost(tripId, draftId, {
        draft,
        paidBy,
        category,
        description,
        date,
      });
      if (res) setErrors({ ...(res.errors ?? {}), form: res.error });
    });
  }

  const payer = travelers.find((t) => t.id === paidBy)!;
  const cat = costCategories[category];
  return (
    <div className={s.summary}>
      <div className={`card ${s.splitCard}`}>
        <table className={s.splitTable}>
          <caption className="sr-only">Who pays what</caption>
          <thead>
            <tr className="tiny muted">
              <th scope="col">Person</th>
              <th scope="col">Items</th>
              <th scope="col">Tax+tip</th>
              <th scope="col">Total</th>
            </tr>
          </thead>
          <tbody>
            {r.split.map((p) => {
              const t = travelers.find((x) => x.id === p.travelerId)!;
              return (
                <tr key={p.travelerId}>
                  <th scope="row">
                    <span className="row" style={{ gap: 8 }}>
                      <Avatar person={t} />
                      {t.name}
                    </span>
                  </th>
                  <td className="num small">{plain(p.items)}</td>
                  <td className="num small muted">
                    {p.extras >= 0 ? "+" : "−"}
                    {plain(Math.abs(p.extras))}
                  </td>
                  <td className="money">{formatMoney(p.total, c)}</td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">Total</th>
              <td className="num small">{plain(r.itemsTotal)}</td>
              <td className="num small">
                {r.extrasTotal >= 0 ? "+" : "−"}
                {plain(Math.abs(r.extrasTotal))}
              </td>
              <td className="money">{formatMoney(r.total, c)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      {r.extrasTotal !== 0 && (
        <p className="tiny muted" style={{ margin: "0 4px" }}>
          Tax and tip are shared in proportion to what each person ordered (
          {(r.rate * 100).toFixed(1).replace(/\.0$/, "")}% on top).
        </p>
      )}

      <div className={`card col ${s.details}`}>
        <div className={s.detail}>
          <span className="sp muted">Paid by</span>
          <label className={`pchip on ${s.pick}`}>
            <Avatar person={payer} />
            {payer.name}
            <Icon name="chevronDown" size="s" />
            <select aria-label="Paid by" value={paidBy} onChange={(e) => setPaidBy(e.target.value)}>
              {travelers.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className={s.detail}>
          <span className="sp muted">Category</span>
          <label className={`stamp c-${cat.tone} ${s.pick}`}>
            <Icon name={cat.icon} size="s" />
            {cat.label}
            <Icon name="chevronDown" size="s" />
            <select
              aria-label="Category"
              value={category}
              onChange={(e) => setCategory(e.target.value as CostCategory)}
            >
              {Object.entries(costCategories).map(([k, v]) => (
                <option key={k} value={k}>
                  {v.label}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className={s.detail}>
          <label className="sp muted" htmlFor={`${uid}desc`}>
            Description
          </label>
          <input
            id={`${uid}desc`}
            className={`input sm ${errors.description ? "warn" : ""} ${s.detailInput} ${s.descInput}`}
            value={description}
            maxLength={120}
            placeholder="Dinner at …"
            aria-invalid={!!errors.description}
            aria-describedby={errors.description ? `${uid}desc-err` : undefined}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>
        {errors.description && (
          <p id={`${uid}desc-err`} className={s.fieldError}>
            {errors.description}
          </p>
        )}
        <div className={s.detail}>
          <label className="sp muted" htmlFor={`${uid}date`}>
            Date
          </label>
          <input
            id={`${uid}date`}
            type="date"
            className={`input sm num ${s.detailInput}`}
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </div>
        <div className={s.detail} style={{ borderBottom: 0 }}>
          <span className="sp muted">Amount</span>
          <strong className="num">
            {formatMoney(r.total, c)}
            {wanted && (converted ? ` → saved as ${converted}` : converted === "" ? "" : " → …")}
          </strong>
        </div>
      </div>
      <p className="row small muted" style={{ gap: 6, margin: 0 }}>
        <Icon name="receipt" size="s" />
        Receipt photo will be kept with this cost
      </p>
      {(errors.form || errors.date || errors.paidBy || errors.category) && (
        <Alert title={errors.form ?? errors.date ?? errors.paidBy ?? errors.category ?? ""} />
      )}

      <div className={s.footer}>
        <Button block icon="check" disabled={pending} onClick={save}>
          {pending ? "Saving…" : "Save cost · update balances"}
        </Button>
      </div>
    </div>
  );
}
