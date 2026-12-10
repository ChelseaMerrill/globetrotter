import type { Share } from "./splits";

export type Balance = { travelerId: string; amount: number };
export type Debt = { from: string; to: string; amount: number };

type BalanceCost = { paidBy: string; amount: number; shares: readonly Share[] };
type BalancePayment = { from: string; to: string; amount: number };

/**
 * Net balance per traveler, in home minor units: what they paid for others
 * minus what others paid for them, adjusted by recorded payments. Positive
 * means they get money back. Always sums to zero. Never stored.
 */
export function netBalances(
  travelerIds: readonly string[],
  costs: readonly BalanceCost[],
  payments: readonly BalancePayment[],
): Balance[] {
  const net = new Map(travelerIds.map((id) => [id, 0]));
  const add = (id: string, delta: number) => {
    const current = net.get(id);
    if (current === undefined) throw new RangeError(`Unknown traveler: ${id}`);
    net.set(id, current + delta);
  };

  for (const cost of costs) {
    const parts = cost.shares.reduce((a, s) => a + s.amount, 0);
    if (parts !== cost.amount) {
      throw new RangeError(`Cost shares add up to ${parts}, not ${cost.amount}`);
    }
    add(cost.paidBy, cost.amount);
    for (const s of cost.shares) add(s.travelerId, -s.amount);
  }
  for (const p of payments) {
    add(p.from, p.amount);
    add(p.to, -p.amount);
  }
  return travelerIds.map((id) => ({ travelerId: id, amount: net.get(id)! }));
}

export function isSettled(balances: readonly Balance[]): boolean {
  return balances.every((b) => b.amount === 0);
}

/**
 * Turns balances into "X owes Y" payments: the biggest debtor pays the
 * biggest creditor until everyone is even (at most n − 1 payments). Ties
 * and the returned list follow traveler order.
 */
export function simplifyDebts(balances: readonly Balance[]): Debt[] {
  if (balances.reduce((a, b) => a + b.amount, 0) !== 0) {
    throw new RangeError("Balances must sum to zero");
  }
  const rank = new Map(balances.map((b, i) => [b.travelerId, i]));
  const byBiggest = (a: Balance, b: Balance) =>
    Math.abs(b.amount) - Math.abs(a.amount) || rank.get(a.travelerId)! - rank.get(b.travelerId)!;

  const creditors = balances.filter((b) => b.amount > 0).map((b) => ({ ...b }));
  const debtors = balances.filter((b) => b.amount < 0).map((b) => ({ ...b }));
  const debts: Debt[] = [];

  while (creditors.length > 0 && debtors.length > 0) {
    creditors.sort(byBiggest);
    debtors.sort(byBiggest);
    const c = creditors[0];
    const d = debtors[0];
    const amount = Math.min(c.amount, -d.amount);
    debts.push({ from: d.travelerId, to: c.travelerId, amount });
    c.amount -= amount;
    d.amount += amount;
    if (c.amount === 0) creditors.shift();
    if (d.amount === 0) debtors.shift();
  }

  return debts.sort(
    (a, b) => rank.get(a.from)! - rank.get(b.from)! || rank.get(a.to)! - rank.get(b.to)!,
  );
}
