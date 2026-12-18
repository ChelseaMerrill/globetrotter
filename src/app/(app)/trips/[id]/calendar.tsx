"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent,
} from "react";
import { Icon } from "@/components/icon";
import { SavedToast } from "@/components/saved-toast";
import { NEEDS_CONNECTION, useOnline, useSavedAgo } from "@/components/offline";
import { Segmented } from "@/components/overlays";
import { Button, IconButton, IdeaStatusPill } from "@/components/ui";
import { placeCategories } from "@/lib/categories";
import { todayIn } from "@/lib/home";
import {
  addDays,
  bannerSpans,
  bannersOn,
  dayZones,
  daysBetween,
  fromMinutes,
  dayHours,
  hourRange,
  itemTimeText,
  minutesIn,
  segmentTimeText,
  segmentsOn,
  showZoneTag,
  weekOf,
  zoneAbbr,
  zoneCity,
  type CalendarItem,
  type Segment,
} from "@/lib/itinerary";
import { slotTimes } from "@/lib/items";
import { ItemSheet, type OpenIdea, type SheetTarget } from "./item-sheet";
import s from "./itinerary.module.css";

type Mode = "day" | "week" | "trip";

const utc = (iso: string) => new Date(`${iso}T00:00:00Z`);
const fmt = (opts: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-US", { ...opts, timeZone: "UTC" });
const longDay = fmt({ weekday: "long", month: "long", day: "numeric" });
const shortDay = fmt({ weekday: "short", month: "short", day: "numeric" });
const weekday = fmt({ weekday: "short" });
const monthDay = fmt({ month: "short", day: "numeric" });

const PHONE_HOUR = 62;
const LAPTOP_HOUR = 40;

/** Category color for a block or banner, from the --food / --food-t style tokens. */
const tone = (item: CalendarItem) => {
  const t = placeCategories[item.category].tone;
  return { "--c": `var(--${t})`, "--ct": `var(--${t}-t)` } as CSSProperties;
};

/** What the sheet shows; items are looked up by id so they stay fresh after a save. */
type Open = Extract<SheetTarget, { kind: "add" }> | { kind: "edit" | "detail"; id: string };

/** Opens the sheet; provided by Calendar to every block, banner and slot. */
const OpenSheet = createContext<(t: Open) => void>(() => {});

/** The current time, ticking each minute; null until mounted so server and client agree. */
function useNow() {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    const tick = () => setNow(new Date());
    tick();
    const t = setInterval(tick, 60_000);
    return () => clearInterval(t);
  }, []);
  return now;
}

