"use client";

import {
  useActionState,
  useEffect,
  useId,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
} from "react";
import { Icon } from "@/components/icon";
import { SaveButton } from "@/components/offline";
import { Segmented } from "@/components/overlays";
import { Alert, Avatar, Button, TextInput } from "@/components/ui";
import { destinationPhotoUrl } from "@/lib/places";
import { shrinkImage } from "@/lib/shrink-image";
import { MAX_TRAVELERS, tripLengthText, type TripDestination } from "@/lib/trips";
import { createTrip, updateTrip, type CreateTripState } from "../actions";
import { DestinationPicker } from "./destination-picker";
import styles from "./new-trip.module.css";

type DateMode = "dates" | "undated";

type Zones = { zone: string; zones: string[] };
const noSubscribe = () => () => {};
const serverZoneList: Zones = { zone: "UTC", zones: ["UTC"] };
const serverZones = () => serverZoneList;
let deviceZoneList: Zones | undefined;
const deviceZones = () =>
  (deviceZoneList ??= {
    zone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
    zones: Intl.supportedValuesOf("timeZone"),
  });

/** A saved trip's values, to edit it with the same form (F31). */
export type EditableTrip = {
  id: string;
  title: string;
  destinations: TripDestination[];
  startDate: string | null;
  endDate: string | null;
  year: number;
  timeZone: string;
  coverUrl: string | null;
};

