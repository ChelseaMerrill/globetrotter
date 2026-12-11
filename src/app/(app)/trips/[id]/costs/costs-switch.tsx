import Link from "next/link";
import s from "./costs.module.css";

/** Phone: Costs | Balances switch (P-Costs, P-Balances). Laptop shows both side by side. */
export function CostsSwitch({
  tripId,
  current,
  toSettle,
}: {
  tripId: string;
  current: "costs" | "balances";
  toSettle: number;
}) {
  const links = [
    { key: "costs", label: "Costs", href: `/trips/${tripId}/costs` },
    { key: "balances", label: "Balances", href: `/trips/${tripId}/costs/balances` },
  ] as const;
  return (
    <nav className={`seg ${s.switch}`} aria-label="Costs view">
      {links.map((l) => (
        <Link
          key={l.key}
          href={l.href}
          className={l.key === current ? s.switchOn : undefined}
          aria-current={l.key === current ? "page" : undefined}
        >
          {l.label}
          {l.key === "balances" && toSettle > 0 && (
            <span className={s.badge}>
              {toSettle}
              <span className="sr-only"> to settle</span>
            </span>
          )}
        </Link>
      ))}
    </nav>
  );
}
