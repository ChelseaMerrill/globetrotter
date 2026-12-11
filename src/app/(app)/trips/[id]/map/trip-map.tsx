"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Icon } from "@/components/icon";
import { OnlineButtonLink, useOnline } from "@/components/offline";
import { Sheet } from "@/components/overlays";
import { IconButton, Stamp } from "@/components/ui";
import { placeCategories, type PlaceCategory } from "@/lib/categories";
import {
  byTown,
  filterPlaces,
  placeWhen,
  sortPlaces,
  type LatLng,
  type MapFilter,
  type MapPlace,
} from "@/lib/map";
import { directionsUrl } from "@/lib/places";
import { IdeaPhoto, StatusPill } from "../ideas/idea-bits";
import { ExportForm } from "./export-sheet";
import { GoogleCanvas } from "./google-canvas";
import { MapPin } from "./map-pin";
import { SketchCanvas } from "./sketch-canvas";
import s from "./map.module.css";

export type CanvasProps = {
  places: MapPlace[];
  selected: string | null;
  onSelect: (id: string | null) => void;
  me: LatLng | null;
  /** Changes on each "near me" to recenter. */
  focus: (LatLng & { n: number }) | null;
};

export type MapSetup =
  { kind: "google"; apiKey: string; mapId: string } | { kind: "sketch"; note?: string };

type Locate = "idle" | "denied" | "unavailable";

const detailsHref = (tripId: string, p: MapPlace) =>
  p.kind === "idea" ? `/trips/${tripId}/ideas/${p.id}` : `/trips/${tripId}?day=${p.startDate}`;

