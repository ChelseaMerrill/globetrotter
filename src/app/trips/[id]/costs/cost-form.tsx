"use client";

import { useActionState, useEffect, useId, useState } from "react";
import { Icon } from "@/components/icon";
import { SaveButton, OnlineLink } from "@/components/offline";
import { ConfirmDialog, Segmented } from "@/components/overlays";
import { Alert, Avatar, Button, PersonChip, TextInput } from "@/components/ui";
import { deleteCost, saveCost, type CostState } from "@/app/trips/cost-actions";
import { previewConversion } from "@/data/fx-actions";
import { costCategories, type CostCategory } from "@/lib/categories";
import { MAX_DESCRIPTION, MAX_SHARES, type SplitMethod } from "@/lib/costs";
import { currencyInfo, currencyOptions, type CurrencyCode } from "@/lib/currencies";
import { convertMinor, minorDigits } from "@/lib/money/convert";
import { formatMoney, parseMoney } from "@/lib/money/format";
import { equalSplit, sharesSplit } from "@/lib/money/splits";
import { shrinkImage } from "@/lib/shrink-image";
import styles from "./cost-form.module.css";

export type FormTraveler = { id: string; name: string; isMe: boolean; colorIndex: number };
export type FormItem = { id: string; title: string; startDate: string };
/** A reviewed receipt scan (F24) starting a new cost. */
export type FormScan = {
  draftId: string;
  description: string;
  currency: string;
  amount: number;
  date: string | null;
  receiptUrl: string;
};
export type FormCost = {
  id: string;
  description: string;
  date: string;
  category: CostCategory;
  currency: string;
  amountOrig: number;
  paidBy: string;
  method: SplitMethod;
  itemId: string | null;
  receiptUrl: string | null;
  shares: { travelerId: string; amountOrig: number; shares: number | null }[];
};

const utc = (iso: string) => new Date(`${iso}T00:00:00Z`);
const shortDate = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

/** Minor units → the plain text a person would type ("86.67", "1000"). */
const toText = (minor: number, currency: string) =>
  (minor / 10 ** minorDigits(currency)).toFixed(minorDigits(currency));

type Preview =
  | { state: "idle" }
  | { state: "loading" }
  | { state: "ok"; rate: string; rateDate: string; kind: string; amountHome: number }
  | { state: "error"; message: string };