export function Calendar({
  tripId,
  ideas,
  items,
  dates,
  tripDates,
  tripZone,
  destinationZones,
  today,
  initial,
}: {
  tripId: string;
  ideas: OpenIdea[];
  items: CalendarItem[];
  dates: string[];
  tripDates: [string, string];
  tripZone: string;
  /** The trip's destinations' zones, listed first when picking an item's zone. */
  destinationZones: { zone: string; label: string }[];
  today: string;
  initial: string;
}) {
  const [selected, setSelected] = useState(initial);
  const [target, setTarget] = useState<Open | null>(null);
  const [notice, setNotice] = useState<{ message: string; n: number } | null>(null);
  const notify = useCallback((message: string) => setNotice({ message, n: Date.now() }), []);
  // Offline the itinerary is read-only (F30): details open, adding and editing don't.
  const online = useOnline();
  const open = useCallback((t: Open) => {
    if (t.kind === "detail" || navigator.onLine) setTarget(t);
  }, []);
  const close = useCallback(() => setTarget(null), []);
  const showDetail = useCallback((id: string) => setTarget({ kind: "detail", id }), []);
  const showEdit = useCallback((id: string) => setTarget({ kind: "edit", id }), []);
  const resolved = useMemo((): SheetTarget | null => {
    if (!target || target.kind === "add") return target;
    const item = items.find((i) => i.id === target.id);
    return item ? { kind: target.kind, item } : null;
  }, [target, items]);
  const [mode, setMode] = useState<Mode>("week");
  const zones = useMemo(() => dayZones(items, dates, tripZone), [items, dates, tripZone]);
  const zoneOf = (date: string) => zones[dates.indexOf(date)] ?? tripZone;

  // Keep the day in the address so a reload or shared link opens on it. Done here,
  // not in an effect, so revisiting the tab doesn't rewrite the address.
  const choose = (date: string) => {
    setSelected(date);
    const url = new URL(window.location.href);
    url.searchParams.set("day", date);
    window.history.replaceState(window.history.state, "", url);
  };

  const move = (days: number) => {
    const i = dates.indexOf(selected) + days;
    choose(dates[Math.min(dates.length - 1, Math.max(0, i))]);
  };

  const sheet = (
    <ItemSheet
      tripId={tripId}
      target={resolved}
      ideas={ideas}
      destinationZones={destinationZones}
      onClose={close}
      onEdit={showEdit}
      onSaved={showDetail}
      onNotice={notify}
    />
  );
  const toast = notice && <SavedToast key={notice.n} message={notice.message} />;
  const addOn = (date: string) => open({ kind: "add", date, zone: zoneOf(date) });

  if (!items.length) {
    return (
      <>
        <div className={s.phone}>
          <DayStrip dates={dates} today={today} selected={selected} onSelect={choose} />
        </div>
        <div className={s.empty}>
          <div className={s.badge}>
            <Icon name="calendar" size="xl" />
          </div>
          <h2 className="h2">No plans yet</h2>
          <p className="muted" style={{ margin: 0, maxWidth: 290 }}>
            {ideas.length
              ? `You’ve saved ${ideas.length} ${ideas.length === 1 ? "idea" : "ideas"}. Schedule a few to start building your days.`
              : "Add what you’ve booked or plan to do, and your days fill in here."}
          </p>
          {ideas.length > 0 ? (
            <>
              <Button style={{ marginTop: 6 }} disabled={!online} onClick={() => addOn(selected)}>
                Schedule an idea
              </Button>
              <Button variant="ghost" disabled={!online} onClick={() => addOn(selected)}>
                Or add an item
              </Button>
            </>
          ) : (
            <Button
              style={{ marginTop: 6 }}
              icon="plus"
              disabled={!online}
              onClick={() => addOn(selected)}
            >
              Add an item
            </Button>
          )}
        </div>
        {sheet}
        {toast}
      </>
    );
  }

  return (
    <OpenSheet.Provider value={open}>
      <PhoneDay
        items={items}
        dates={dates}
        tripDates={tripDates}
        today={today}
        selected={selected}
        onSelect={choose}
        onMove={move}
        zoneOf={zoneOf}
      />
      <LaptopBoard
        items={items}
        dates={dates}
        tripZone={tripZone}
        today={today}
        selected={selected}
        mode={mode}
        onMode={setMode}
        onMove={move}
        zoneOf={zoneOf}
      />
      {sheet}
      {toast}
    </OpenSheet.Provider>
  );
}

/* ---------- Phone: one day at a time (P-Itinerary) ---------- */

