/**
 * Currencies Frankfurter (our exchange-rate source, #18) publishes daily
 * rates for, so any of them can be the home currency.
 */
export const currencyCodes = [
  "AUD",
  "BRL",
  "CAD",
  "CHF",
  "CNY",
  "CZK",
  "DKK",
  "EUR",
  "GBP",
  "HKD",
  "HUF",
  "IDR",
  "ILS",
  "INR",
  "ISK",
  "JPY",
  "KRW",
  "MXN",
  "MYR",
  "NOK",
  "NZD",
  "PHP",
  "PLN",
  "RON",
  "SEK",
  "SGD",
  "THB",
  "TRY",
  "USD",
  "ZAR",
] as const;

export type CurrencyCode = (typeof currencyCodes)[number];

export const DEFAULT_HOME_CURRENCY: CurrencyCode = "USD";

export function isCurrencyCode(value: unknown): value is CurrencyCode {
  return typeof value === "string" && (currencyCodes as readonly string[]).includes(value);
}

export type CurrencyInfo = { code: CurrencyCode; name: string; symbol: string };

const names = new Intl.DisplayNames("en", { type: "currency" });

export function currencyInfo(code: CurrencyCode): CurrencyInfo {
  const symbol =
    new Intl.NumberFormat("en", {
      style: "currency",
      currency: code,
      currencyDisplay: "narrowSymbol",
    })
      .formatToParts(0)
      .find((p) => p.type === "currency")?.value ?? code;
  return { code, name: names.of(code) ?? code, symbol };
}

/** All supported currencies, sorted by name for the picker. */
export function currencyOptions(): CurrencyInfo[] {
  return currencyCodes.map(currencyInfo).sort((a, b) => a.name.localeCompare(b.name));
}
