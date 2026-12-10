import { convertMinor } from "./convert";
import { rescaleShares, type Share } from "./splits";

/**
 * Home currency changed (build plan, section 3): the new home amount comes
 * from the stored original amount at the new rate; each person's part keeps
 * its proportion of the cost, so the parts still add up exactly.
 * `rate` = units of the new home currency per 1 unit of `currencyOrig`.
 */
export function reconvertCost(
  cost: { amountOrig: number; currencyOrig: string; shares: readonly Share[] },
  newHomeCurrency: string,
  rate: string,
): { amountHome: number; shares: Share[] } {
  const amountHome = convertMinor(cost.amountOrig, cost.currencyOrig, newHomeCurrency, rate);
  return { amountHome, shares: rescaleShares(amountHome, cost.shares) };
}

export function reconvertPayment(
  payment: { amountOrig: number; currencyOrig: string },
  newHomeCurrency: string,
  rate: string,
): number {
  return convertMinor(payment.amountOrig, payment.currencyOrig, newHomeCurrency, rate);
}