/** Add / edit cost (P-AddCost, F19, F21). */
export function CostForm({
  tripId,
  travelers,
  items,
  homeCurrency,
  defaultCurrency,
  defaultDate,
  defaultItemId,
  cost,
  scan = null,
}: {
  tripId: string;
  travelers: FormTraveler[];
  items: FormItem[];
  homeCurrency: string;
  defaultCurrency: string;
  defaultDate: string;
  defaultItemId: string | null;
  cost: FormCost | null;
  scan?: FormScan | null;
}) {
  const [state, action, pending] = useActionState(
    saveCost.bind(null, tripId, cost?.id ?? null),
    {} as CostState,
  );
  const errors = state.errors ?? {};
  // Unique ids: a hidden Add cost page can stay mounted next to Edit cost.
  const uid = useId();
  const fid = (k: string) => `${uid}${k}`;
  const me = travelers.find((t) => t.isMe) ?? travelers[0];

  const [description, setDescription] = useState(cost?.description ?? scan?.description ?? "");
  const [currency, setCurrency] = useState(cost?.currency ?? scan?.currency ?? defaultCurrency);
  const [amount, setAmount] = useState(
    cost ? toText(cost.amountOrig, cost.currency) : scan ? toText(scan.amount, scan.currency) : "",
  );
  const [date, setDate] = useState(cost?.date ?? scan?.date ?? defaultDate);
  const [category, setCategory] = useState<CostCategory | null>(cost?.category ?? null);
  const [paidBy, setPaidBy] = useState(cost?.paidBy ?? me.id);
  const [forIds, setForIds] = useState<string[]>(
    cost ? cost.shares.map((s) => s.travelerId) : travelers.map((t) => t.id),
  );
  const [method, setMethod] = useState<SplitMethod>(cost?.method ?? "equal");
  const [exact, setExact] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      (cost?.method === "exact" ? cost.shares : []).map((s) => [
        s.travelerId,
        toText(s.amountOrig, cost!.currency),
      ]),
    ),
  );
  const [shares, setShares] = useState<Record<string, number>>(() =>
    Object.fromEntries((cost?.shares ?? []).map((s) => [s.travelerId, s.shares ?? 1])),
  );
  const [itemId, setItemId] = useState(cost?.itemId ?? defaultItemId ?? "");
  const [receipt, setReceipt] = useState<{ file: File; url: string } | null>(null);
  const [receiptError, setReceiptError] = useState<string | null>(null);
  const [removeReceipt, setRemoveReceipt] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const minor = parseMoney(amount, currency);
  const foreign = currency !== homeCurrency;
  const people = travelers.filter((t) => forIds.includes(t.id));

  // Live "≈ $282.10 at Jun 15 rate" while typing a foreign amount (F18).
  // Results are kept with the input they were for; anything else is still loading.
  const wanted = foreign && minor ? `${amount}|${currency}|${date}` : null;
  const [fetched, setFetched] = useState<{ key: string; preview: Preview } | null>(null);
  const preview: Preview = !wanted
    ? { state: "idle" }
    : fetched?.key === wanted
      ? fetched.preview
      : { state: "loading" };
  useEffect(() => {
    if (!wanted) return;
    let live = true;
    const t = setTimeout(async () => {
      const r = await previewConversion({ amount, currency, date }).catch(() => null);
      if (!live) return;
      setFetched({
        key: wanted,
        preview: !r
          ? { state: "error", message: "Couldn’t reach the exchange rates." }
          : !r.ok
            ? { state: "error", message: r.error }
            : { state: "ok", ...r.conversion },
      });
    }, 350);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [wanted, amount, currency, date]);

  const toHome = (m: number) =>
    !foreign
      ? m
      : preview.state === "ok"
        ? convertMinor(m, currency, homeCurrency, preview.rate)
        : null;

  useEffect(
    () => () => {
      if (receipt) URL.revokeObjectURL(receipt.url);
    },
    [receipt],
  );

  async function pickReceipt(file: File | undefined) {
    setReceiptError(null);
    if (!file) return;
    try {
      const small = await shrinkImage(file);
      setReceipt({ file: small, url: URL.createObjectURL(small) });
      setRemoveReceipt(false);
    } catch {
      setReceiptError("Couldn’t read that photo. Try a JPEG or PNG.");
    }
  }

  const submit = (form: FormData) => {
    if (receipt) form.set("receipt", receipt.file);
    return action(form);
  };

  const toggleFor = (id: string) =>
    setForIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));
  const keptReceipt = cost?.receiptUrl ?? scan?.receiptUrl ?? null;
  const savedReceipt = keptReceipt && !removeReceipt && !receipt ? keptReceipt : null;
  const symbol = currencyInfo(currency as CurrencyCode)?.symbol ?? currency;

  return (
    <form action={submit} className={styles.form} noValidate>
      <header className="topbar">
        <a
          className="iconbtn"
          href={`/trips/${tripId}/costs`}
          aria-label="Close"
          onClick={(e) => {
            // Back where we came from (Costs, or an itinerary item) when there's history.
            if (window.history.length > 1) {
              e.preventDefault();
              window.history.back();
            }
          }}
        >
          <Icon name="close" />
        </a>
        <h1 className="h3 sp" style={{ textAlign: "center", fontSize: 17 }}>
          {cost ? "Edit cost" : "Add cost"}
        </h1>
        <button type="submit" className="btn ghost sm" disabled={pending}>
          Save
        </button>
      </header>

      <div className={styles.body}>
        {errors.form && <Alert title={errors.form} />}
        {!cost && !scan && (
          <OnlineLink
            href={`/trips/${tripId}/costs/scan`}
            className={`card row ${styles.scanInstead}`}
          >
            <Icon name="camera" />
            <strong className="sp">Scan a receipt instead</strong>
            <Icon name="navigate" size="s" />
          </OnlineLink>
        )}

        <div className="field">
          <label htmlFor={fid("cost-description")}>Description</label>
          <TextInput
            id={fid("cost-description")}
            name="description"
            maxLength={MAX_DESCRIPTION}
            placeholder="Dinner at Ramiro"
            autoComplete="off"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            {...invalid(fid("cost-description"), errors.description)}
          />
          <FieldError id={fid("cost-description")} message={errors.description} />
        </div>

        <div className={styles.amountRow}>
          <div className="field" style={{ flex: 1.4, minWidth: 0 }}>
            <label htmlFor={fid("cost-amount")}>Amount</label>
            <div className="row" style={{ gap: 6 }}>
              <select
                name="currency"
                aria-label="Currency"
                className={`input ${styles.currency}`}
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
              >
                {currencyOptions().map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code}
                  </option>
                ))}
              </select>
              <TextInput
                id={fid("cost-amount")}
                name="amount"
                inputMode="decimal"
                autoComplete="off"
                className={`num ${styles.amount}`}
                placeholder={toText(0, currency)}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                {...invalid(fid("cost-amount"), errors.amount ?? errors.currency)}
              />
            </div>
          </div>
          <div className="field" style={{ flex: 1, minWidth: 0 }}>
            <label htmlFor={fid("cost-date")}>Date</label>
            <TextInput
              id={fid("cost-date")}
              name="date"
              type="date"
              className="num"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              {...invalid(fid("cost-date"), errors.date)}
            />
          </div>
        </div>
        <FieldError id={fid("cost-amount")} message={errors.amount ?? errors.currency} />
        <FieldError id={fid("cost-date")} message={errors.date} />
        {foreign && minor ? (
          <p className="small muted num" style={{ margin: "-8px 0 0" }} aria-live="polite">
            {preview.state === "ok"
              ? `≈ ${formatMoney(preview.amountHome, homeCurrency)} ${rateNote(preview, date)} · 1 ${symbol} = ${formatRate(preview.rate, homeCurrency)}`
              : preview.state === "error"
                ? preview.message
                : `Converting to ${homeCurrency}…`}
          </p>
        ) : null}

        <fieldset className={styles.group}>
          <legend className="flabel">Category</legend>
          <div className="row wrap" style={{ gap: 8 }}>
            {(Object.keys(costCategories) as CostCategory[]).map((c) => (
              <button
                key={c}
                type="button"
                aria-pressed={category === c}
                className={`stamp c-${costCategories[c].tone} ${styles.cat}`}
                onClick={() => setCategory(c)}
              >
                <Icon name={costCategories[c].icon} />
                {costCategories[c].label}
              </button>
            ))}
          </div>
          <input type="hidden" name="category" value={category ?? ""} />
          <FieldError id={fid("cost-category")} message={errors.category} />
        </fieldset>

        <fieldset className={styles.group}>
          <legend className="flabel">Paid by</legend>
          <div className="row wrap" style={{ gap: 6 }}>
            {travelers.map((t) => (
              <PersonChip
                key={t.id}
                person={t}
                selected={paidBy === t.id}
                onClick={() => setPaidBy(t.id)}
              />
            ))}
          </div>
          <input type="hidden" name="paidBy" value={paidBy} />
          <FieldError id={fid("cost-paid")} message={errors.paidBy} />
        </fieldset>

        <fieldset className={styles.group}>
          <legend className="flabel">For</legend>
          <div className="row wrap" style={{ gap: 6 }}>
            {travelers.map((t) => (
              <PersonChip
                key={t.id}
                person={t}
                selected={forIds.includes(t.id)}
                onClick={() => toggleFor(t.id)}
              />
            ))}
          </div>
          {forIds.map((id) => (
            <input key={id} type="hidden" name="for" value={id} />
          ))}
          <div className="row" style={{ gap: 12 }}>
            <button
              type="button"
              className={styles.textBtn}
              onClick={() => setForIds(travelers.map((t) => t.id))}
            >
              Everyone
            </button>
            <button type="button" className={styles.textBtn} onClick={() => setForIds([])}>
              Clear
            </button>
          </div>
          <FieldError id={fid("cost-for")} message={errors.forIds} />
        </fieldset>

        <fieldset className={styles.group}>
          <legend className="flabel">Split</legend>
          <Segmented
            label="Split method"
            value={method}
            onChange={setMethod}
            options={[
              { value: "equal", label: "Equal" },
              { value: "exact", label: "Exact" },
              { value: "shares", label: "Shares" },
            ]}
          />
          <input type="hidden" name="method" value={method} />

          {method === "equal" && people.length > 0 && (
            <div className="row card" style={{ padding: "12px 14px" }}>
              <span className="sp">
                {people.length} {people.length === 1 ? "person" : "people"}
              </span>
              {minor ? (
                <strong className="money">
                  {eachText(
                    equalSplit(
                      minor,
                      people.map((p) => p.id),
                    )[0].amount,
                    currency,
                    homeCurrency,
                    toHome,
                  )}
                </strong>
              ) : null}
            </div>
          )}

          {method === "exact" && (
            <ExactSplit
              people={people}
              currency={currency}
              total={minor}
              values={exact}
              onChange={(id, v) => setExact((e) => ({ ...e, [id]: v }))}
            />
          )}

          {method === "shares" && (
            <ul className={`card ${styles.people}`} aria-label="Shares">
              {(() => {
                const counts = people.map((p) => ({ travelerId: p.id, shares: shares[p.id] ?? 1 }));
                const parts = minor ? sharesSplit(minor, counts) : [];
                return people.map((p, i) => {
                  const n = counts[i].shares;
                  const set = (v: number) =>
                    setShares((s) => ({ ...s, [p.id]: Math.min(MAX_SHARES, Math.max(1, v)) }));
                  return (
                    <li key={p.id} className={styles.person}>
                      <Avatar person={p} />
                      <span className="sp">{p.name}</span>
                      {parts[i] && (
                        <span className="small muted money">
                          {formatMoney(parts[i].amount, currency)}
                        </span>
                      )}
                      <span className={styles.stepper}>
                        <button
                          type="button"
                          className="iconbtn"
                          aria-label={`Fewer shares for ${p.name}`}
                          disabled={n <= 1}
                          onClick={() => set(n - 1)}
                        >
                          <Icon name="minus" size="s" />
                        </button>
                        <input
                          name={`shares:${p.id}`}
                          className="num"
                          inputMode="numeric"
                          aria-label={`Shares for ${p.name}`}
                          value={n}
                          onChange={(e) => set(Number(e.target.value.replace(/\D/g, "")) || 1)}
                        />
                        <button
                          type="button"
                          className="iconbtn"
                          aria-label={`More shares for ${p.name}`}
                          onClick={() => set(n + 1)}
                        >
                          <Icon name="plus" size="s" />
                        </button>
                      </span>
                    </li>
                  );
                });
              })()}
            </ul>
          )}
          {method === "shares" && minor && people.length > 0 ? (
            <SharesNote
              total={minor}
              count={people.reduce((a, p) => a + (shares[p.id] ?? 1), 0)}
              currency={currency}
            />
          ) : null}
          <FieldError id={fid("cost-split")} message={errors.split} />
          {foreign && (
            <span className="tiny muted">
              Saved and shown everywhere else in {homeCurrency}
              {preview.state === "ok" ? ` (${formatMoney(preview.amountHome, homeCurrency)})` : ""}.
            </span>
          )}
        </fieldset>

        <div className="field">
          <label htmlFor={fid("cost-item")}>
            Linked itinerary item <span style={{ fontWeight: 500 }}>· optional</span>
          </label>
          <select
            id={fid("cost-item")}
            name="itemId"
            className="input"
            value={itemId}
            onChange={(e) => setItemId(e.target.value)}
          >
            <option value="">None</option>
            {items.map((i) => (
              <option key={i.id} value={i.id}>
                {i.title} · {shortDate.format(utc(i.startDate))}
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <span className="flabel">
            Receipt photo <span style={{ fontWeight: 500 }}>· optional</span>
          </span>
          {receipt || savedReceipt ? (
            <div className={`card row ${styles.receipt}`}>
              {/* eslint-disable-next-line @next/next/no-img-element -- local preview or private file */}
              <img src={receipt?.url ?? savedReceipt!} alt="Receipt" />
              <span className="sp small">
                {receipt ? "New photo" : scan && !cost ? "Scanned receipt" : "Saved photo"}
              </span>
              <button
                type="button"
                className="btn ghost sm"
                onClick={() => {
                  setReceipt(null);
                  if (savedReceipt) setRemoveReceipt(true);
                }}
              >
                Remove
              </button>
            </div>
          ) : (
            <label className={`card row ${styles.addPhoto}`}>
              <Icon name="camera" />
              Add photo
              <input
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={(e) => {
                  void pickReceipt(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
            </label>
          )}
          <input type="hidden" name="removeReceipt" value={removeReceipt ? "1" : "0"} />
          {scan && <input type="hidden" name="draftId" value={scan.draftId} />}
          <FieldError id={fid("cost-receipt")} message={receiptError ?? errors.receipt} />
        </div>

        {cost && (
          <>
            {deleteError && <Alert title={deleteError} />}
            <Button
              variant="danger"
              icon="trash"
              onClick={() => setConfirmDelete(true)}
              className={styles.delete}
            >
              Delete cost
            </Button>
            <ConfirmDialog
              open={confirmDelete}
              onClose={() => setConfirmDelete(false)}
              onConfirm={async () => {
                setConfirmDelete(false);
                const r = await deleteCost(tripId, cost.id);
                if (r?.error) setDeleteError(r.error);
              }}
              title={`Delete “${cost.description}”?`}
              consequence="Everyone’s balance changes as if it never happened."
              confirmLabel="Delete cost"
              cancelLabel="Keep it"
            />
          </>
        )}
      </div>

      <div className={styles.footer}>
        <SaveButton pending={pending}>{pending ? "Saving…" : "Save cost"}</SaveButton>
      </div>
    </form>
  );
}

function ExactSplit({
  people,
  currency,
  total,
  values,
  onChange,
}: {
  people: FormTraveler[];
  currency: string;
  total: number | null;
  values: Record<string, string>;
  onChange: (id: string, v: string) => void;
}) {
  const uid = useId();
  const assigned = people.reduce(
    (sum, p) => sum + (parseMoney(values[p.id] || "0", currency) ?? 0),
    0,
  );
  const left = total === null ? null : total - assigned;
  return (
    <>
      <ul className={`card ${styles.people}`} aria-label="Exact amounts">
        {people.map((p) => (
          <li key={p.id} className={styles.person}>
            <Avatar person={p} />
            <label className="sp" htmlFor={`${uid}exact-${p.id}`}>
              {p.name}
            </label>
            <TextInput
              id={`${uid}exact-${p.id}`}
              name={`exact:${p.id}`}
              small
              inputMode="decimal"
              autoComplete="off"
              className={`num ${styles.exact}`}
              placeholder={toText(0, currency)}
              value={values[p.id] ?? ""}
              onChange={(e) => onChange(p.id, e.target.value)}
            />
          </li>
        ))}
      </ul>
      {/* S-Costs "Split · exact amounts": what's left, against the total. */}
      {left !== null && (
        <div
          className={left === 0 ? "note-ok" : "note-warn"}
          aria-live="polite"
          style={{ justifyContent: "space-between", fontWeight: 600 }}
        >
          <span>
            {left === 0
              ? "All assigned"
              : left > 0
                ? `${formatMoney(left, currency)} left to assign`
                : `${formatMoney(-left, currency)} too much`}
          </span>
          <span className="num">of {formatMoney(total!, currency)}</span>
        </div>
      )}
    </>
  );
}

/** S-Costs "Split · shares": "7 shares · €70.00 per share". */
function SharesNote({
  total,
  count,
  currency,
}: {
  total: number;
  count: number;
  currency: string;
}) {
  return (
    <div className="note-ok" aria-live="polite" style={{ fontWeight: 600 }}>
      {count} {count === 1 ? "share" : "shares"} ·{" "}
      {formatMoney(Math.round(total / count), currency)} per share
    </div>
  );
}

function eachText(
  part: number,
  currency: string,
  home: string,
  toHome: (m: number) => number | null,
) {
  const orig = `${formatMoney(part, currency)}`;
  if (currency === home) return `${orig} each`;
  const h = toHome(part);
  return h === null ? `${orig} each` : `${orig} · ${formatMoney(h, home)} each`;
}

function rateNote(p: { rateDate: string; kind: string }, date: string) {
  if (p.kind === "estimate") return "at today’s rate (an estimate)";
  if (p.kind === "fallback" || p.rateDate !== date)
    return `at the ${shortDate.format(utc(p.rateDate))} rate`;
  return `at ${shortDate.format(utc(date))} rate`;
}

function formatRate(rate: string, home: string) {
  const n = Number(rate);
  return new Intl.NumberFormat("en", {
    style: "currency",
    currency: home,
    maximumFractionDigits: n < 1 ? 4 : 3,
  }).format(n);
}

function invalid(id: string, message?: string) {
  return message
    ? { "aria-invalid": true as const, "aria-describedby": `${id}-error`, state: "error" as const }
    : {};
}

function FieldError({ id, message }: { id: string; message?: string | null }) {
  if (!message) return null;
  return (
    <span id={`${id}-error`} className="small" style={{ color: "var(--err)" }}>
      {message}
    </span>
  );
}
