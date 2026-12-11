import { parseMoney } from "./money/format";
import type { Balance, Debt } from "./money/balances";
import { isIsoDate } from "./trips";

/** Raw values from the Record payment sheet (F23). Payments are always in home currency. */
export type PaymentInput = { from: string; to: string; amount: string; date: string };
export type ValidPayment = { from: string; to: string; amount: number; date: string };
export type PaymentErrors = Partial<Record<"from" | "to" | "amount" | "date", string>>;

export function parsePaymentInput(
  raw: PaymentInput,
  travelerIds: readonly string[],
  currency: string,
): { ok: true; value: ValidPayment } | { ok: false; errors: PaymentErrors } {
  const errors: PaymentErrors = {};
  if (!travelerIds.includes(raw.from)) errors.from = "Pick who paid.";
  if (!travelerIds.includes(raw.to)) errors.to = "Pick who they paid.";
  else if (raw.to === raw.from) errors.to = "Pick two different people.";
  const amount = parseMoney(raw.amount, currency);
  if (amount === null || amount <= 0) errors.amount = "Enter the amount paid.";
  if (!isIsoDate(raw.date)) errors.date = "Pick a date.";
  if (Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, value: { from: raw.from, to: raw.to, amount: amount!, date: raw.date } };
}

/** What `from` owes `to` right now (0 if nothing). */
export function owed(debts: readonly Debt[], from: string, to: string) {
  return debts.find((d) => d.from === from && d.to === to)?.amount ?? 0;
}

/**
 * What a payment does to the pair's debt, for the note under the amount:
 * some left, exactly settled, or more than was owed.
 */
export function paymentEffect(
  owes: number,
  amount: number,
): { kind: "left" | "settles" | "over"; amount: number } {
  if (amount < owes) return { kind: "left", amount: owes - amount };
  if (amount === owes) return { kind: "settles", amount: 0 };
  return { kind: "over", amount: amount - owes };
}

/**
 * Net balance bars (P-Balances): half the track each side of zero; the
 * biggest balance fills its half.
 */
export function balanceBars(balances: readonly Balance[]) {
  const max = Math.max(0, ...balances.map((b) => Math.abs(b.amount)));
  return balances.map((b) => ({
    ...b,
    width: max ? (Math.abs(b.amount) / max) * 50 : 0,
    state:
      b.amount > 0 ? ("back" as const) : b.amount < 0 ? ("owes" as const) : ("settled" as const),
  }));
}

const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"];

/** Stamp date: 2027-06-24 → "24 · VI · 27". */
export function stampDate(iso: string) {
  const [y, m, d] = iso.split("-");
  return `${Number(d)} · ${ROMAN[Number(m) - 1]} · ${y.slice(2)}`;
}
