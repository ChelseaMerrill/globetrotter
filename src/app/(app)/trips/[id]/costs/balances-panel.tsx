"use client";

import { useActionState, useEffect, useId, useRef, useState } from "react";
import { Icon } from "@/components/icon";
import { NEEDS_CONNECTION, SaveButton, useOnline } from "@/components/offline";
import { ConfirmDialog, Sheet } from "@/components/overlays";
import { SavedToast } from "@/components/saved-toast";
import { Alert, Avatar, Button, TextInput, type Person } from "@/components/ui";
import { deletePayment, savePayment, type PaymentState } from "@/app/trips/payment-actions";
import type { PaymentRow } from "@/data/balances";
import type { Balance, Debt } from "@/lib/money/balances";
import { minorDigits } from "@/lib/money/convert";
import { formatMoney, parseMoney } from "@/lib/money/format";
import { balanceBars, owed, paymentEffect, stampDate } from "@/lib/payments";
import s from "./balances.module.css";

export type PanelTraveler = Person & { id: string };

const shortDate = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});
const longDate = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});
const utc = (iso: string) => new Date(`${iso}T00:00:00Z`);
const toText = (minor: number, currency: string) =>
  (minor / 10 ** minorDigits(currency)).toFixed(minorDigits(currency));

type Open =
  null | { kind: "new"; from: string; to: string } | { kind: "edit"; payment: PaymentRow };