/** New trip (F6, P-NewTrip), or editing one from Trip settings when `trip` is given. */
export function NewTripForm({
  currentYear,
  presetYear,
  trip,
}: {
  currentYear: number;
  /** From "New trip in 2027": the default year for an undated trip. */
  presetYear?: number | null;
  trip?: EditableTrip;
}) {
  const save = trip ? updateTrip.bind(null, trip.id) : createTrip;
  const [state, action, pending] = useActionState<CreateTripState, FormData>(save, {});
  const errors = state.errors ?? {};

  const [destinations, setDestinations] = useState<TripDestination[]>(trip?.destinations ?? []);
  const [travelers, setTravelers] = useState<string[]>([]);
  const [dateMode, setDateMode] = useState<DateMode>(trip && !trip.startDate ? "undated" : "dates");
  const [startDate, setStartDate] = useState(trip?.startDate ?? "");
  const [endDate, setEndDate] = useState(trip?.endDate ?? "");
  // Each destination picked from Places brings its own zone. The trip starts in the
  // first one's, unless a zone is chosen by hand; else the saved zone, else the device's.
  const device = useSyncExternalStore(noSubscribe, deviceZones, serverZones);
  const zoned = destinations.filter((d) => d.timeZone);
  const first = zoned[0];
  const [handZone, setHandZone] = useState<string | null>(
    trip && trip.timeZone !== trip.destinations.find((d) => d.timeZone)?.timeZone
      ? trip.timeZone
      : null,
  );
  const timeZone = handZone ?? first?.timeZone ?? trip?.timeZone ?? device.zone;
  const tripZones = [...new Set(zoned.map((d) => d.timeZone!))];
  const otherZones = [timeZone, ...device.zones].filter(
    (z, i, all) => !tripZones.includes(z) && all.indexOf(z) === i,
  );
  const cityOf = (zone: string) =>
    zoned
      .filter((d) => d.timeZone === zone)
      .map((d) => d.name.split(", ")[0])
      .join(", ");
  const [cover, setCover] = useState<{ file: File; url: string } | null>(null);
  const [coverError, setCoverError] = useState<string | null>(null);
  const [savedCoverRemoved, setSavedCoverRemoved] = useState(false);
  const savedCover = trip?.coverUrl && !savedCoverRemoved && !cover ? trip.coverUrl : null;

  // Without an upload, the trip shows its first picked destination's photo.
  const [noPhotoFor, setNoPhotoFor] = useState<string | null>(null);
  const photoPlace = destinations.find((d) => d.googlePlaceId);
  const placePhoto =
    photoPlace?.googlePlaceId && photoPlace.googlePlaceId !== noPhotoFor
      ? {
          id: photoPlace.googlePlaceId,
          url: destinationPhotoUrl(photoPlace.googlePlaceId),
          name: photoPlace.name.split(", ")[0],
        }
      : null;

  useEffect(
    () => () => {
      if (cover) URL.revokeObjectURL(cover.url);
    },
    [cover],
  );

  async function pickCover(file: File | undefined) {
    setCoverError(null);
    if (!file) return;
    try {
      const small = await shrinkImage(file);
      setCover({ file: small, url: URL.createObjectURL(small) });
    } catch {
      setCoverError("Couldn’t read that photo. Try a JPEG or PNG.");
    }
  }

  const submit = (form: FormData) => {
    if (cover) form.set("cover", cover.file);
    return action(form);
  };

  const length = dateMode === "dates" ? tripLengthText(startDate, endDate || startDate) : null;
  const fileUnder = trip?.year ?? presetYear ?? currentYear;
  const years = [
    ...new Set([...Array.from({ length: 8 }, (_, i) => currentYear - 1 + i), fileUnder]),
  ].sort((a, b) => a - b);

  return (
    <form action={submit} className={styles.form} noValidate>
      <div className={styles.body}>
        {errors.form && <Alert title={errors.form} />}

        <div className="field">
          <label htmlFor="trip-title">Trip name</label>
          <TextInput
            id="trip-title"
            name="title"
            required
            maxLength={120}
            placeholder="Portugal with the Crew"
            defaultValue={trip?.title}
            autoComplete="off"
            {...invalid("trip-title", errors.title)}
          />
          <FieldError id="trip-title" message={errors.title} />
        </div>

        <DestinationPicker destinations={destinations} onChange={setDestinations} />

        <fieldset className={styles.group}>
          <legend className="flabel">When</legend>
          <Segmented<DateMode>
            label="Dates"
            value={dateMode}
            onChange={setDateMode}
            options={[
              { value: "dates", label: "Dates" },
              { value: "undated", label: "No dates yet" },
            ]}
          />
          <input type="hidden" name="dateMode" value={dateMode} />
          {dateMode === "dates" ? (
            <>
              <div className={styles.two}>
                <div className="field">
                  <label htmlFor="trip-start" className="tiny">
                    Start
                  </label>
                  <TextInput
                    id="trip-start"
                    name="startDate"
                    type="date"
                    className="num"
                    value={startDate}
                    onChange={(e) => {
                      setStartDate(e.target.value);
                      if (endDate && endDate < e.target.value) setEndDate("");
                    }}
                    {...invalid("trip-start", errors.startDate)}
                  />
                </div>
                <div className="field">
                  <label htmlFor="trip-end" className="tiny">
                    End
                  </label>
                  <TextInput
                    id="trip-end"
                    name="endDate"
                    type="date"
                    className="num"
                    min={startDate || undefined}
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    {...invalid("trip-end", errors.endDate)}
                  />
                </div>
              </div>
              <FieldError id="trip-start" message={errors.startDate} />
              <FieldError id="trip-end" message={errors.endDate} />
              {length && <span className="small muted">{length}</span>}
            </>
          ) : (
            <div className="field">
              <label htmlFor="trip-year" className="tiny">
                File it under
              </label>
              <select
                id="trip-year"
                name="year"
                className="input"
                defaultValue={fileUnder}
                {...invalid("trip-year", errors.year)}
              >
                {years.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
              <FieldError id="trip-year" message={errors.year} />
              <span className="small muted">Add dates whenever you know them.</span>
            </div>
          )}
        </fieldset>

        {!trip && (
          <NameList
            label="Travelers"
            inputLabel="Add a traveler"
            placeholder="Add a name"
            names={travelers}
            onChange={setTravelers}
            fieldName="traveler"
            people
            max={MAX_TRAVELERS}
            error={errors.travelers}
          />
        )}

        <div className="field">
          <label htmlFor="trip-tz">Time zone</label>
          <select
            id="trip-tz"
            name="timeZone"
            className="input"
            value={timeZone}
            onChange={(e) => setHandZone(e.target.value)}
            {...invalid("trip-tz", errors.timeZone)}
          >
            {tripZones.length > 0 ? (
              <>
                <optgroup label="This trip’s destinations">
                  {tripZones.map((z) => (
                    <option key={z} value={z}>
                      {`${cityOf(z)} · ${z.replace(/_/g, " ")}`}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="All time zones">
                  {otherZones.map((z) => (
                    <option key={z} value={z}>
                      {z.replace(/_/g, " ")}
                    </option>
                  ))}
                </optgroup>
              </>
            ) : (
              otherZones.map((z) => (
                <option key={z} value={z}>
                  {z.replace(/_/g, " ")}
                </option>
              ))
            )}
          </select>
          <FieldError id="trip-tz" message={errors.timeZone} />
          <span className="small muted">
            {!handZone && first ? `From ${first.name}. ` : ""}
            {tripZones.length > 1
              ? "The itinerary starts in this zone and follows your flights and places into the others."
              : "Times in the itinerary use this zone."}
          </span>
          {handZone && first && handZone !== first.timeZone && (
            <button
              type="button"
              className={`small ${styles.linkish}`}
              onClick={() => setHandZone(null)}
            >
              Use {first.name.split(", ")[0]}’s time zone
            </button>
          )}
        </div>

        <div className="field">
          <span className="flabel">Cover photo</span>
          {savedCover && (
            <div className="card row" style={{ padding: 8, gap: 12 }}>
              {/* eslint-disable-next-line @next/next/no-img-element -- private file served by /files */}
              <img src={savedCover} alt="" className={styles.thumb} />
              <span className="col sp" style={{ gap: 2 }}>
                <strong className="small">Current photo</strong>
                <span className="tiny muted">Saved privately with the trip</span>
              </span>
              <button
                type="button"
                className="iconbtn"
                aria-label="Remove cover photo"
                onClick={() => setSavedCoverRemoved(true)}
              >
                <Icon name="close" size="s" />
              </button>
            </div>
          )}
          {savedCoverRemoved && !cover && <input type="hidden" name="removeCover" value="1" />}
          {!cover && !savedCover && placePhoto && (
            <div className="card row" style={{ padding: 8, gap: 12 }}>
              {/* eslint-disable-next-line @next/next/no-img-element -- served by /place-photo */}
              <img
                src={placePhoto.url}
                alt=""
                className={styles.thumb}
                onError={() => setNoPhotoFor(placePhoto.id)}
              />
              <span className="col sp" style={{ gap: 2 }}>
                <strong className="small">From Google Places</strong>
                <span className="tiny muted">
                  A photo of {placePhoto.name}, your first destination
                </span>
              </span>
            </div>
          )}
          {cover && (
            <div className="card row" style={{ padding: 8, gap: 12 }}>
              {/* eslint-disable-next-line @next/next/no-img-element -- local preview of an unsaved file */}
              <img src={cover.url} alt="" className={styles.thumb} />
              <span className="col sp" style={{ gap: 2 }}>
                <strong className="small">Your photo</strong>
                <span className="tiny muted">Saved privately with the trip</span>
              </span>
              <button
                type="button"
                className="iconbtn"
                aria-label="Remove cover photo"
                onClick={() => setCover(null)}
              >
                <Icon name="close" size="s" />
              </button>
            </div>
          )}
          <label className={`btn sec sm ${styles.upload}`}>
            <Icon name="image" size="s" />
            {cover || savedCover ? "Choose another photo" : "Upload my own"}
            <input
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={(e) => {
                pickCover(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </label>
          <FieldError id="trip-cover" message={coverError ?? errors.cover} />
          {!cover && !savedCover && !placePhoto && (
            <span className="small muted">
              Optional. Pick a destination from the search to use a photo of it.
            </span>
          )}
        </div>
      </div>

      <div className={styles.footer}>
        <SaveButton pending={pending}>
          {trip ? (pending ? "Saving…" : "Save changes") : pending ? "Creating…" : "Create trip"}
        </SaveButton>
      </div>
    </form>
  );
}

function invalid(id: string, message?: string) {
  return message
    ? { "aria-invalid": true as const, "aria-describedby": `${id}-error`, state: "error" as const }
    : {};
}

function FieldError({ id, message }: { id: string; message?: string | null }) {
  if (!message) return null;
  return (
    <span id={`${id}-error`} className="small" style={{ color: "var(--err)" }}>
      {message}
    </span>
  );
}

/** Chips with remove buttons, plus a text box to add more (travelers). */
function NameList({
  label,
  inputLabel,
  placeholder,
  names,
  onChange,
  fieldName,
  people,
  max = 30,
  error,
}: {
  label: string;
  inputLabel: string;
  placeholder: string;
  names: string[];
  onChange: (names: string[]) => void;
  fieldName: string;
  people?: boolean;
  max?: number;
  error?: string;
}) {
  const [draft, setDraft] = useState("");
  const inputId = useId();
  const full = names.length >= max;

  function add() {
    const name = draft.trim().replace(/\s+/g, " ");
    const taken = [...names, ...(people ? ["Me"] : [])].some(
      (n) => n.toLowerCase() === name.toLowerCase(),
    );
    if (name && !taken && !full) onChange([...names, name]);
    setDraft("");
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter") {
      e.preventDefault(); // add the name instead of submitting the form
      add();
    }
  }

  return (
    <fieldset className={styles.group}>
      <legend className="flabel">{label}</legend>
      {(people || names.length > 0) && (
        <ul className={styles.chips}>
          {people && (
            <li className="pchip" style={{ paddingRight: 14 }}>
              <Avatar person={{ name: "Me", isMe: true }} />
              Me
            </li>
          )}
          {names.map((name, i) => (
            <li key={name} className={people ? "pchip" : "fchip"} style={{ paddingRight: 4 }}>
              {people && <Avatar person={{ name, colorIndex: i }} />}
              {name}
              <input type="hidden" name={fieldName} value={name} />
              <button
                type="button"
                className={`iconbtn ${styles.remove}`}
                aria-label={`Remove ${name}`}
                onClick={() => onChange(names.filter((n) => n !== name))}
              >
                <Icon name="close" size="s" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="row" style={{ gap: 8 }}>
        <div className={styles.addInput}>
          <input
            id={inputId}
            className="input"
            aria-label={inputLabel}
            placeholder={placeholder}
            value={draft}
            disabled={full}
            autoComplete="off"
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={onKeyDown}
          />
        </div>
        <Button variant="sec" small onClick={add} disabled={!draft.trim() || full}>
          Add
        </Button>
      </div>
      {error && (
        <span className="small" style={{ color: "var(--err)" }}>
          {error}
        </span>
      )}
    </fieldset>
  );
}
