"use client";

import { useActionState, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Icon } from "@/components/icon";
import { SaveButton } from "@/components/offline";
import { Segmented, Sheet } from "@/components/overlays";
import { Alert, Button, IconButton, Stamp, TextInput } from "@/components/ui";
import { saveItem, type ItemState } from "@/app/trips/item-actions";
import { placeCategories, type PlaceCategory } from "@/lib/categories";
import { zoneAbbr, zoneCity, type CalendarItem } from "@/lib/itinerary";
import { MAX_CONFIRMATION, MAX_LINKS, MAX_NOTES, MAX_TITLE } from "@/lib/items";
import { ItemDetail } from "./item-detail";
import s from "./itinerary.module.css";

export type OpenIdea = { id: string; name: string; category: PlaceCategory };

/** What the sheet opens with: a new item on a day (maybe at a tapped time), or an item to edit. */
export type SheetTarget =
  | { kind: "add"; date: string; zone: string; start?: string; end?: string }
  | { kind: "edit"; item: CalendarItem }
  | { kind: "detail"; item: CalendarItem };

const utc = (iso: string) => new Date(`${iso}T00:00:00Z`);
const dayLabel = new Intl.DateTimeFormat("en-US", {
  weekday: "short",
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

const noSubscribe = () => () => {};
// Snapshots must be stable between renders, so build each list once.
let zoneList: string[] | undefined;
const allZones = () => (zoneList ??= Intl.supportedValuesOf("timeZone"));
const NO_ZONES: string[] = [];
const noZones = () => NO_ZONES;

/** Add to itinerary (P-AddItem): a bottom sheet on the phone, centered on laptop. */
export function ItemSheet({
  tripId,
  target,
  ideas,
  destinationZones = [],
  onClose,
  onEdit,
  onSaved,
  onNotice,
}: {
  tripId: string;
  target: SheetTarget | null;
  ideas: OpenIdea[];
  destinationZones?: { zone: string; label: string }[];
  onClose: () => void;
  /** Detail → edit form. */
  onEdit: (id: string) => void;
  /** After saving an edit: back to the item's detail. */
  onSaved: (id: string) => void;
  /** A success toast: "Item saved", "Item deleted". */
  onNotice: (message: string) => void;
}) {
  const label = !target
    ? "Itinerary item"
    : target.kind === "add"
      ? `Add to ${dayLabel.format(utc(target.date))}`
      : target.kind === "edit"
        ? `Edit ${target.item.title}`
        : target.item.title;
  return (
    <Sheet open={!!target} onClose={onClose} label={label}>
      {target?.kind === "detail" && (
        <ItemDetail
          key={target.item.id}
          tripId={tripId}
          item={target.item}
          onEdit={() => onEdit(target.item.id)}
          onClose={onClose}
          onDeleted={() => {
            onNotice("Item deleted");
            onClose();
          }}
        />
      )}
      {target && target.kind !== "detail" && (
        <ItemForm
          key={target.kind === "edit" ? target.item.id : `${target.date}${target.start}`}
          tripId={tripId}
          target={target}
          title={label}
          ideas={ideas}
          destinationZones={destinationZones}
          onDone={() => {
            onNotice("Item saved");
            if (target.kind === "edit") onSaved(target.item.id);
            else onClose();
          }}
        />
      )}
    </Sheet>
  );
}

function ItemForm({
  tripId,
  target,
  title,
  ideas,
  destinationZones,
  onDone,
}: {
  tripId: string;
  target: Exclude<SheetTarget, { kind: "detail" }>;
  title: string;
  ideas: OpenIdea[];
  destinationZones: { zone: string; label: string }[];
  onDone: () => void;
}) {
  const item = target.kind === "edit" ? target.item : null;
  const [state, action, pending] = useActionState(
    saveItem.bind(null, tripId, item?.id ?? null),
    {} as ItemState,
  );
  const errors = state.errors ?? {};

  // Once per save, whatever re-renders follow.
  const handled = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (!state.done || handled.current === state.done) return;
    handled.current = state.done;
    onDone();
  }, [state.done, onDone]);

  const startZone = item?.timeZone ?? (target.kind === "add" ? target.zone : "UTC");
  const [idea, setIdea] = useState<OpenIdea | null>(null);
  const [name, setName] = useState(item?.title ?? "");
  const [category, setCategory] = useState<PlaceCategory>(item?.category ?? "other");
  const [allDay, setAllDay] = useState(item ? item.allDay || !item.startTime : false);
  const [startDate, setStartDate] = useState(
    item?.startDate ?? (target.kind === "add" ? target.date : ""),
  );
  const [endDate, setEndDate] = useState(item?.endDate ?? startDate);
  // Controlled, so a failed save keeps what was typed (forms reset after an action).
  const [startTime, setStartTime] = useState(
    item?.startTime ?? (target.kind === "add" ? (target.start ?? "") : ""),
  );
  const [endTime, setEndTime] = useState(
    item?.endTime ?? (target.kind === "add" ? (target.end ?? "") : ""),
  );
  const [notes, setNotes] = useState(item?.notes ?? "");
  const [confirmation, setConfirmation] = useState(item?.confirmationNo ?? "");
  const [links, setLinks] = useState(
    (item?.links ?? []).map((l, i) => ({ key: i, label: l.label, url: l.url })),
  );
  const setLink = (key: number, change: Partial<{ label: string; url: string }>) =>
    setLinks((ls) => ls.map((l) => (l.key === key ? { ...l, ...change } : l)));
  const [zone, setZone] = useState(startZone);
  const [endZone, setEndZone] = useState(item?.endTimeZone ?? startZone);
  const zones = useSyncExternalStore(noSubscribe, allZones, noZones);
  const tripZones = destinationZones.map((z) => z.zone);
  const zoneOptions = [...new Set([zone, endZone, ...zones])].filter((z) => !tripZones.includes(z));
  const options = destinationZones.length ? (
    <>
      <optgroup label="This trip’s destinations">
        {destinationZones.map((z) => (
          <option key={z.zone} value={z.zone}>
            {`${z.label} · ${z.zone}`}
          </option>
        ))}
      </optgroup>
      <optgroup label="All time zones">
        {zoneOptions.map((z) => (
          <option key={z}>{z}</option>
        ))}
      </optgroup>
    </>
  ) : (
    zoneOptions.map((z) => <option key={z}>{z}</option>)
  );

  const pick = (i: OpenIdea | null) => {
    setIdea(i);
    if (i) {
      setName(i.name);
      setCategory(i.category);
    }
  };

  const zoneText =
    endZone !== zone
      ? `${zoneCity(zone)} (${zoneAbbr(zone, startDate || "2000-01-01")}) → ${zoneCity(endZone)} (${zoneAbbr(endZone, endDate || startDate || "2000-01-01")})`
      : `${zoneCity(zone)} (${zoneAbbr(zone, startDate || "2000-01-01")})`;
  const showIdeas = !item && !idea && ideas.length > 0;

  return (
    <form action={action} className={s.sheetForm} noValidate>
      <div className="row">
        <h2 className="h2 sp">{title}</h2>
        <IconButton icon="close" label="Close" onClick={onDone} />
      </div>

      {errors.form && <Alert title={errors.form} />}

      {!allDay && (
        <div className={s.two}>
          <div className="field">
            <label className="tiny" htmlFor="item-start">
              Starts
            </label>
            <TextInput
              id="item-start"
              name="startTime"
              type="time"
              className="num"
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              {...invalid("item-start", errors.startTime)}
            />
          </div>
          <div className="field">
            <label className="tiny" htmlFor="item-end">
              Ends
            </label>
            <TextInput
              id="item-end"
              name="endTime"
              type="time"
              className="num"
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
              {...invalid("item-end", errors.endTime)}
            />
          </div>
        </div>
      )}
      <FieldError id="item-start" message={errors.startTime} />
      <FieldError id="item-end" message={errors.endTime} />

      <div className="field">
        <label htmlFor="item-title">Place or title</label>
        <TextInput
          id="item-title"
          name="title"
          required
          maxLength={MAX_TITLE}
          placeholder="Belém Tower, dinner at Ramiro…"
          autoComplete="off"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            if (idea && e.target.value !== idea.name) setIdea(null);
          }}
          {...invalid("item-title", errors.title)}
        />
        <FieldError id="item-title" message={errors.title} />
        <span className="tiny muted">
          Place search arrives with Google Places; type a title for now.
        </span>
      </div>
      <input type="hidden" name="ideaId" value={idea?.id ?? ""} />

      {showIdeas && (
        <>
          <p className="lbl" style={{ marginTop: 4 }}>
            From your ideas · not scheduled yet
          </p>
          <ul className={`card ${s.ideaList}`} aria-label="Ideas to schedule">
            {ideas.map((i) => (
              <li key={i.id}>
                <button type="button" onClick={() => pick(i)}>
                  <Stamp kind="place" category={i.category} />
                  <strong className="sp">{i.name}</strong>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      {idea && (
        <div className={`row card ${s.picked}`}>
          <Stamp kind="place" category={idea.category} />
          <span className="small sp">Scheduling your idea</span>
          <IconButton icon="close" label="Don’t use this idea" onClick={() => pick(null)} />
        </div>
      )}

      <fieldset className={s.group}>
        <legend className="flabel">Category</legend>
        <div className={s.chips}>
          {(Object.keys(placeCategories) as PlaceCategory[]).map((c) => (
            <label key={c} className={`fchip ${category === c ? "on" : ""}`}>
              <input
                type="radio"
                name="category"
                value={c}
                checked={category === c}
                onChange={() => setCategory(c)}
                className="sr-only"
              />
              <Icon name={placeCategories[c].icon} size="s" />
              {placeCategories[c].label}
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className={s.group}>
        <legend className="flabel">When</legend>
        <Segmented
          label="Timing"
          value={allDay ? "allDay" : "timed"}
          onChange={(v) => setAllDay(v === "allDay")}
          options={[
            { value: "timed", label: "At a time" },
            { value: "allDay", label: "All day" },
          ]}
        />
        <input type="hidden" name="allDay" value={allDay ? "1" : "0"} />
        <div className={s.two}>
          <div className="field">
            <label className="tiny" htmlFor="item-date">
              Date
            </label>
            <TextInput
              id="item-date"
              name="startDate"
              type="date"
              className="num"
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                if (endDate < e.target.value) setEndDate(e.target.value);
              }}
              {...invalid("item-date", errors.startDate)}
            />
          </div>
          <div className="field">
            <label className="tiny" htmlFor="item-until">
              Until
            </label>
            <TextInput
              id="item-until"
              name="endDate"
              type="date"
              className="num"
              min={startDate || undefined}
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              {...invalid("item-until", errors.endDate)}
            />
          </div>
        </div>
        <FieldError id="item-date" message={errors.startDate} />
        <FieldError id="item-until" message={errors.endDate} />
      </fieldset>

      {!allDay && (
        <details className={s.zones} open={!!errors.timeZone || !!errors.endTimeZone}>
          <summary className="small">
            Times in {zoneText} · <span className={s.change}>Change</span>
          </summary>
          <div className={s.two}>
            <div className="field">
              <label className="tiny" htmlFor="item-zone">
                Starts in
              </label>
              <select
                id="item-zone"
                name="timeZone"
                className="input"
                value={zone}
                onChange={(e) => {
                  if (endZone === zone) setEndZone(e.target.value);
                  setZone(e.target.value);
                }}
              >
                {options}
              </select>
            </div>
            <div className="field">
              <label className="tiny" htmlFor="item-endzone">
                Ends in
              </label>
              <select
                id="item-endzone"
                name="endTimeZone"
                className="input"
                value={endZone}
                onChange={(e) => setEndZone(e.target.value)}
              >
                {options}
              </select>
            </div>
          </div>
          <span className="tiny muted">For flights: the end time is in the arrival zone.</span>
        </details>
      )}
      {allDay && <input type="hidden" name="timeZone" value={zone} />}
      <FieldError id="item-zone" message={errors.timeZone ?? errors.endTimeZone} />

      <div className="field">
        <label htmlFor="item-confirmation">Confirmation number</label>
        <TextInput
          id="item-confirmation"
          name="confirmationNo"
          className="num"
          maxLength={MAX_CONFIRMATION}
          autoComplete="off"
          placeholder="GYG-88213-PT"
          value={confirmation}
          onChange={(e) => setConfirmation(e.target.value)}
          {...invalid("item-confirmation", errors.confirmationNo)}
        />
        <FieldError id="item-confirmation" message={errors.confirmationNo} />
      </div>

      <fieldset className={s.group}>
        <legend className="flabel">Booking links</legend>
        {links.map((l, i) => (
          <div key={l.key} className={s.linkRow}>
            <TextInput
              name="linkLabel"
              aria-label={`Link ${i + 1} name`}
              placeholder="Manage booking"
              maxLength={80}
              value={l.label}
              onChange={(e) => setLink(l.key, { label: e.target.value })}
            />
            <TextInput
              name="linkUrl"
              type="url"
              inputMode="url"
              aria-label={`Link ${i + 1} address`}
              placeholder="https://…"
              value={l.url}
              onChange={(e) => setLink(l.key, { url: e.target.value })}
            />
            <IconButton
              icon="close"
              label={`Remove link ${i + 1}`}
              onClick={() => setLinks((ls) => ls.filter((x) => x.key !== l.key))}
            />
          </div>
        ))}
        <FieldError id="item-links" message={errors.links} />
        {links.length < MAX_LINKS && (
          <Button
            variant="ghost"
            small
            icon="link"
            onClick={() =>
              setLinks((ls) => [
                ...ls,
                { key: Math.max(-1, ...ls.map((x) => x.key)) + 1, label: "", url: "" },
              ])
            }
          >
            Add a link
          </Button>
        )}
      </fieldset>

      <div className="field">
        <label htmlFor="item-notes">Notes</label>
        <textarea
          id="item-notes"
          name="notes"
          className={`input ${s.notes}`}
          maxLength={MAX_NOTES}
          rows={3}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Tickets at the side door, ask for the terrace…"
          {...invalidAttrs("item-notes", errors.notes)}
        />
        <FieldError id="item-notes" message={errors.notes} />
      </div>

      <SaveButton pending={pending}>
        {pending ? "Saving…" : item ? "Save changes" : "Add to itinerary"}
      </SaveButton>
    </form>
  );
}

function invalidAttrs(id: string, message?: string) {
  return message ? { "aria-invalid": true as const, "aria-describedby": `${id}-error` } : {};
}

function invalid(id: string, message?: string) {
  return message ? { ...invalidAttrs(id, message), state: "error" as const } : {};
}

function FieldError({ id, message }: { id: string; message?: string | null }) {
  if (!message) return null;
  return (
    <span id={`${id}-error`} className="small" style={{ color: "var(--err)" }}>
      {message}
    </span>
  );
}
