"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useId, useState } from "react";
import { Icon } from "@/components/icon";
import { SaveButton } from "@/components/offline";
import { Alert, IconButton } from "@/components/ui";
import { saveItem, type ItemState } from "@/app/trips/item-actions";
import type { IdeaRow } from "@/data/ideas";
import type { CalendarItem } from "@/lib/itinerary";
import { shortArea } from "@/lib/places";
import { clashes, openCheck, type ScheduleDay } from "@/lib/schedule";
import s from "./idea-detail.module.css";

const fmt = (iso: string, o: Intl.DateTimeFormatOptions) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-US", { ...o, timeZone: "UTC" });
export const dayLabel = (iso: string) =>
  fmt(iso, { weekday: "short", month: "short", day: "numeric" });

/** Schedule an idea (F10, P-Schedule): pick a day and time; it becomes an itinerary item. */
export function ScheduleForm({
  tripId,
  idea,
  days,
  items,
  today,
  tripZone,
  onClose,
}: {
  tripId: string;
  idea: IdeaRow;
  days: ScheduleDay[];
  items: CalendarItem[];
  today: string;
  tripZone: string;
  onClose: () => void;
}) {
  const uid = useId();
  const router = useRouter();
  const town = shortArea(idea.address);
  const here = (d: ScheduleDay) => !!town && !!d.city && d.city === town;
  const away = (d: ScheduleDay) => !!town && !!d.city && d.city !== town;
  const [date, setDate] = useState(
    () =>
      (days.find((d) => here(d) && d.date >= today) ?? days.find((d) => d.date >= today) ?? days[0])
        ?.date ?? today,
  );
  const [start, setStart] = useState("10:00");
  const [end, setEnd] = useState("11:00");
  const [state, action, pending] = useActionState(
    saveItem.bind(null, tripId, null),
    {} as ItemState,
  );
  const errors = state.errors ?? {};
  const zone = days.find((d) => d.date === date)?.zone ?? tripZone;

  useEffect(() => {
    if (state.done) router.push(`/trips/${tripId}?day=${date}`);
    // Only on a new save.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.done]);

  const hereDays = days.filter(here);
  const dimmed = hereDays.length > 0 && days.some(away);
  const timesOk = /^\d\d:\d\d$/.test(start);
  const open = timesOk ? openCheck(idea.hours, date, start, end) : null;
  const clash = timesOk ? clashes(items, date, start, end) : [];
  const fine = clash.length === 0 && (open === null || open.state === "open");
  const noteText = [
    open?.state === "open" && `Open then (${open.text})`,
    open?.state === "outside" && `Outside opening hours (${open.text})`,
    open?.state === "closed" && `Closed on ${fmt(date, { weekday: "long" })}s`,
    clash.length
      ? `Overlaps ${clash.map((c) => c.title).join(", ")}`
      : timesOk && "nothing else scheduled",
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <form action={action} className="col" style={{ gap: 14 }} noValidate>
      <div className="row">
        <h2 className="h2 sp" style={{ margin: 0 }}>
          Schedule {idea.name}
        </h2>
        <IconButton icon="close" label="Close" onClick={onClose} />
      </div>
      {errors.form && <Alert title={errors.form} />}

      <input type="hidden" name="title" value={idea.name} />
      <input type="hidden" name="category" value={idea.category} />
      <input type="hidden" name="startDate" value={date} />
      <input type="hidden" name="endDate" value={date} />
      <input type="hidden" name="timeZone" value={zone} />
      <input type="hidden" name="ideaId" value={idea.id} />

      {days.length ? (
        <div className="col" style={{ gap: 6 }}>
          <span className="flabel" id={`${uid}day`}>
            Day
          </span>
          <div className={s.days} role="group" aria-labelledby={`${uid}day`}>
            {days.map((d) => (
              <button
                key={d.date}
                type="button"
                aria-pressed={d.date === date}
                className={`${s.day} ${dimmed && away(d) ? s.dim : ""}`}
                onClick={() => setDate(d.date)}
              >
                <span className="sr-only">
                  {dayLabel(d.date)}
                  {d.city && `, ${d.city}`}
                </span>
                <span aria-hidden="true">{fmt(d.date, { weekday: "short" })}</span>
                <span aria-hidden="true" className="num">
                  {fmt(d.date, { day: "numeric" })}
                </span>
                {d.city && (
                  <span aria-hidden="true" className={s.dayCity}>
                    {d.city}
                  </span>
                )}
              </button>
            ))}
          </div>
          {errors.startDate && <Err uid={uid} id="date" text={errors.startDate} />}
        </div>
      ) : (
        <div className="field">
          <label htmlFor={`${uid}date`}>Day</label>
          <input
            id={`${uid}date`}
            type="date"
            className="input num"
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
          {errors.startDate && <Err uid={uid} id="date" text={errors.startDate} />}
        </div>
      )}

      <div className={s.times}>
        <div className="field">
          <label className="tiny" htmlFor={`${uid}start`}>
            Starts
          </label>
          <input
            id={`${uid}start`}
            name="startTime"
            type="time"
            className={`input num ${errors.startTime ? "errb" : ""}`}
            value={start}
            onChange={(e) => setStart(e.target.value)}
          />
          {errors.startTime && <Err uid={uid} id="start" text={errors.startTime} />}
        </div>
        <div className="field">
          <label className="tiny" htmlFor={`${uid}end`}>
            Ends
          </label>
          <input
            id={`${uid}end`}
            name="endTime"
            type="time"
            className={`input num ${errors.endTime ? "errb" : ""}`}
            value={end}
            onChange={(e) => setEnd(e.target.value)}
          />
          {errors.endTime && <Err uid={uid} id="end" text={errors.endTime} />}
        </div>
      </div>

      {noteText && (
        <div className={fine ? "note-ok" : "note-warn"} role="status">
          <Icon name={fine ? "check" : "warning"} size="s" />
          {noteText[0].toUpperCase() + noteText.slice(1)}
        </div>
      )}
      {dimmed && (
        <div className="note-warn">
          <Icon name="pin" size="s" />
          You’re in {town} {rangeText(hereDays.map((d) => d.date))} — other days are dimmed.
        </div>
      )}
      <p className="small muted" style={{ margin: 0 }}>
        The idea becomes <strong>Planned</strong> and stays linked to the itinerary item.
      </p>
      <SaveButton pending={pending}>Add to {dayLabel(date)}</SaveButton>
    </form>
  );
}

function Err({ uid, id, text }: { uid: string; id: string; text: string }) {
  return (
    <span id={`${uid}${id}-error`} className="small" style={{ color: "var(--err)" }}>
      {text}
    </span>
  );
}

/** "Thu, Jun 17 – Sat, Jun 19", or "on Thu, Jun 17". */
function rangeText(dates: string[]) {
  if (dates.length === 1) return `on ${dayLabel(dates[0])}`;
  return `${dayLabel(dates[0])} – ${dayLabel(dates.at(-1)!)}`;
}