function PhoneDay({
  items,
  dates,
  tripDates,
  today,
  selected,
  onSelect,
  onMove,
  zoneOf,
}: {
  items: CalendarItem[];
  dates: string[];
  tripDates: [string, string];
  today: string;
  selected: string;
  onSelect: (d: string) => void;
  onMove: (n: number) => void;
  zoneOf: (d: string) => string;
}) {
  const zone = zoneOf(selected);
  const next = addDays(selected, 1);
  const nextZone = dates.includes(next) ? zoneOf(next) : zone;
  const dayNo = daysBetween(tripDates[0], selected) + 1;
  const tripLen = daysBetween(tripDates[0], tripDates[1]) + 1;
  const where = `${zoneCity(zone)} (${zoneAbbr(zone, selected)})`;
  const banners = bannersOn(items, selected);
  const segments = segmentsOn(items, selected);
  const [from, to] = dayHours(segments);

  const open = useContext(OpenSheet);
  const online = useOnline();
  const ago = useSavedAgo();
  const touch = useRef<{ x: number; y: number } | null>(null);

  return (
    <section className={s.phone} aria-label="Day view">
      <DayStrip dates={dates} today={today} selected={selected} onSelect={onSelect} />

      <div className={s.dayHead}>
        <div className="col sp" style={{ gap: 2 }}>
          <h2 className="h2" style={{ fontSize: 20 }}>
            {longDay.format(utc(selected))}
          </h2>
          {nextZone !== zone ? (
            <span className={`tiny ${s.zoneNote}`}>
              {zoneCity(zone)} time ({zoneAbbr(zone, selected)}) today · {zoneCity(nextZone)} (
              {zoneAbbr(nextZone, next)}) from {monthDay.format(utc(next))}
            </span>
          ) : (
            <span className="tiny muted">
              {dayNo >= 1 && dayNo <= tripLen ? `Day ${dayNo} of ${tripLen} · ` : ""}times in{" "}
              {where}
            </span>
          )}
          {/* S-Itinerary "Offline · read only": how fresh the saved copy is. */}
          {!online && ago && <span className="tiny muted">Offline copy · {ago}</span>}
        </div>
        <IconButton
          icon="chevronLeft"
          label="Previous day"
          look="bg"
          disabled={selected === dates[0]}
          onClick={() => onMove(-1)}
        />
        <IconButton
          icon="chevronRight"
          label="Next day"
          look="bg"
          disabled={selected === dates.at(-1)}
          onClick={() => onMove(1)}
        />
      </div>

      <div
        className={s.dayBody}
        onTouchStart={(e) => {
          const t = e.touches[0];
          touch.current = { x: t.clientX, y: t.clientY };
        }}
        onTouchEnd={(e) => {
          const start = touch.current;
          touch.current = null;
          if (!start) return;
          const t = e.changedTouches[0];
          const dx = t.clientX - start.x;
          if (Math.abs(dx) > 60 && Math.abs(dx) > 1.5 * Math.abs(t.clientY - start.y)) {
            onMove(dx < 0 ? 1 : -1);
          }
        }}
      >
        {banners.length > 0 && (
          <ul className={s.banners} aria-label="All day">
            {banners.map(({ item, label }) => (
              <li key={item.id}>
                <button
                  type="button"
                  className={s.banner}
                  style={tone(item)}
                  onClick={() => open({ kind: "detail", id: item.id })}
                >
                  <span className={s.ink}>
                    <Icon name={placeCategories[item.category].icon} size="s" />
                  </span>
                  <strong>{item.title}</strong>
                  <span className={`small sp ${s.soft}`}>{label}</span>
                  <span className={`tiny ${s.ink}`} style={{ fontWeight: 700 }}>
                    ALL DAY
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}

        <TimeGrid
          variant="phone"
          dates={[selected]}
          columns={[segments]}
          zones={[zone]}
          from={from}
          to={to}
          hour={PHONE_HOUR}
          labels={[`Plans for ${longDay.format(utc(selected))}`]}
        />
        {segments.length === 0 && (
          <p className={`small muted ${s.free}`}>Nothing at set times this day.</p>
        )}
      </div>
      <button
        type="button"
        className={`fab2 ${s.fab}`}
        aria-label={online ? "Add itinerary item" : `Add itinerary item · ${NEEDS_CONNECTION}`}
        disabled={!online}
        data-offline={online ? undefined : ""}
        onClick={() => open({ kind: "add", date: selected, zone })}
      >
        <Icon name="plus" size="l" />
      </button>
    </section>
  );
}

/** The trip's days to pick from: a strip, or past 14 days a compact grid (S-Long). */
function DayStrip({
  dates,
  today,
  selected,
  onSelect,
}: {
  dates: string[];
  today: string;
  selected: string;
  onSelect: (d: string) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const compact = dates.length > 14;

  // Keep the chosen day in view in the strip.
  useEffect(() => {
    ref.current
      ?.querySelector<HTMLElement>("[aria-pressed=true]")
      ?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [selected]);

  return (
    <div ref={ref} className={compact ? s.grid : s.strip} role="group" aria-label="Trip days">
      {dates.map((d) => (
        <button
          key={d}
          type="button"
          className={s.dayBtn}
          aria-pressed={d === selected}
          aria-label={`${shortDay.format(utc(d))}${d === today ? ", today" : ""}`}
          aria-current={d === today ? "date" : undefined}
          onClick={() => onSelect(d)}
        >
          {!compact && <span className={s.dow}>{weekday.format(utc(d))}</span>}
          <span className="num">{utc(d).getUTCDate()}</span>
          {!compact && (d === today ? <span className={s.dot} /> : <span style={{ height: 5 }} />)}
        </button>
      ))}
    </div>
  );
}

/* ---------- Laptop: day, week or whole trip (L-Itinerary) ---------- */

function LaptopBoard({
  items,
  dates,
  tripZone,
  today,
  selected,
  mode,
  onMode,
  onMove,
  zoneOf,
}: {
  items: CalendarItem[];
  dates: string[];
  tripZone: string;
  today: string;
  selected: string;
  mode: Mode;
  onMode: (m: Mode) => void;
  onMove: (n: number) => void;
  zoneOf: (d: string) => string;
}) {
  const open = useContext(OpenSheet);
  const online = useOnline();
  const shown = mode === "day" ? [selected] : mode === "week" ? weekOf(dates, selected) : dates;
  const columns = shown.map((d) => segmentsOn(items, d));
  const zones = shown.map(zoneOf);
  const [from, to] = hourRange(columns.flat(), 6, 24);
  const spans = bannerSpans(items, shown);
  const rows = spans.reduce((n, b) => Math.max(n, b.row + 1), 0);
  const step = mode === "day" ? 1 : 7;
  const first = shown[0];
  const last = shown.at(-1)!;
  const title = first === last ? longDay.format(utc(first)) : monthDayRange(first, last);
  const cols =
    mode === "trip"
      ? `56px repeat(${shown.length}, minmax(120px, 1fr))`
      : `56px repeat(${shown.length}, minmax(0, 1fr))`;

  return (
    <section className={s.laptop} aria-label="Calendar">
      <div className={s.toolbar}>
        {mode !== "trip" && (
          <IconButton
            icon="chevronLeft"
            label={mode === "day" ? "Previous day" : "Previous week"}
            look="bg"
            disabled={first === dates[0]}
            onClick={() => onMove(-step)}
          />
        )}
        <h2 className="h2" style={{ fontSize: 24 }}>
          {title}
        </h2>
        {mode !== "trip" && (
          <IconButton
            icon="chevronRight"
            label={mode === "day" ? "Next day" : "Next week"}
            look="bg"
            disabled={last === dates.at(-1)}
            onClick={() => onMove(step)}
          />
        )}
        <span className="small muted">Times shown in local time · zone noted where it changes</span>
        <span className="sp" />
        <div style={{ width: 300 }}>
          <Segmented
            label="Calendar view"
            value={mode}
            onChange={onMode}
            options={[
              { value: "day", label: "Day" },
              { value: "week", label: "Week" },
              { value: "trip", label: "Whole trip" },
            ]}
          />
        </div>
        <Button
          small
          icon="plus"
          disabled={!online}
          onClick={() => {
            const date = shown.includes(selected) ? selected : first;
            open({ kind: "add", date, zone: zoneOf(date) });
          }}
        >
          Add item
        </Button>
      </div>

      <div className={s.board}>
        <div style={{ minWidth: mode === "day" ? 0 : mode === "week" ? 900 : undefined }}>
          <div className={s.head} style={{ gridTemplateColumns: cols }}>
            <div />
            {shown.map((d, i) => {
              const prev = dates.indexOf(d) > 0 ? zoneOf(addDays(d, -1)) : tripZone;
              const changed = zones[i] !== prev;
              return (
                <div key={d} className={`col ${s.colHead}`} data-today={d === today || undefined}>
                  <span className="tiny muted" style={{ fontWeight: 700 }}>
                    {weekday.format(utc(d)).toUpperCase()}
                  </span>
                  <span className="disp num" style={{ fontSize: 24 }}>
                    {utc(d).getUTCDate()}
                  </span>
                  <span className={`tiny ${s.zoneNote}`} aria-hidden={!changed}>
                    {changed ? `${zoneCity(zones[i])} · ${zoneAbbr(zones[i], d)}` : "·"}
                  </span>
                </div>
              );
            })}
          </div>
          {rows > 0 && (
            <div className={s.head} style={{ gridTemplateColumns: cols }}>
              <div className="tiny muted" style={{ fontWeight: 700, paddingTop: 12 }}>
                ALL DAY
              </div>
              <ul
                className={s.spanList}
                aria-label="All day"
                style={{ gridTemplateRows: `repeat(${rows}, auto)` }}
              >
                {spans.map((b) => (
                  <li
                    key={b.item.id}
                    style={{ gridColumn: `${b.from + 1} / span ${b.span}`, gridRow: b.row + 1 }}
                  >
                    <button
                      type="button"
                      className={s.span}
                      style={tone(b.item)}
                      onClick={() => open({ kind: "detail", id: b.item.id })}
                    >
                      <Icon name={placeCategories[b.item.category].icon} size="s" />
                      <span style={{ color: "var(--ink)" }}>{b.item.title}</span>
                      {b.label && (
                        <span className="tiny" style={{ fontWeight: 600 }}>
                          {b.label}
                        </span>
                      )}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <TimeGrid
            variant="laptop"
            dates={shown}
            columns={columns}
            zones={zones}
            from={from}
            to={to}
            hour={LAPTOP_HOUR}
            today={today}
            cols={cols}
            labels={shown.map((d) => `Plans for ${longDay.format(utc(d))}`)}
          />
        </div>
      </div>
    </section>
  );
}

function monthDayRange(a: string, b: string) {
  const r = fmt({ month: "short", day: "numeric" })
    .formatRange(utc(a), utc(b))
    .replace(/[  ]/g, " ");
  return r.replace(/(\D)(\d+)–(\d+)$/, "$1$2 – $3");
}

/* ---------- The hour grid, shared ---------- */

function TimeGrid({
  variant,
  dates,
  columns,
  zones,
  from,
  to,
  hour,
  labels,
  today,
  cols,
}: {
  variant: "phone" | "laptop";
  dates: string[];
  columns: Segment[][];
  zones: string[];
  from: number;
  to: number;
  hour: number;
  labels: string[];
  today?: string;
  cols?: string;
}) {
  const now = useNow();
  const open = useContext(OpenSheet);
  // Tapping empty space adds an item there (F11), starting at the half hour tapped.
  const tapSlot = (e: MouseEvent<HTMLDivElement>, date: string, zone: string) => {
    if ((e.target as HTMLElement).closest("button, a")) return;
    const top = e.currentTarget.getBoundingClientRect().top;
    const { start, end } = slotTimes(from * 60 + ((e.clientY - top) / hour) * 60);
    open({ kind: "add", date, zone, start, end });
  };
  const hours = Array.from({ length: to - from + 1 }, (_, i) => from + i);
  const y = (min: number) => ((min - from * 60) / 60) * hour;
  const height = (to - from) * hour;

  return (
    <div className={variant === "phone" ? s.phoneGrid : s.laptopGrid} style={{ height }}>
      {hours.map((h) => (
        <div key={h} className={s.hourRow} style={{ top: y(h * 60) }} aria-hidden="true">
          <span className="tiny num muted">{fromMinutes(h * 60)}</span>
          <span className={s.hourLine} />
        </div>
      ))}

      <div className={s.cols} style={cols ? { gridTemplateColumns: cols } : undefined}>
        {cols && <div />}
        {dates.map((d, i) => {
          const zone = zones[i];
          const nowMin = now && todayIn(zone, now) === d ? minutesIn(zone, now) : null;
          return (
            <div
              key={d}
              className={s.col}
              data-today={d === today || undefined}
              onClick={(e) => tapSlot(e, d, zone)}
            >
              {nowMin !== null && nowMin >= from * 60 && nowMin <= to * 60 && (
                <div className={s.now} style={{ top: y(nowMin) }}>
                  {variant === "phone" && (
                    <span className={`tiny num ${s.nowTime}`}>
                      {fromMinutes(nowMin).replace(/^0/, "")}
                    </span>
                  )}
                  <span className={s.nowDot} />
                  <span className={s.nowLine} />
                </div>
              )}
              <ul aria-label={labels[i]} className={s.blocks}>
                {columns[i].map((seg) => (
                  <Block
                    key={seg.item.id}
                    seg={seg}
                    variant={variant}
                    dayZone={zone}
                    style={{
                      top: y(seg.start),
                      height: Math.max(y(seg.end) - y(seg.start) - 2, 24),
                      left: `${(seg.lane / seg.lanes) * 100}%`,
                      width: `calc(${100 / seg.lanes}% - ${variant === "laptop" ? 8 : 4}px)`,
                    }}
                  />
                ))}
              </ul>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Block({
  seg,
  variant,
  dayZone,
  style,
}: {
  seg: Segment;
  variant: "phone" | "laptop";
  dayZone: string;
  style: CSSProperties;
}) {
  const { item } = seg;
  const open = useContext(OpenSheet);
  const edit = () => open({ kind: "detail", id: item.id });
  const cat = placeCategories[item.category];
  const tag = showZoneTag(seg, dayZone) ? zoneAbbr(seg.zone, seg.date) : null;
  // The phone shows the whole item's times; the laptop shows this day's piece.
  const time = variant === "phone" ? itemTimeText(item) : segmentTimeText(seg);

  if (variant === "laptop") {
    return (
      <li className={s.slot} style={style}>
        <button
          type="button"
          className={`${s.block} ${s.blockL}`}
          style={tone(item)}
          onClick={edit}
        >
          <span className={`row ${s.ink}`} style={{ gap: 4 }}>
            <Icon name={cat.icon} size="s" />
            {tag && (
              <span className="tiny" style={{ fontWeight: 800 }}>
                {tag}
              </span>
            )}
          </span>
          <strong className={s.blockTitle}>{item.title}</strong>
          <span className="tiny num">{time}</span>
        </button>
      </li>
    );
  }

  return (
    <li className={s.slot} style={style}>
      <button type="button" className={s.block} style={tone(item)} onClick={edit}>
        <span className={s.ink} style={{ paddingTop: 1 }}>
          <Icon name={cat.icon} size="s" />
        </span>
        <span className="col sp" style={{ gap: 1, minWidth: 0 }}>
          <strong className={s.blockTitle}>{item.title}</strong>
          <span className="small num">{time}</span>
          {item.where && <span className={`small ${s.where}`}>{item.where}</span>}
        </span>
        {tag ? (
          <span className={`st ${s.zoneTag}`}>{tag}</span>
        ) : (
          item.status &&
          item.status !== "idea" && (
            <span className={s.pill}>
              <IdeaStatusPill status={item.status} />
            </span>
          )
        )}
      </button>
    </li>
  );
}
