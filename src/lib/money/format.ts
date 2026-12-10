import { minorDigits } from "./convert";

/** Shows minor units in the currency's usual style: 20333 USD → "$203.33". */
export function formatMoney(
  minor: number,
  currency: string,
  { signed = false, whole = false }: { signed?: boolean; whole?: boolean } = {},
): string {
  const digits = minorDigits(currency);
  const text = new Intl.NumberFormat("en", {
    style: "currency",
    currency,
    ...(whole ? { maximumFractionDigits: 0, minimumFractionDigits: 0 } : {}),
  }).format(Math.abs(minor) / 10 ** digits);
  if (minor < 0) return `${signed ? "−" : "-"}${text}`;
  if (signed && minor > 0) return `+${text}`;
  return text;
}

/**
 * Reads a typed amount ("1,240.50") into minor units, exactly. Null if it
 * isn't a non-negative amount with at most the currency's decimal places.
 */
export function parseMoney(input: string, currency: string): number | null {
  const digits = minorDigits(currency);
  const text = input.trim().replace(/,/g, "");
  const pattern = digits > 0 ? new RegExp(`^(\\d+)(?:\\.(\\d{1,${digits}}))?$`) : /^(\d+)$/;
  const m = pattern.exec(text);
  if (!m) return null;
  const minor = Number(m[1]) * 10 ** digits + Number((m[2] ?? "").padEnd(digits, "0") || 0);
  return Number.isSafeInteger(minor) ? minor : null;
}

/** Short totals for stats: 1490000 USD → "$14.9K". */
export function formatMoneyCompact(minor: number, currency: string): string {
  return new Intl.NumberFormat("en", {
    style: "currency",
    currency,
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(minor / 10 ** minorDigits(currency));
}