/** Balances (P-Balances, P-Settled; the aside in L-Costs): F22, F23. */
export function BalancesPanel({
  tripId,
  travelers,
  currency,
  balances,
  debts,
  settled,
  payments,
  place,
  today,
  compact,
}: {
  tripId: string;
  travelers: PanelTraveler[];
  currency: string;
  balances: Balance[];
  debts: Debt[];
  settled: boolean;
  payments: PaymentRow[];
  /** For the Settled stamp, e.g. "Portugal". */
  place: string;
  today: string;
  /** The laptop aside beside the costs table. */
  compact?: boolean;
}) {
  const [open, setOpen] = useState<Open>(null);
  const [notice, setNotice] = useState<{ message: string; n: number } | null>(null);
  // Offline, balances stay readable but payments can't be recorded or changed (F30).
  const online = useOnline();
  const who = new Map(travelers.map((t) => [t.id, t]));
  const name = (id: string) => who.get(id)?.name ?? "Someone";
  const money = (m: number) => formatMoney(m, currency);
  const me = travelers.find((t) => t.isMe) ?? travelers[0];
  const other = travelers.find((t) => t.id !== me.id) ?? me;

  return (
    <div className={`${s.panel} ${compact ? s.compact : ""}`}>
      {settled && (
        <section className={`card col ${s.settled}`} aria-labelledby="settled-title">
          <div className={`vint ${s.stamp}`} aria-hidden="true">
            <span className={s.stampSmall}>★ {place.toUpperCase()} ★</span>
            <span className={`disp ${s.stampWord}`}>SETTLED</span>
            <span className={`num ${s.stampSmall}`}>{stampDate(payments[0]?.date ?? today)}</span>
          </div>
          <h2 className="h2" id="settled-title" style={{ marginTop: 6 }}>
            Everyone’s square
          </h2>
          <p className="muted small" style={{ margin: 0 }}>
            All balances are at {money(0)}. Nice trip.
          </p>
        </section>
      )}

      <section className={`card col ${s.net}`} aria-labelledby="net-title">
        <div className="row" style={{ marginBottom: 6 }}>
          <h2 className={`h2 sp ${s.title}`} id="net-title">
            {compact ? "Balances" : "Net balances"}
          </h2>
          {compact && debts.length > 0 ? (
            <span className="st">{debts.length} to settle</span>
          ) : (
            <span className="tiny muted">in {currency}</span>
          )}
        </div>
        <ul className={s.list}>
          {balanceBars(balances).map((b) => {
            const t = who.get(b.travelerId)!;
            const label = { back: "gets back", owes: "owes", settled: "settled" }[b.state];
            return (
              <li key={b.travelerId} className={`row ${s.balance}`}>
                <Avatar person={t} large={!compact} />
                <div className={`col ${s.who}`}>
                  <strong>{t.name}</strong>
                  <span className="tiny muted">{label}</span>
                </div>
                <div className={s.track} aria-hidden="true">
                  <span className={s[b.state]} style={{ width: `${b.width}%` }} />
                  <span className={s.zero} />
                </div>
                <span className={`money ${s.amount} ${s[`${b.state}Text`]}`}>
                  {b.amount > 0 ? "+" : b.amount < 0 ? "−" : ""}
                  {money(Math.abs(b.amount))}
                </span>
              </li>
            );
          })}
        </ul>
      </section>

      {debts.length > 0 && (
        <section className="card col" aria-labelledby="debts-title">
          <div className="row" style={{ padding: "12px 14px 4px" }}>
            <h2 className={`h2 sp ${s.title}`} id="debts-title">
              Who owes whom
            </h2>
            <span className="tiny muted">
              {debts.length} {debts.length === 1 ? "payment settles" : "payments settle"} it
            </span>
          </div>
          <ul className={s.list}>
            {debts.map((d) => (
              <li key={`${d.from}-${d.to}`} className={`row ${s.debt}`}>
                <Avatar person={who.get(d.from)!} />
                <svg className={s.arrow} viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M5 12h14M13 6l6 6-6 6" />
                </svg>
                <Avatar person={who.get(d.to)!} />
                <div className="col sp">
                  <span style={{ fontSize: 14.5 }}>
                    <strong>{name(d.from)}</strong> owes <strong>{name(d.to)}</strong>
                  </span>
                  <span className="money" style={{ fontSize: 16 }}>
                    {money(d.amount)}
                  </span>
                </div>
                <Button
                  variant="sec"
                  small
                  aria-label={`Record a payment from ${name(d.from)} to ${name(d.to)}${online ? "" : ` · ${NEEDS_CONNECTION}`}`}
                  disabled={!online}
                  onClick={() => setOpen({ kind: "new", from: d.from, to: d.to })}
                >
                  Record
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="col" style={{ gap: 6 }} aria-labelledby="history-title">
        <div className="row">
          <h2 className="lbl sp" id="history-title" style={{ margin: 0 }}>
            Payment history{payments.length ? ` · ${payments.length}` : ""}
          </h2>
          {travelers.length > 1 && (
            <Button
              variant="ghost"
              small
              icon="plus"
              disabled={!online}
              onClick={() => setOpen({ kind: "new", from: other.id, to: me.id })}
            >
              Record a payment
            </Button>
          )}
        </div>
        {payments.length === 0 ? (
          <p className="small muted" style={{ margin: 0 }}>
            No payments yet. When someone pays someone back, record it here.
          </p>
        ) : (
          <ul className={`card ${s.list}`} aria-label="Payment history">
            {payments.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  className={`row ${s.history}`}
                  disabled={!online}
                  onClick={() => setOpen({ kind: "edit", payment: p })}
                >
                  <Avatar person={who.get(p.from)!} />
                  <span className="sp small">
                    <strong>{name(p.from)}</strong> paid <strong>{name(p.to)}</strong> ·{" "}
                    {shortDate.format(utc(p.date))}
                  </span>
                  <span className="money">{money(p.amount)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <Sheet
        open={open !== null}
        onClose={() => setOpen(null)}
        label={open?.kind === "edit" ? "Edit payment" : "Record a payment"}
      >
        {open && (
          <PaymentForm
            key={open.kind === "edit" ? open.payment.id : `${open.from}-${open.to}`}
            tripId={tripId}
            travelers={travelers}
            currency={currency}
            debts={debts}
            today={today}
            open={open}
            onDone={() => setOpen(null)}
            onNotice={(message) => setNotice({ message, n: Date.now() })}
          />
        )}
      </Sheet>
      {notice && <SavedToast key={notice.n} message={notice.message} />}
    </div>
  );
}

function PaymentForm({
  tripId,
  travelers,
  currency,
  debts,
  today,
  open,
  onDone,
  onNotice,
}: {
  tripId: string;
  travelers: PanelTraveler[];
  currency: string;
  debts: Debt[];
  today: string;
  open: Exclude<Open, null>;
  /** Close the sheet. */
  onDone: () => void;
  /** A success toast: "Payment recorded · Alex paid Me $120.00". */
  onNotice: (message: string) => void;
}) {
  const editing = open.kind === "edit" ? open.payment : null;
  const [state, action, pending] = useActionState(
    savePayment.bind(null, tripId, editing?.id ?? null),
    {} as PaymentState,
  );
  const [from, setFrom] = useState(editing?.from ?? (open.kind === "new" ? open.from : ""));
  const [to, setTo] = useState(editing?.to ?? (open.kind === "new" ? open.to : ""));
  const [amount, setAmount] = useState(editing ? toText(editing.amount, currency) : "");
  const [date, setDate] = useState(editing?.date ?? today);
  const [confirm, setConfirm] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const uid = useId();
  const errors = state.errors ?? {};
  const name = (id: string) => travelers.find((t) => t.id === id)?.name ?? "Someone";
  const money = (m: number) => formatMoney(m, currency);

  // Editing: what they owed before this payment counted.
  const owes =
    owed(debts, from, to) +
    (editing && editing.from === from && editing.to === to ? editing.amount : 0);
  const minor = parseMoney(amount, currency);
  const effect = minor && minor > 0 && from !== to ? paymentEffect(owes, minor) : null;

  // Once per save, whatever re-renders follow.
  const handled = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (!state.done || handled.current === state.done) return;
    handled.current = state.done;
    onNotice(
      editing
        ? "Payment saved"
        : `Payment recorded · ${name(from)} paid ${name(to)} ${minor ? money(minor) : ""}`.trim(),
    );
    onDone();
    // Only on a new save; the message uses the values that were saved.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.done]);

  return (
    <form action={action} className={`col ${s.form}`} noValidate>
      <div className="row">
        <h2 className="h2 sp">{editing ? "Edit payment" : "Record a payment"}</h2>
        <button
          type="button"
          className="iconbtn"
          aria-label="Close"
          onClick={() => {
            onDone();
          }}
        >
          <Icon name="close" />
        </button>
      </div>
      {errors.form && <Alert title={errors.form} />}

      <div className={s.pair}>
        <PersonSelect
          label="Who paid"
          value={from}
          onChange={setFrom}
          travelers={travelers}
          name="from"
        />
        <span className="muted small">paid</span>
        <PersonSelect
          label="Who they paid"
          value={to}
          onChange={setTo}
          travelers={travelers}
          name="to"
        />
      </div>
      {(errors.from || errors.to) && (
        <span className="small" style={{ color: "var(--err)" }}>
          {errors.from ?? errors.to}
        </span>
      )}

      <div className="field">
        <label htmlFor={`${uid}amount`}>Amount</label>
        <div className="row" style={{ gap: 6 }}>
          <span className={`input ${s.currency}`}>{currency}</span>
          <TextInput
            id={`${uid}amount`}
            name="amount"
            inputMode="decimal"
            autoComplete="off"
            className={`num ${s.amountInput}`}
            placeholder={toText(0, currency)}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            {...(errors.amount
              ? { "aria-invalid": true, "aria-describedby": `${uid}amount-error`, state: "error" }
              : {})}
          />
        </div>
        {errors.amount && (
          <span id={`${uid}amount-error`} className="small" style={{ color: "var(--err)" }}>
            {errors.amount}
          </span>
        )}
      </div>

      {owes > 0 && from !== to && (
        <div className="row small">
          <span className="muted sp">
            {name(from)} owes {name(to)} {money(owes)}
          </span>
          <Button variant="ghost" small onClick={() => setAmount(toText(owes, currency))}>
            Pay full {money(owes)}
          </Button>
        </div>
      )}
      {effect && (
        <div className={effect.kind === "settles" ? s.noteOk : "note-warn"} role="status">
          <Icon name={effect.kind === "settles" ? "check" : "info"} size="s" />
          <span>
            {effect.kind === "left"
              ? `${name(from)} will still owe ${money(effect.amount)} after this.`
              : effect.kind === "settles"
                ? `That settles ${name(from)} with ${name(to)}.`
                : `That’s ${money(effect.amount)} more than ${name(from)} owes ${name(to)}, so ${name(to)} will owe it back.`}{" "}
            Payments are always in {currency}.
          </span>
        </div>
      )}

      <div className="field">
        <label htmlFor={`${uid}date`}>Date</label>
        <TextInput
          id={`${uid}date`}
          name="date"
          type="date"
          className="num"
          value={date}
          onChange={(e) => setDate(e.target.value)}
        />
        {errors.date && (
          <span className="small" style={{ color: "var(--err)" }}>
            {errors.date}
          </span>
        )}
      </div>

      <SaveButton pending={pending}>
        {pending
          ? "Saving…"
          : editing
            ? "Save payment"
            : minor && minor > 0
              ? `Record ${money(minor)}`
              : "Record payment"}
      </SaveButton>

      {editing && (
        <>
          {deleteError && <Alert title={deleteError} />}
          <Button variant="ghost" icon="trash" onClick={() => setConfirm(true)}>
            Delete payment
          </Button>
          <ConfirmDialog
            open={confirm}
            onClose={() => setConfirm(false)}
            onConfirm={async () => {
              setConfirm(false);
              const r = await deletePayment(tripId, editing.id);
              if (r.error) setDeleteError(r.error);
              else {
                onNotice("Payment deleted");
                onDone();
              }
            }}
            title={`Delete ${name(editing.from)}’s payment?`}
            consequence={`${money(editing.amount)} to ${name(editing.to)} on ${longDate.format(utc(editing.date))}. Balances change as if it never happened.`}
            confirmLabel="Delete payment"
            cancelLabel="Keep it"
          />
        </>
      )}
    </form>
  );
}

/** A person chip that opens the platform's own picker. */
function PersonSelect({
  label,
  name,
  value,
  onChange,
  travelers,
}: {
  label: string;
  name: string;
  value: string;
  onChange: (v: string) => void;
  travelers: PanelTraveler[];
}) {
  const t = travelers.find((x) => x.id === value);
  return (
    <label className={`pchip ${t ? "on" : ""} ${s.pick}`}>
      {t ? <Avatar person={t} /> : <Icon name="people" size="s" />}
      {t?.name ?? "Pick"}
      {t && <Icon name="check" size="s" />}
      <select
        name={name}
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        {!t && <option value="">Pick someone</option>}
        {travelers.map((x) => (
          <option key={x.id} value={x.id}>
            {x.name}
          </option>
        ))}
      </select>
    </label>
  );
}
