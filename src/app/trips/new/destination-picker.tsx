"use client";

import { useEffect, useId, useState, type KeyboardEvent } from "react";
import { Icon } from "@/components/icon";
import { Button } from "@/components/ui";
import type { DestinationSearch } from "@/data/places";
import type { TripDestination } from "@/lib/trips";
import { findDestinations, pickDestination } from "../actions";
import styles from "./new-trip.module.css";

const MAX = 30;
const newSession = () => crypto.randomUUID();

/**
 * Destinations (F6): search Google Places for a city, region or country and
 * pick one, or add the words as typed when nothing fits or Places is down.
 */
export function DestinationPicker({
  destinations,
  onChange,
  onTimeZone,
}: {
  destinations: TripDestination[];
  onChange: (destinations: TripDestination[]) => void;
  /** The picked place's IANA zone, to suggest the trip's time zone. */
  onTimeZone: (zone: string, from: TripDestination) => void;
}) {
  const uid = useId();
  const listId = `${uid}-list`;
  const [draft, setDraft] = useState("");
  const [session, setSession] = useState(newSession);
  const [active, setActive] = useState(0);
  const [open, setOpen] = useState(false);
  const [picking, setPicking] = useState<string | null>(null);
  const full = destinations.length >= MAX;

  // Results are kept with the query they were for; anything else is still loading.
  const wanted = draft.trim();
  const [fetched, setFetched] = useState<{ q: string; result: DestinationSearch } | null>(null);
  const result = fetched?.q === wanted ? fetched.result : null;
  const hits = result?.ok ? result.hits : [];
  useEffect(() => {
    if (wanted.length < 2) return;
    let live = true;
    const t = setTimeout(async () => {
      const r = await findDestinations(wanted, session).catch((): DestinationSearch => ({
        ok: false,
        reason: "unavailable",
      }));
      if (live) setFetched({ q: wanted, result: r });
    }, 300);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [wanted, session]);

  const showList = open && wanted.length >= 2 && !full;
  const options = hits.length;

  function add(d: TripDestination) {
    const taken = destinations.some((x) => x.name.toLowerCase() === d.name.toLowerCase());
    if (!taken && !full) onChange([...destinations, d]);
    setDraft("");
    setActive(0);
    setOpen(false);
  }

  function addAsTyped() {
    const name = wanted.replace(/\s+/g, " ");
    if (name) add({ name });
  }

  async function pick(hit: { googlePlaceId: string; name: string }) {
    setPicking(hit.googlePlaceId);
    const r = await pickDestination(hit.googlePlaceId, hit.name, session).catch(() => null);
    setPicking(null);
    setSession(newSession()); // a pick ends the billing session
    // If details don't arrive, keep the name and place id: the rest can come later.
    const d = r?.ok ? r.destination : { googlePlaceId: hit.googlePlaceId, name: hit.name };
    add(d);
    if (r?.ok && r.timeZone) onTimeZone(r.timeZone, d);
  }

  /** Enter or Add: the highlighted suggestion when there is one, else the words as typed. */
  function commit() {
    if (picking) return;
    if (hits[active]) void pick(hits[active]);
    else addAsTyped();
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter") {
      e.preventDefault(); // add the destination instead of submitting the form
      commit();
    } else if (e.key === "ArrowDown" && options) {
      e.preventDefault();
      setOpen(true);
      setActive((a) => (a + 1) % options);
    } else if (e.key === "ArrowUp" && options) {
      e.preventDefault();
      setOpen(true);
      setActive((a) => (a - 1 + options) % options);
    } else if (e.key === "Escape" && showList) {
      e.preventDefault();
      setOpen(false);
    }
  }

  return (
    <fieldset className={styles.group}>
      <legend className="flabel">Destinations</legend>
      {destinations.length > 0 && (
        <ul className={styles.chips}>
          {destinations.map((d) => (
            <li key={d.name} className="fchip" style={{ paddingRight: 4 }}>
              {d.googlePlaceId && <Icon name="pin" size="s" />}
              {d.name}
              <input type="hidden" name="destination" value={JSON.stringify(d)} />
              <button
                type="button"
                className={`iconbtn ${styles.remove}`}
                aria-label={`Remove ${d.name}`}
                onClick={() => onChange(destinations.filter((x) => x !== d))}
              >
                <Icon name="close" size="s" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className={styles.combo}>
        <div className="row" style={{ gap: 8 }}>
          <div className={styles.addInput}>
            <Icon name="search" size="s" />
            <input
              className="input"
              role="combobox"
              aria-label="Add a city or country"
              aria-autocomplete="list"
              aria-expanded={showList && options > 0}
              aria-controls={listId}
              aria-activedescendant={showList && hits[active] ? `${uid}-opt-${active}` : undefined}
              placeholder="Add a city or country"
              value={draft}
              disabled={full}
              autoComplete="off"
              onChange={(e) => {
                setDraft(e.target.value);
                setActive(0);
                setOpen(true);
              }}
              onFocus={() => setOpen(true)}
              onBlur={() => setOpen(false)}
              onKeyDown={onKeyDown}
            />
          </div>
          <Button variant="sec" small onClick={commit} disabled={!wanted || full || !!picking}>
            Add
          </Button>
        </div>

        {showList && (
          <div className={styles.suggest}>
            {options > 0 && (
              <ul id={listId} role="listbox" aria-label="Destinations from Google Places">
                {hits.map((h, i) => (
                  <li
                    key={h.googlePlaceId}
                    id={`${uid}-opt-${i}`}
                    role="option"
                    aria-selected={i === active}
                    aria-busy={picking === h.googlePlaceId}
                    className={styles.option}
                    // Keep focus in the input so the list stays open until the pick lands.
                    onMouseDown={(e) => e.preventDefault()}
                    onMouseEnter={() => setActive(i)}
                    onClick={() => !picking && void pick(h)}
                  >
                    <Icon name="pin" size="s" />
                    <span className="col sp">
                      <strong>{h.name.split(", ")[0]}</strong>
                      {h.detail && <span className="tiny muted">{h.detail}</span>}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <p className="tiny muted" role="status" style={{ margin: 0 }}>
              {!result
                ? "Searching…"
                : !result.ok
                  ? result.reason === "not-set-up"
                    ? "Place search isn’t set up yet. Press Add to keep it as typed."
                    : "Google Places isn’t responding. Press Add to keep it as typed."
                  : options === 0
                    ? "No matching places. Press Add to keep it as typed."
                    : "Results from Google Places"}
            </p>
          </div>
        )}
      </div>
    </fieldset>
  );
}