/** Trip map (F26–F28, P-Map, L-Map, S-Map). */
export function TripMap({
  tripId,
  title,
  places,
  setup,
}: {
  tripId: string;
  title: string;
  places: MapPlace[];
  setup: MapSetup;
}) {
  const [exporting, setExporting] = useState(false);
  const exportSheet = (
    <Sheet open={exporting} onClose={() => setExporting(false)} label="Export to Google My Maps">
      {exporting && (
        <ExportForm title={title} places={places} onClose={() => setExporting(false)} />
      )}
    </Sheet>
  );
  const exportButton = places.length > 0 && (
    <button
      type="button"
      className="iconbtn bg"
      aria-label="Export to Google My Maps"
      onClick={() => setExporting(true)}
    >
      <Icon name="download" />
    </button>
  );
  const online = useOnline();
  const [filter, setFilter] = useState<MapFilter>("all");
  const [selected, setSelected] = useState<string | null>(null);
  const [me, setMe] = useState<LatLng | null>(null);
  const [focus, setFocus] = useState<CanvasProps["focus"]>(null);
  const [locate, setLocate] = useState<Locate>("idle");
  const [legend, setLegend] = useState(false);

  const shown = sortPlaces(filterPlaces(places, filter));
  const current = shown.find((p) => p.id === selected) ?? null;
  const scheduled = places.filter((p) => p.kind === "item").length;

  // Show the dot straight away if location is already allowed (never prompt unasked).
  useEffect(() => {
    let live = true;
    navigator.permissions
      ?.query({ name: "geolocation" })
      .then((p) => {
        if (live && p.state === "granted")
          navigator.geolocation.getCurrentPosition((pos) =>
            setMe({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
          );
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);

  function nearMe() {
    if (!("geolocation" in navigator)) return setLocate("unavailable");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const here = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setMe(here);
        setFocus({ ...here, n: Date.now() });
        setLocate("idle");
      },
      (err) => setLocate(err.code === err.PERMISSION_DENIED ? "denied" : "unavailable"),
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  }

  const canvas: CanvasProps = { places: shown, selected, onSelect: setSelected, me, focus };

  const mapLayout = (
    <div className={s.layout}>
      <div className={s.wrap}>
        {setup.kind === "google" ? (
          <GoogleCanvas {...canvas} apiKey={setup.apiKey} mapId={setup.mapId} />
        ) : (
          <SketchCanvas {...canvas} note={setup.note} />
        )}

        {places.length > 0 && (
          <div className={s.chips} role="group" aria-label="Show">
            {(
              [
                ["all", `All · ${places.length}`],
                ["scheduled", `Scheduled · ${scheduled}`],
                ["ideas", `Ideas · ${places.length - scheduled}`],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                className={`fchip ${filter === k ? "on" : ""}`}
                aria-pressed={filter === k}
                onClick={() => {
                  setFilter(k);
                  setSelected(null);
                }}
              >
                {label}
              </button>
            ))}
          </div>
        )}

        <div className={s.controls}>
          <button type="button" className="iconbtn bg" aria-label="Near me" onClick={nearMe}>
            <Icon name="locate" />
          </button>
          <button
            type="button"
            className="iconbtn bg"
            aria-label="Legend"
            aria-expanded={legend}
            onClick={() => setLegend((v) => !v)}
          >
            <Icon name="info" />
          </button>
          {exportButton}
        </div>

        {legend && <Legend onClose={() => setLegend(false)} />}

        <div className={s.bottom}>
          {locate !== "idle" && (
            <div className={`card ${s.sheet}`} role="alert">
              <div className="row">
                <Icon name="locate" />
                <strong className="sp">
                  {locate === "denied" ? "Location is off" : "Couldn’t find you"}
                </strong>
                <IconButton icon="close" label="Dismiss" onClick={() => setLocate("idle")} />
              </div>
              <p className="small muted" style={{ margin: 0 }}>
                {locate === "denied"
                  ? "Turn on location for Globetrotter in your browser settings to see where you are and use “near me”."
                  : "Your location isn’t available right now. Try again in a moment."}
              </p>
            </div>
          )}
          {places.length === 0 ? (
            <div className={`card ${s.sheet} ${s.empty}`}>
              <div className={s.emptyIcon}>
                <Icon name="map" size="xl" />
              </div>
              <h2 className="h2" style={{ margin: 0 }}>
                Nothing on the map yet
              </h2>
              <p className="muted" style={{ margin: 0 }}>
                Places appear here as you add ideas and itinerary items.
              </p>
              <OnlineButtonLink href={`/trips/${tripId}/ideas/new`} icon="plus">
                Add an idea
              </OnlineButtonLink>
            </div>
          ) : (
            current && <Preview tripId={tripId} place={current} onClose={() => setSelected(null)} />
          )}
        </div>
      </div>

      {places.length > 0 && (
        <aside className={`card ${s.aside}`} aria-label="Places">
          <div className="row">
            <h2 className="h2 sp" style={{ margin: 0 }}>
              Places
            </h2>
            <span className="small muted">{shown.length}</span>
          </div>
          {(["item", "idea"] as const).map((kind) => {
            const list = shown.filter((p) => p.kind === kind);
            if (!list.length) return null;
            return (
              <div key={kind} className="col" style={{ gap: 2 }}>
                <p className="lbl">{kind === "item" ? "Scheduled · solid" : "Ideas · dashed"}</p>
                {list.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className={s.listRow}
                    aria-pressed={p.id === selected}
                    onClick={() => setSelected(p.id)}
                  >
                    <MapPin category={p.category} idea={p.kind === "idea"} />
                    <span className="col sp" style={{ gap: 0, minWidth: 0 }}>
                      <strong className="small">{p.name}</strong>
                      <span className="tiny muted">{placeWhen(p)}</span>
                    </span>
                    <Icon name="chevronRight" size="s" />
                  </button>
                ))}
              </div>
            );
          })}
        </aside>
      )}
    </div>
  );

  // The export sheet stays put when the connection drops, so it keeps its choices.
  return (
    <>
      {online ? (
        mapLayout
      ) : (
        <OfflineList tripId={tripId} places={places} exportButton={exportButton} />
      )}
      {exportSheet}
    </>
  );
}

function Preview({
  tripId,
  place,
  onClose,
}: {
  tripId: string;
  place: MapPlace;
  onClose: () => void;
}) {
  return (
    <section className={`card ${s.sheet}`} aria-label={`${place.name} preview`}>
      <div className="row" style={{ alignItems: "flex-start" }}>
        <IdeaPhoto photoRef={place.photoRef} category={place.category} className={s.thumb} />
        <div className="col sp" style={{ gap: 3, minWidth: 0 }}>
          <div className="row" style={{ gap: 6 }}>
            <Stamp kind="place" category={place.category} />
            {place.kind === "idea" && <StatusPill status="idea" />}
          </div>
          <strong>{place.name}</strong>
          <span className="small muted">{placeWhen(place, true)}</span>
        </div>
        <IconButton icon="close" label="Close preview" onClick={onClose} />
      </div>
      <div className="row" style={{ gap: 8 }}>
        <a
          className="btn pri sm"
          href={directionsUrl({ name: place.name, googlePlaceId: place.googlePlaceId })}
          target="_blank"
          rel="noreferrer"
        >
          <Icon name="navigate" size="s" />
          Navigate
        </a>
        <Link className="btn sec sm" href={detailsHref(tripId, place)}>
          Open details
        </Link>
      </div>
    </section>
  );
}

function Legend({ onClose }: { onClose: () => void }) {
  return (
    <section className={`card ${s.legend}`} aria-label="Legend">
      <div className="row">
        <strong className="sp">Legend</strong>
        <IconButton icon="close" label="Close legend" onClick={onClose} />
      </div>
      <div className="row small" style={{ gap: 8 }}>
        <MapPin category="sight" />
        Scheduled
        <MapPin category="sight" idea />
        Idea
      </div>
      <ul className={s.legendList}>
        {(Object.keys(placeCategories) as PlaceCategory[]).map((c) => (
          <li key={c} className="row small" style={{ gap: 8 }}>
            <MapPin category={c} />
            {placeCategories[c].label}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Offline (S-Map): the map needs a connection, so list the places by town. */
function OfflineList({
  tripId,
  places,
  exportButton,
}: {
  tripId: string;
  places: MapPlace[];
  exportButton: React.ReactNode;
}) {
  return (
    <div className="col" style={{ gap: 14 }}>
      <div className={s.offlineHead}>
        <p className="small muted sp" style={{ margin: 0 }}>
          The map needs a connection. Here are your places.
        </p>
        {exportButton}
      </div>
      {byTown(sortPlaces(places)).map((g) => (
        <section key={g.town} className="col" style={{ gap: 8 }} aria-label={g.town}>
          <p className="lbl" style={{ margin: 0 }}>
            {g.town} · {g.places.length} {g.places.length === 1 ? "place" : "places"}
          </p>
          {g.places.map((p) => (
            <Link key={p.id} href={detailsHref(tripId, p)} className={`card row ${s.offlineRow}`}>
              <Stamp kind="place" category={p.category} />
              <span className="col sp" style={{ gap: 0, minWidth: 0 }}>
                <strong className="small">{p.name}</strong>
                <span className="tiny muted">
                  {placeWhen(p)}
                  {p.address && ` · ${p.address.split(",")[0]}`}
                </span>
              </span>
            </Link>
          ))}
        </section>
      ))}
      {places.length === 0 && <p className="muted">No places on this trip yet.</p>}
    </div>
  );
}
