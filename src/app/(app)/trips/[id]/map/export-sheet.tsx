"use client";

import { useState } from "react";
import { Icon } from "@/components/icon";
import { Button, IconButton } from "@/components/ui";
import { buildKml, kmlFileName } from "@/lib/kml";
import type { MapPlace } from "@/lib/map";
import s from "./map.module.css";

/** Export to Google My Maps (F29, P-MapExport): a KML file built right here, so it works offline too. */
export function ExportForm({
  title,
  places,
  onClose,
}: {
  title: string;
  places: MapPlace[];
  onClose: () => void;
}) {
  const scheduled = places.filter((p) => p.kind === "item").length;
  const ideas = places.length - scheduled;
  const [include, setInclude] = useState({ items: scheduled > 0, ideas: ideas > 0 });
  const file = kmlFileName(title);
  const none = !(include.items && scheduled) && !(include.ideas && ideas);

  function download() {
    const blob = new Blob([buildKml(title, places, include)], {
      type: "application/vnd.google-earth.kml+xml",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = file;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const option = (key: "items" | "ideas", label: string, count: number) => (
    <label className={s.option}>
      <input
        type="checkbox"
        checked={include[key]}
        disabled={count === 0}
        onChange={(e) => setInclude((v) => ({ ...v, [key]: e.target.checked }))}
      />
      <span className={`check ${include[key] ? "on" : ""}`} aria-hidden="true">
        {include[key] && <Icon name="check" size="s" />}
      </span>
      <span className="sp">{label}</span>
      <span className="small muted">{count}</span>
    </label>
  );

  return (
    <div className="col" style={{ gap: 14 }}>
      <div className="row">
        <h2 className="h2 sp" style={{ margin: 0 }}>
          Export to Google My Maps
        </h2>
        <IconButton icon="close" label="Close" onClick={onClose} />
      </div>
      <p className="small muted" style={{ margin: 0 }}>
        Downloads a KML file with your places, colored by category.
      </p>
      <fieldset className={s.options}>
        <legend className="sr-only">Include</legend>
        {option("items", "Itinerary places", scheduled)}
        {option("ideas", "Unscheduled ideas", ideas)}
      </fieldset>
      <div className={`card col ${s.howTo}`}>
        <p className="lbl" style={{ margin: 0 }}>
          Then, in My Maps
        </p>
        <ol className="small" style={{ margin: 0, paddingLeft: 20 }}>
          <li>
            Open{" "}
            <a href="https://mymaps.google.com" target="_blank" rel="noreferrer">
              mymaps.google.com
            </a>{" "}
            and create a new map
          </li>
          <li>
            Under the first layer, choose <strong>Import</strong>
          </li>
          <li>
            Select <strong>{file}</strong>
          </li>
        </ol>
      </div>
      <Button block icon="download" disabled={none} onClick={download}>
        Download KML
      </Button>
    </div>
  );
}
