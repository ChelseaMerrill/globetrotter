"use client";

import { useEffect, useRef, useState } from "react";
import { cluster, projector, type MapPlace } from "@/lib/map";
import { shortArea } from "@/lib/places";
import type { CanvasProps } from "./trip-map";
import { MapPin } from "./map-pin";
import s from "./map.module.css";

/** Pins closer than this (px) share a bubble. */
const CLUSTER_PX = 34;

/**
 * A plain map without streets: pins placed by their coordinates. Used in tests
 * and when no Google Maps key is set up. Nearby pins merge into a bubble;
 * tapping it zooms to them.
 */
export function SketchCanvas({
  places,
  selected,
  onSelect,
  me,
  note,
}: CanvasProps & { note?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 390, h: 600 });
  const [zoom, setZoom] = useState<string[] | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => {
      const { width, height } = e.contentRect;
      if (width && height) setSize({ w: width, h: height });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Zoomed in on a bubble's places, or the whole trip (and you, if known).
  const inView = zoom ? places.filter((p) => zoom.includes(p.id)) : places;
  const fit = inView.length ? inView : places;
  const at = projector([...fit, ...(me && !zoom ? [me] : [])], size.w / size.h);
  const placed = places.map((p) => {
    const f = at(p);
    return { place: p, x: f.x * size.w, y: f.y * size.h };
  });
  // Once zoomed in, every pin shows on its own.
  const groups = zoom ? placed.map((p) => [p]) : cluster(placed, CLUSTER_PX);

  return (
    <div className={s.sketch} onClick={(e) => e.target === e.currentTarget && onSelect(null)}>
      {/* Pins stay clear of the chips and buttons on top of the map. */}
      <div
        ref={ref}
        className={s.sketchArea}
        onClick={(e) => e.target === e.currentTarget && onSelect(null)}
      >
        {groups.map((g) => {
          if (g.length === 1) {
            const { place: p, x, y } = g[0];
            return (
              <button
                key={p.id}
                type="button"
                className={s.pinButton}
                style={{ left: x, top: y, zIndex: p.id === selected ? 3 : 2 }}
                aria-label={`${p.name}${p.kind === "idea" ? ", idea" : ""}`}
                aria-pressed={p.id === selected}
                onClick={() => onSelect(p.id === selected ? null : p.id)}
              >
                <MapPin
                  category={p.category}
                  idea={p.kind === "idea"}
                  selected={p.id === selected}
                />
              </button>
            );
          }
          const x = g.reduce((t, p) => t + p.x, 0) / g.length;
          const y = g.reduce((t, p) => t + p.y, 0) / g.length;
          const town = commonTown(g.map((p) => p.place));
          return (
            <button
              key={g.map((p) => p.place.id).join()}
              type="button"
              className={s.bubble}
              style={{ left: x, top: y }}
              aria-label={`${town ? `${town}: ` : ""}${g.length} places`}
              onClick={() => {
                onSelect(null);
                setZoom(g.map((p) => p.place.id));
              }}
            >
              {g.length}
            </button>
          );
        })}
        {me && (
          <span
            className={`me-dot ${s.meDot}`}
            role="img"
            aria-label="You are here"
            style={{ left: `${at(me).x * 100}%`, top: `${at(me).y * 100}%` }}
          />
        )}
      </div>
      {zoom && (
        <button
          type="button"
          className={`fchip ${s.wholeTrip}`}
          onClick={() => {
            setZoom(null);
            onSelect(null);
          }}
        >
          Whole trip
        </button>
      )}
      {note && <span className={`tiny muted ${s.sketchNote}`}>{note}</span>}
    </div>
  );
}

function commonTown(places: MapPlace[]) {
  const towns = new Set(places.map((p) => shortArea(p.address)));
  return towns.size === 1 ? [...towns][0] : null;
}
