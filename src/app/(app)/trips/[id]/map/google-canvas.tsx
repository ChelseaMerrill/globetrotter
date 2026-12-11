"use client";

import { AdvancedMarker, APIProvider, Map, useMap } from "@vis.gl/react-google-maps";
import { useEffect } from "react";
import { boundsOf } from "@/lib/map";
import type { CanvasProps } from "./trip-map";
import { MapPin } from "./map-pin";
import s from "./map.module.css";

/** The Google map (F26): fitted to the trip's places, with our own pins. */
export function GoogleCanvas({
  apiKey,
  mapId,
  places,
  selected,
  onSelect,
  me,
  focus,
}: CanvasProps & { apiKey: string; mapId: string }) {
  const b = boundsOf(places.length ? places : me ? [me] : []);
  // A lone place still needs a little room around it.
  const pad = 0.01;
  const bounds = b && {
    north: b.north + pad,
    south: b.south - pad,
    east: b.east + pad,
    west: b.west - pad,
    padding: 56,
  };
  return (
    <APIProvider apiKey={apiKey}>
      <Map
        className={s.google}
        mapId={mapId}
        {...(bounds
          ? { defaultBounds: bounds }
          : { defaultCenter: { lat: 20, lng: 0 }, defaultZoom: 2 })}
        gestureHandling="greedy"
        disableDefaultUI
        clickableIcons={false}
        onClick={() => onSelect(null)}
      >
        {places.map((p) => (
          <AdvancedMarker
            key={p.id}
            position={p}
            title={`${p.name}${p.kind === "idea" ? ", idea" : ""}`}
            zIndex={p.id === selected ? 3 : 2}
            onClick={() => onSelect(p.id === selected ? null : p.id)}
          >
            <MapPin category={p.category} idea={p.kind === "idea"} selected={p.id === selected} />
          </AdvancedMarker>
        ))}
        {me && (
          <AdvancedMarker position={me} title="You are here" anchorLeft="-50%" anchorTop="-50%">
            <span className={`me-dot ${s.meDotMarker}`} />
          </AdvancedMarker>
        )}
        <Follow focus={focus} />
      </Map>
    </APIProvider>
  );
}

/** Recenter on "near me". */
function Follow({ focus }: { focus: CanvasProps["focus"] }) {
  const map = useMap();
  useEffect(() => {
    if (!map || !focus) return;
    map.panTo(focus);
    map.setZoom(Math.max(map.getZoom() ?? 0, 14));
  }, [map, focus]);
  return null;
}
