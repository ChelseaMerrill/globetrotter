import { costCategories, type CostCategory } from "./categories";
import { isCurrencyCode, type CurrencyCode } from "./currencies";
import { parseMoney } from "./money/format";
import { equalSplit, exactSplit, sharesSplit, type Share } from "./money/splits";
import { isIsoDate } from "./trips";

export type SplitMethod = "equal" | "exact" | "shares";

/** Raw values from the Add cost form (F19). Amounts are typed text in `currency`. */
export type CostInput = {
  description: string;
  date: string;
  category: string;
  currency: string;
  amount: string;
  paidBy: string;
  /** Who the cost is for, in any order. */
  forIds: string[];
  method: string;
  /** Exact amounts by traveler id (method "exact"). */
  exact: Record<string, string>;
  /** Share counts by traveler id (method "shares"). */
  shares: Record<string, string>;
  itemId: string;
};

export type ValidCost = {
  description: string;
  date: string;
  category: CostCategory;
  currency: CurrencyCode;
  /** Minor units of `currency`. */
  amount: number;
  paidBy: string;
  method: SplitMethod;
  /** Each person's part in `currency`, in trip traveler order; sums to `amount`. */
  shares: (Share & { count?: number })[];
  itemId: string | null;
};

export type CostErrors = Partial<
  Record<
    "description" | "date" | "category" | "currency" | "amount" | "paidBy" | "forIds" | "split",
    string
  >
>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const MAX_DESCRIPTION = 120;
export const MAX_SHARES = 99;

/**
 * Validates a cost and works out each person's exact part in the entered
 * currency. `travelerIds` is the trip's travelers in display order; splits
 * follow it, so spare cents land predictably.
 */
export function parseCostInput(
  raw: CostInput,
  travelerIds: readonly string[],
): { ok: true; value: ValidCost } | { ok: false; errors: CostErrors } {
  const errors: CostErrors = {};
  const description = raw.description.trim().replace(/\s+/g, " ");
  if (!description) errors.description = "Say what it was for, like “Dinner at Ramiro”.";
  else if (description.length > MAX_DESCRIPTION)
    errors.description = `Keep it under ${MAX_DESCRIPTION} characters.`;

  if (!isIsoDate(raw.date)) errors.date = "Pick a date.";
  const category = raw.category in costCategories ? (raw.category as CostCategory) : null;
  if (!category) errors.category = "Pick a category.";

  const currency = isCurrencyCode(raw.currency) ? raw.currency : null;
  if (!currency) errors.currency = "Pick a currency.";
  const amount = currency ? parseMoney(raw.amount, currency) : null;
  if (currency && (amount === null || amount <= 0)) errors.amount = "Enter the amount paid.";

  if (!travelerIds.includes(raw.paidBy)) errors.paidBy = "Pick who paid.";
  const forIds = travelerIds.filter((id) => raw.forIds.includes(id));
  if (!forIds.length) errors.forIds = "Pick at least one person it’s for.";

  const method: SplitMethod | null =
    raw.method === "equal" || raw.method === "exact" || raw.method === "shares" ? raw.method : null;
  if (!method) errors.split = "Pick how to split it.";

  let shares: ValidCost["shares"] = [];
  if (currency && amount && forIds.length && method) {
    const split = splitFor(method, amount, currency, forIds, raw);
    if (split.ok) shares = split.shares;
    else errors.split = split.error;
  }

  const itemId = UUID.test(raw.itemId) ? raw.itemId : null;

  if (Object.keys(errors).length) return { ok: false, errors };
  return {
    ok: true,
    value: {
      description,
      date: raw.date,
      category: category!,
      currency: currency!,
      amount: amount!,
      paidBy: raw.paidBy,
      method: method!,
      shares,
      itemId,
    },
  };
}

function splitFor(
  method: SplitMethod,
  amount: number,
  currency: CurrencyCode,
  forIds: string[],
  raw: CostInput,
): { ok: true; shares: ValidCost["shares"] } | { ok: false; error: string } {
  if (method === "equal") return { ok: true, shares: equalSplit(amount, forIds) };

  if (method === "shares") {
    const counts = forIds.map((id) => ({
      travelerId: id,
      shares: Number((raw.shares[id] ?? "1").trim() || "0"),
    }));
    if (counts.some((c) => !Number.isInteger(c.shares) || c.shares < 1 || c.shares > MAX_SHARES)) {
      return { ok: false, error: `Give everyone 1 to ${MAX_SHARES} shares.` };
    }
    return {
      ok: true,
      shares: sharesSplit(amount, counts).map((s, i) => ({ ...s, count: counts[i].shares })),
    };
  }

  const entered: Share[] = [];
  for (const id of forIds) {
    const text = (raw.exact[id] ?? "").trim();
    const part = text ? parseMoney(text, currency) : 0;
    if (part === null) return { ok: false, error: "Check the amounts: numbers only." };
    entered.push({ travelerId: id, amount: part });
  }
  const { remaining, valid, shares } = exactSplit(amount, entered);
  if (!valid) {
    return {
      ok: false,
      error:
        remaining > 0
          ? "The amounts add up to less than the total."
          : "The amounts add up to more than the total.",
    };
  }
  return { ok: true, shares };
}
