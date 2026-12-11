"use client";

import { useActionState, useEffect, useId, useState } from "react";
import { Icon } from "@/components/icon";
import { SaveButton } from "@/components/offline";
import { Alert, Button } from "@/components/ui";
import { findPlaces, pickPlace, saveIdea, type IdeaState } from "@/app/trips/idea-actions";
import type { DetailsResult, SearchResult } from "@/data/places";
import { placeCategories, type PlaceCategory } from "@/lib/categories";
import { MAX_IDEA_NAME, MAX_IDEA_NOTES } from "@/lib/ideas";
import { placePhotoUrl, priceLabel, siteLabel } from "@/lib/places";
import s from "./add-idea.module.css";

type Picked = Extract<DetailsResult, { ok: true }>;
type Search = { state: "idle" } | { state: "loading" } | SearchResult;

/** Add idea (F8, P-AddIdea): search Google Places, pick, add notes, save. */
export function AddIdea({ tripId }: { tripId: string }) {
  const uid = useId();
  const [state, action, pending] = useActionState(saveIdea.bind(null, tripId), {} as IdeaState);
  const errors = state.errors ?? {};
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<Picked | null>(null);
  const [byName, setByName] = useState(false);
  const [picking, setPicking] = useState<string | null>(null);
  const [pickError, setPickError] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [category, setCategory] = useState<PlaceCategory | "">("");
  const [notes, setNotes] = useState("");

  // Results are kept with the query (and attempt) they were for; anything else is loading.
  const wanted = query.trim();
  const [attempt, setAttempt] = useState(0);
  const searchKey = `${attempt}:${wanted}`;
  const [fetched, setFetched] = useState<{ key: string; result: SearchResult } | null>(null);
  const search: Search = !wanted
    ? { state: "idle" }
    : fetched?.key === searchKey
      ? fetched.result
      : { state: "loading" };
  useEffect(() => {
    if (!wanted || picked || byName) return;
    let live = true;
    const t = setTimeout(async () => {
      const result = await findPlaces(tripId, wanted).catch((): SearchResult => ({
        ok: false,
        reason: "unavailable",
      }));
      if (live) setFetched({ key: `${attempt}:${wanted}`, result });
    }, 350);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [tripId, wanted, attempt, picked, byName]);

  async function pick(googlePlaceId: string) {
    setPickError(null);
    setPicking(googlePlaceId);
    const r = await pickPlace(googlePlaceId).catch((): DetailsResult => ({
      ok: false,
      reason: "unavailable",
    }));
    setPicking(null);
    if (!r.ok) {
      setPickError("Couldn’t load that place. Check your connection and try again.");
      return;
    }
    setPicked(r);
    setName(r.place.name);
    setCategory(r.suggested);
  }

  function addByName() {
    setByName(true);
    setName(wanted);
    setCategory("");
  }

  function backToSearch() {
    setPicked(null);
    setByName(false);
  }

  const editing = picked || byName;
  const place = picked?.place;
  const meta = place
    ? [
        place.rating !== null ? `★ ${place.rating.toFixed(1)}` : null,
        priceLabel(place.priceLevel),
      ].filter(Boolean)
    : [];

  return (
    <form action={action} className={s.screen} noValidate>
      <header className="topbar">
        <a
          className="iconbtn"
          href={`/trips/${tripId}/ideas`}
          aria-label="Close"
          onClick={(e) => {
            if (window.history.length > 1) {
              e.preventDefault();
              window.history.back();
            }
          }}
        >
          <Icon name="close" />
        </a>
        <h1 className="h3 sp" style={{ textAlign: "center", fontSize: 17 }}>
          Add idea
        </h1>
        <span style={{ width: 44 }} />
      </header>

      <main className={s.body}>
        {errors.form && <Alert title={errors.form} />}

        {!editing && (
          <>
            <div className={`input ${s.search}`}>
              <Icon name="search" />
              <input
                type="search"
                aria-label="Search places"
                placeholder="Search a restaurant, sight, tour…"
                value={query}
                autoFocus
                onChange={(e) => setQuery(e.target.value)}
              />
              {query && (
                <button
                  type="button"
                  className="iconbtn"
                  aria-label="Clear search"
                  onClick={() => setQuery("")}
                >
                  <Icon name="close" size="s" />
                </button>
              )}
            </div>
            {pickError && <Alert title={pickError} />}

            {"state" in search && search.state === "loading" && (
              <p className="small muted" role="status">
                Searching…
              </p>
            )}
            {"ok" in search && search.ok && search.hits.length > 0 && (
              <>
                <ul className={s.results} aria-label="Places">
                  {search.hits.map((h) => (
                    <li key={h.googlePlaceId}>
                      <button
                        type="button"
                        className={s.hit}
                        disabled={!!picking}
                        aria-busy={picking === h.googlePlaceId}
                        onClick={() => void pick(h.googlePlaceId)}
                      >
                        <Icon name="pin" />
                        <span className="col sp">
                          <strong>{h.name}</strong>
                          {h.address && <span className="small muted">{h.address}</span>}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
                <p className="tiny muted" style={{ margin: 0, textAlign: "right" }}>
                  Results from Google Places
                </p>
              </>
            )}
            {"ok" in search && !search.ok && (
              <>
                {/* S-Ideas "Error · Places search failed". */}
                <Alert
                  title={
                    search.reason === "not-set-up"
                      ? "Place search isn’t set up yet"
                      : "Google Places isn’t responding"
                  }
                  action={
                    search.reason === "unavailable" && (
                      <Button
                        variant="sec"
                        small
                        icon="retry"
                        onClick={() => setAttempt((a) => a + 1)}
                      >
                        Retry
                      </Button>
                    )
                  }
                >
                  You can still save it by name and add details later.
                </Alert>
                <Button variant="sec" block onClick={addByName}>
                  Save “{wanted}” as text only
                </Button>
              </>
            )}
            {"ok" in search && search.ok && (
              <div className={s.fallback}>
                {search.hits.length === 0 ? (
                  <p className="small" style={{ margin: 0 }}>
                    No places found for “{wanted}”.
                  </p>
                ) : null}
                <button type="button" className="btn ghost sm" onClick={addByName}>
                  <Icon name="plus" size="s" />
                  {search.hits.length ? "Not listed? " : ""}Add “{wanted}” by name
                </button>
              </div>
            )}
          </>
        )}

        {editing && (
          <>
            <button type="button" className={`btn ghost sm ${s.change}`} onClick={backToSearch}>
              <Icon name="chevronLeft" size="s" />
              {place ? "Pick a different place" : "Search Google Places"}
            </button>

            {place ? (
              <section className={s.place} aria-label="Place details">
                {place.photoRef ? (
                  // eslint-disable-next-line @next/next/no-img-element -- served by our own photo route
                  <img src={placePhotoUrl(place.photoRef)} alt="" className={s.photo} />
                ) : (
                  <span
                    className={`${s.photo} ${s.noPhoto} c-${placeCategories[category || "other"].tone}`}
                  >
                    <Icon name={placeCategories[category || "other"].icon} size="xl" />
                  </span>
                )}
                <div className="col sp" style={{ gap: 4, minWidth: 0 }}>
                  <strong className="disp" style={{ fontSize: 20, fontWeight: 600 }}>
                    {place.name}
                  </strong>
                  {meta.length > 0 && <span className="small muted">{meta.join(" · ")}</span>}
                  {place.address && <span className="small muted">{place.address}</span>}
                  {place.website && (
                    <a
                      className={`small ${s.site}`}
                      href={place.website}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {siteLabel(place.website)}
                    </a>
                  )}
                  {place.hours && (
                    <details className="small">
                      <summary>Opening hours</summary>
                      <ul className={s.hours}>
                        {place.hours.map((h) => (
                          <li key={h}>{h}</li>
                        ))}
                      </ul>
                    </details>
                  )}
                </div>
              </section>
            ) : (
              <div className="field">
                <label htmlFor={`${uid}name`}>Name</label>
                <input
                  id={`${uid}name`}
                  className={`input ${errors.name ? "errb" : ""}`}
                  value={name}
                  maxLength={MAX_IDEA_NAME}
                  aria-invalid={!!errors.name}
                  aria-describedby={errors.name ? `${uid}name-err` : undefined}
                  onChange={(e) => setName(e.target.value)}
                />
                {errors.name && (
                  <span id={`${uid}name-err`} className="small" style={{ color: "var(--err)" }}>
                    {errors.name}
                  </span>
                )}
              </div>
            )}

            <div className="field">
              <span className="flabel" id={`${uid}cat`}>
                Category
              </span>
              <div className="row wrap" style={{ gap: 8 }}>
                <label
                  className={`stamp c-${placeCategories[category || "other"].tone} ${s.pick}`}
                  data-empty={!category}
                >
                  {category ? (
                    <>
                      <Icon name={placeCategories[category].icon} size="s" />
                      {placeCategories[category].label}
                    </>
                  ) : (
                    "Pick one"
                  )}
                  <Icon name="chevronDown" size="s" />
                  <select
                    aria-labelledby={`${uid}cat`}
                    value={category}
                    onChange={(e) => setCategory(e.target.value as PlaceCategory)}
                  >
                    {!category && <option value="">Pick one</option>}
                    {Object.entries(placeCategories).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v.label}
                      </option>
                    ))}
                  </select>
                </label>
                {picked && category === picked.suggested && (
                  <span className="tiny muted">suggested from Google</span>
                )}
              </div>
              {errors.category && (
                <span className="small" style={{ color: "var(--err)" }}>
                  {errors.category}
                </span>
              )}
            </div>

            <div className="field">
              <label htmlFor={`${uid}notes`}>Your notes</label>
              <textarea
                id={`${uid}notes`}
                className={`lined hand ${s.notes}`}
                value={notes}
                maxLength={MAX_IDEA_NOTES}
                placeholder="recommended by Sam, book 2 weeks ahead…"
                onChange={(e) => setNotes(e.target.value)}
              />
              {errors.notes && (
                <span className="small" style={{ color: "var(--err)" }}>
                  {errors.notes}
                </span>
              )}
            </div>

            <input type="hidden" name="name" value={name} />
            <input type="hidden" name="category" value={category} />
            <input type="hidden" name="notes" value={notes} />
            <input type="hidden" name="placeId" value={picked?.placeId ?? ""} />
          </>
        )}
      </main>

      {editing && (
        <div className={s.footer}>
          <SaveButton pending={pending}>Save idea</SaveButton>
        </div>
      )}
    </form>
  );
}
