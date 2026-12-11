import { costCategories, type CostCategory } from "./categories";

/** A saved cost as the Costs tab shows it (F17, F20). Amounts are home-currency minor units. */
export type TableCost = {
  id: string;
  description: string;
  date: string;
  category: CostCategory;
  amount: number;
  paidBy: string;
  method: "equal" | "exact" | "shares" | "itemized";
  /** Link to the receipt photo, if there is one. */
  receiptUrl: string | null;
  shares: { travelerId: string; amount: number }[];
};

export type CostSort = "newest" | "oldest" | "largest";
export type CostFilter = {
  category?: CostCategory | null;
  /** Someone who paid or shares in the cost. */
  person?: string | null;
  /** Matched against the description, ignoring case and accents. */
  query?: string;
};

/** Trip total, totals by category (largest first) and each person's share. */
export function summarize(costs: readonly TableCost[], travelerIds: readonly string[]) {
  const total = costs.reduce((sum, c) => sum + c.amount, 0);
  const byCat = new Map<CostCategory, number>();
  const perPerson = new Map<string, number>(travelerIds.map((id) => [id, 0]));
  for (const c of costs) {
    byCat.set(c.category, (byCat.get(c.category) ?? 0) + c.amount);
    for (const s of c.shares)
      perPerson.set(s.travelerId, (perPerson.get(s.travelerId) ?? 0) + s.amount);
  }
  const categories = [...byCat]
    .filter(([, amount]) => amount > 0)
    .map(([category, amount]) => ({
      category,
      amount,
      percent: total ? (amount / total) * 100 : 0,
    }))
    .sort((a, b) => b.amount - a.amount || order(a.category) - order(b.category));
  return {
    total,
    count: costs.length,
    categories,
    perPerson: travelerIds.map((id) => ({ travelerId: id, amount: perPerson.get(id) ?? 0 })),
  };
}

const order = (c: CostCategory) => Object.keys(costCategories).indexOf(c);

/** "Accommodations 69%, Tours 15%": whole percents for the bar's label. */
export function categoryLabel(categories: ReturnType<typeof summarize>["categories"]) {
  return categories
    .map((c) => `${costCategories[c.category].label} ${Math.round(c.percent)}%`)
    .join(", ");
}

const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

/** Filters, then sorts. Input order is the tiebreak (newest saved first). */
export function view(costs: readonly TableCost[], filter: CostFilter, sort: CostSort): TableCost[] {
  const q = fold((filter.query ?? "").trim());
  const kept = costs
    .map((c, i) => ({ c, i }))
    .filter(
      ({ c }) =>
        (!filter.category || c.category === filter.category) &&
        (!filter.person ||
          c.paidBy === filter.person ||
          c.shares.some((s) => s.travelerId === filter.person)) &&
        (!q || fold(c.description).includes(q)),
    );
  const by = {
    newest: (a: TableCost, b: TableCost) => b.date.localeCompare(a.date),
    oldest: (a: TableCost, b: TableCost) => a.date.localeCompare(b.date),
    largest: (a: TableCost, b: TableCost) => b.amount - a.amount,
  }[sort];
  return kept.sort((a, b) => by(a.c, b.c) || a.i - b.i).map(({ c }) => c);
}

/**
 * What one person pays, for the "Per person" column: equal splits show the
 * rounded per-head amount; anything else isn't one number.
 */
export function perPerson(cost: TableCost): number | "itemized" | "varies" {
  if (cost.method === "itemized") return "itemized";
  if (cost.method === "equal" && cost.shares.length) {
    return Math.round(cost.amount / cost.shares.length);
  }
  return "varies";
}

/** Runs of costs on the same date, in the order given (for long phone lists). */
export function groupByDate(costs: readonly TableCost[]) {
  const groups: { date: string; costs: TableCost[]; total: number }[] = [];
  for (const c of costs) {
    const last = groups.at(-1);
    if (last?.date === c.date) {
      last.costs.push(c);
      last.total += c.amount;
    } else groups.push({ date: c.date, costs: [c], total: c.amount });
  }
  return groups;
}
