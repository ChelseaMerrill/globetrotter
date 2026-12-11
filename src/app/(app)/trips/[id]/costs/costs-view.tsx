"use client";

import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";
import { Icon, type IconName } from "@/components/icon";
import { OnlineButtonLink, OnlineLink } from "@/components/offline";
import { Avatar, AvatarStack, Button, Stamp, type Person } from "@/components/ui";
import { costCategories, type CostCategory } from "@/lib/categories";
import {
  categoryLabel,
  groupByDate,
  perPerson,
  summarize,
  view,
  type CostSort,
  type TableCost,
} from "@/lib/cost-table";
import { formatMoney } from "@/lib/money/format";
import s from "./costs.module.css";

export type ViewTraveler = Person & { id: string };

/** Past this many costs the phone list turns into compact rows grouped by day (S-Long). */
const COMPACT_AFTER = 20;
/** Past this many costs a search box appears. */
const SEARCH_AFTER = 12;

const utc = (iso: string) => new Date(`${iso}T00:00:00Z`);
const fmt = (o: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-US", { ...o, timeZone: "UTC" });
const monthDay = fmt({ month: "short", day: "numeric" });
const month = fmt({ month: "short" });
const day = fmt({ day: "numeric" });
const dayHeading = fmt({ weekday: "short", month: "short", day: "numeric" });
const whole = (minor: number, currency: string) =>
  formatMoney(Math.round(minor / 100) * 100, currency).replace(/\.00$/, "");

const sorts: Record<CostSort, string> = {
  newest: "Newest first",
  oldest: "Oldest first",
  largest: "Largest first",
};

/** Costs tab (P-Costs / L-Costs): totals, filters, cards on phone and a table on laptop. */
export function CostsView({
  tripId,
  travelers,
  costs,
  currency,
  aside,
}: {
  tripId: string;
  travelers: ViewTraveler[];
  costs: TableCost[];
  currency: string;
  /** Laptop: the Balances panel beside the table (L-Costs). */
  aside?: ReactNode;
}) {
  const [category, setCategory] = useState<CostCategory | "">("");
  const [person, setPerson] = useState("");
  const [sort, setSort] = useState<CostSort>("newest");
  const [query, setQuery] = useState("");

  const who = useMemo(() => new Map(travelers.map((t) => [t.id, t])), [travelers]);
  const summary = useMemo(
    () =>
      summarize(
        costs,
        travelers.map((t) => t.id),
      ),
    [costs, travelers],
  );
  const shown = useMemo(
    () => view(costs, { category: category || null, person: person || null, query }, sort),
    [costs, category, person, query, sort],
  );
  const filtered = !!(category || person || query.trim());
  const shownTotal = shown.reduce((a, c) => a + c.amount, 0);
  const money = (m: number) => formatMoney(m, currency);
  const href = (c: TableCost) => `/trips/${tripId}/costs/${c.id}`;
  const peopleFor = (c: TableCost) =>
    c.shares.map((x) => who.get(x.travelerId)).filter((p): p is ViewTraveler => !!p);
  const perText = (c: TableCost) => {
    const p = perPerson(c);
    return p === "itemized" ? "Itemized" : p === "varies" ? "Varies" : money(p);
  };
  const clear = () => {
    setCategory("");
    setPerson("");
    setQuery("");
  };

  return (
    <div className={s.view}>
      <div className={s.summaryRow}>
        <section className={`card col ${s.summary}`} aria-label="Trip total">
          <div className="row" style={{ alignItems: "flex-end" }}>
            <div className="col sp">
              <span className="tiny muted" style={{ fontWeight: 600 }}>
                Trip total
              </span>
              <span className={`money disp ${s.total}`}>{money(summary.total)}</span>
            </div>
            <div className="col" style={{ alignItems: "flex-end" }}>
              <span className="tiny muted">
                {summary.count} {summary.count === 1 ? "cost" : "costs"}
              </span>
              <span className="tiny muted">all in {currency}</span>
            </div>
          </div>
          <div className={`bar ${s.bar}`} role="img" aria-label={categoryLabel(summary.categories)}>
            {summary.categories.map((c) => (
              <span
                key={c.category}
                title={costCategories[c.category].label}
                style={{
                  width: `${c.percent}%`,
                  background: `var(--${costCategories[c.category].tone})`,
                }}
              />
            ))}
          </div>
          <ul className={s.legend} aria-label="By category">
            {summary.categories.map((c) => (
              <li key={c.category} className="row tiny" style={{ gap: 5 }}>
                <span style={{ color: `var(--${costCategories[c.category].tone})` }}>
                  <Icon name={costCategories[c.category].icon} size="s" />
                </span>
                <span className="sp">{costCategories[c.category].label}</span>
                <span className="num" style={{ fontWeight: 600 }}>
                  {whole(c.amount, currency)}
                </span>
              </li>
            ))}
          </ul>
          <ul className={`small ${s.sharesRow}`} aria-label="Shares">
            <li className="muted sp">Shares</li>
            {summary.perPerson.map((p) => {
              const t = who.get(p.travelerId)!;
              return (
                <li key={p.travelerId} className="row" style={{ gap: 4 }}>
                  <Avatar person={t} />
                  <span className="num">
                    <span className="sr-only">{t.name}: </span>
                    {money(p.amount)}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
        <ul className={s.tiles} aria-label="Each person’s share">
          {summary.perPerson.map((p) => {
            const t = who.get(p.travelerId)!;
            return (
              <li key={p.travelerId} className={`tile ${s.tile}`} data-tone={tileTone(t)}>
                <span className="row" style={{ gap: 6 }}>
                  <Avatar person={t} />
                  <strong>{t.name}</strong>
                </span>
                <span className={`disp num ${s.tileAmount}`}>{money(p.amount)}</span>
                <span className="tiny" style={{ fontWeight: 600 }}>
                  share
                </span>
              </li>
            );
          })}
        </ul>
      </div>

      <div className={s.body}>
        <div className={s.main}>
          {costs.length > SEARCH_AFTER && (
            <div className={s.search}>
              <Icon name="search" size="s" />
              <input
                type="search"
                className="input"
                aria-label="Search costs"
                placeholder={`Search ${costs.length} costs`}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
          )}

          <div className={s.toolbar}>
            <ChipSelect
              icon="filter"
              label="Filter by category"
              value={category}
              text={category ? costCategories[category].label : "Category"}
              laptopText={`Category: ${category ? costCategories[category].label : "all"}`}
              onChange={(v) => setCategory(v as CostCategory | "")}
              options={[
                ["", "All categories"],
                ...Object.entries(costCategories).map(([k, v]) => [k, v.label] as [string, string]),
              ]}
            />
            <ChipSelect
              icon="people"
              label="Filter by person"
              value={person}
              text={person ? who.get(person)!.name : "Person"}
              laptopText={`Person: ${person ? who.get(person)!.name : "anyone"}`}
              onChange={setPerson}
              options={[
                ["", "Anyone"],
                ...travelers.map((t) => [t.id, t.name] as [string, string]),
              ]}
            />
            <span className="sp" />
            <ChipSelect
              icon="sort"
              label="Sort costs"
              value={sort}
              text={sorts[sort].replace(" first", "")}
              laptopText={sorts[sort]}
              onChange={(v) => setSort(v as CostSort)}
              options={Object.entries(sorts)}
              plain
            />
            <OnlineButtonLink
              href={`/trips/${tripId}/costs/scan`}
              variant="sec"
              icon="camera"
              small
              className={s.laptopOnly}
            >
              Scan receipt
            </OnlineButtonLink>
            <OnlineButtonLink
              href={`/trips/${tripId}/costs/new`}
              icon="plus"
              small
              className={s.laptopOnly}
            >
              Add cost
            </OnlineButtonLink>
          </div>

          <p className="sr-only" role="status">
            {filtered ? `${shown.length} of ${costs.length} costs shown` : ""}
          </p>

          {shown.length === 0 ? (
            <div className={`card col ${s.none}`}>
              <strong>No costs match</strong>
              <span className="small muted">Try another category, person or search.</span>
              <Button variant="sec" small onClick={clear}>
                Clear filters
              </Button>
            </div>
          ) : (
            <>
              {/* Phone: cards, or compact day groups for long lists. */}
              <div className={s.phoneOnly}>
                {costs.length > COMPACT_AFTER && sort !== "largest" ? (
                  groupByDate(shown).map((g) => (
                    <section key={g.date} className={s.dayGroup}>
                      <h2 className="lbl">
                        {dayHeading.format(utc(g.date))} · {g.costs.length}{" "}
                        {g.costs.length === 1 ? "cost" : "costs"} · {money(g.total)}
                      </h2>
                      <ul className={`card ${s.compact}`}>
                        {g.costs.map((c) => (
                          <li key={c.id}>
                            <Link href={href(c)} className={s.compactRow}>
                              <Stamp kind="cost" category={c.category} />
                              <strong className={`sp small ${s.ellipsis}`}>{c.description}</strong>
                              <span className="money">{money(c.amount)}</span>
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </section>
                  ))
                ) : (
                  <ul className={s.cards} aria-label="Costs">
                    {shown.map((c) => {
                      const payer = who.get(c.paidBy);
                      const per = perPerson(c);
                      return (
                        <li key={c.id}>
                          <Link href={href(c)} className={`card col ${s.costCard}`}>
                            <div className="row" style={{ alignItems: "flex-start", gap: 12 }}>
                              <div
                                className={s.dateBlock}
                                aria-label={monthDay.format(utc(c.date))}
                              >
                                <span className="tiny muted" aria-hidden="true">
                                  {month.format(utc(c.date)).toUpperCase()}
                                </span>
                                <span className="disp num" aria-hidden="true">
                                  {day.format(utc(c.date))}
                                </span>
                              </div>
                              <div className="col sp" style={{ gap: 5, minWidth: 0 }}>
                                <strong className={s.cardTitle}>{c.description}</strong>
                                <div className="row" style={{ gap: 8 }}>
                                  <Stamp kind="cost" category={c.category} />
                                  {c.receiptUrl && (
                                    <span className="row tiny muted" style={{ gap: 3 }}>
                                      <Icon name="receipt" size="s" />
                                      Receipt
                                    </span>
                                  )}
                                </div>
                              </div>
                              <span className={`money ${s.cardAmount}`}>{money(c.amount)}</span>
                            </div>
                            <div className={`row small ${s.cardFoot}`}>
                              {payer && <Avatar person={payer} />}
                              <span>
                                <strong>{payer?.name ?? "Someone"}</strong> paid
                              </span>
                              <span className="sp" />
                              <span className="muted">for</span>
                              <AvatarStack people={peopleFor(c)} />
                              <span className={`muted num ${s.each}`}>
                                {per === "itemized"
                                  ? "Itemized"
                                  : per === "varies"
                                    ? "Split"
                                    : `${money(per)} each`}
                              </span>
                            </div>
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              {/* Laptop: the table. */}
              <div className={`${s.laptopOnly} ${s.tableWrap}`}>
                <table className={`t ${s.table}`}>
                  <caption className="sr-only">Costs</caption>
                  <thead>
                    <tr>
                      <th scope="col" style={{ width: "8%" }}>
                        Date
                      </th>
                      <th scope="col" style={{ width: "24%" }}>
                        Description
                      </th>
                      <th scope="col" style={{ width: "16%" }}>
                        Category
                      </th>
                      <th scope="col" style={{ width: "12%", textAlign: "right" }}>
                        Total
                      </th>
                      <th scope="col" style={{ width: "12%" }}>
                        Paid by
                      </th>
                      <th scope="col" style={{ width: "12%" }}>
                        For
                      </th>
                      <th scope="col" style={{ width: "10%", textAlign: "right" }}>
                        Per person
                      </th>
                      <th scope="col" style={{ width: "6%", textAlign: "center" }}>
                        Receipt
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {shown.map((c) => {
                      const payer = who.get(c.paidBy);
                      return (
                        <tr key={c.id}>
                          <td className="num" style={{ whiteSpace: "nowrap" }}>
                            {monthDay.format(utc(c.date))}
                          </td>
                          <td>
                            <Link href={href(c)} className={s.rowLink}>
                              {c.description}
                            </Link>
                          </td>
                          <td>
                            <Stamp kind="cost" category={c.category} />
                          </td>
                          <td style={{ textAlign: "right" }}>
                            <span className="money">{money(c.amount)}</span>
                          </td>
                          <td>
                            {payer && (
                              <span className="row" style={{ gap: 6 }}>
                                <Avatar person={payer} />
                                {payer.name}
                              </span>
                            )}
                          </td>
                          <td>
                            <AvatarStack people={peopleFor(c)} />
                          </td>
                          <td className="num" style={{ textAlign: "right" }}>
                            {perText(c)}
                          </td>
                          <td style={{ textAlign: "center" }}>
                            {c.receiptUrl ? (
                              <a
                                href={c.receiptUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="iconbtn"
                                aria-label={`View receipt for ${c.description}`}
                              >
                                <Icon name="receipt" />
                              </a>
                            ) : (
                              <span className="tiny muted" aria-label="No receipt">
                                —
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr>
                      <td />
                      <td>
                        {filtered ? `${shown.length} of ${costs.length}` : shown.length}{" "}
                        {costs.length === 1 ? "cost" : "costs"}
                      </td>
                      <td />
                      <td style={{ textAlign: "right" }}>
                        <span className="money">{money(shownTotal)}</span>
                      </td>
                      <td colSpan={4} />
                    </tr>
                  </tfoot>
                </table>
              </div>
            </>
          )}
        </div>
        {aside && <aside className={`${s.laptopOnly} ${s.aside}`}>{aside}</aside>}
      </div>

      <OnlineLink
        href={`/trips/${tripId}/costs/scan`}
        className={`fab2 ${s.fab2}`}
        aria-label="Scan receipt"
      >
        <Icon name="camera" />
      </OnlineLink>
      <OnlineLink href={`/trips/${tripId}/costs/new`} className={`fab ${s.fab}`}>
        <Icon name="plus" />
        Add cost
      </OnlineLink>
    </div>
  );
}

/** A filter chip that opens the platform's own picker (works the same with touch, mouse and keys). */
function ChipSelect({
  icon,
  label,
  value,
  text,
  laptopText,
  options,
  onChange,
  plain,
}: {
  icon: IconName;
  label: string;
  value: string;
  text: ReactNode;
  laptopText: ReactNode;
  options: [string, string][];
  onChange: (v: string) => void;
  /** Sorting is never "on". */
  plain?: boolean;
}) {
  return (
    <label className={`fchip ${s.chipSelect} ${value && !plain ? "on" : ""}`}>
      <Icon name={icon} size="s" />
      <span className={s.phoneOnly}>{text}</span>
      <span className={s.laptopOnly}>{laptopText}</span>
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map(([v, t]) => (
          <option key={v} value={v}>
            {t}
          </option>
        ))}
      </select>
    </label>
  );
}

/** Laptop share tiles take the person's avatar color. */
function tileTone(p: Person) {
  return p.isMe ? "me" : String((p.colorIndex ?? 0) % 5);
}
