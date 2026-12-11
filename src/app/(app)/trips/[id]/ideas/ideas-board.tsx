"use client";

import Link from "next/link";
import { useState } from "react";
import { Icon } from "@/components/icon";
import { OnlineButtonLink, OnlineLink } from "@/components/offline";
import { Stamp } from "@/components/ui";
import type { IdeaRow } from "@/data/ideas";
import { placeCategories, type PlaceCategory } from "@/lib/categories";
import {
  categoryCounts,
  filterIdeas,
  ideaStatuses,
  type IdeaFilter,
  type IdeaStatus,
} from "@/lib/ideas";
import { directionsUrl, priceLabel, shortArea, todaysHours } from "@/lib/places";
import { IdeaPhoto, StatusPill } from "./idea-bits";
import s from "./ideas.module.css";

const tapes = ["mint", "", "pink", "blue", "", "pink"];

/** Ideas board (F9, P-Ideas, L-Ideas): filterable pinned cards. */
export function IdeasBoard({ tripId, ideas }: { tripId: string; ideas: IdeaRow[] }) {
  const [filter, setFilter] = useState<IdeaFilter>({ category: "all", status: "all" });
  const shown = filterIdeas(ideas, filter);
  const counts = categoryCounts(ideas);
  const now = new Date();

  return (
    <>
      <div className={s.head}>
        <h2 className="h2">Ideas board</h2>
        <span className="st">
          {ideas.length} {ideas.length === 1 ? "pin" : "pins"}
        </span>
        <span className="sp" />
        <OnlineButtonLink
          href={`/trips/${tripId}/ideas/new`}
          icon="plus"
          small
          className={s.laptopOnly}
        >
          Add idea
        </OnlineButtonLink>
      </div>

      <div className={s.filters} role="group" aria-label="Filter ideas">
        <button
          type="button"
          className={`fchip ${filter.category === "all" ? "on" : ""}`}
          aria-pressed={filter.category === "all"}
          onClick={() => setFilter((f) => ({ ...f, category: "all" }))}
        >
          All · {ideas.length}
        </button>
        {counts.map(({ category, count }) => (
          <button
            key={category}
            type="button"
            className={`fchip ${filter.category === category ? "on" : ""}`}
            aria-pressed={filter.category === category}
            onClick={() =>
              setFilter((f) => ({
                ...f,
                category: f.category === category ? "all" : (category as PlaceCategory),
              }))
            }
          >
            <Icon name={placeCategories[category].icon} size="s" />
            {placeCategories[category].label} · {count}
          </button>
        ))}
        <label className={`fchip ${s.chipSelect} ${filter.status !== "all" ? "on" : ""}`}>
          <Icon name="filter" size="s" />
          {filter.status === "all" ? "Status" : ideaStatuses[filter.status]}
          <select
            aria-label="Filter by status"
            value={filter.status}
            onChange={(e) =>
              setFilter((f) => ({ ...f, status: e.target.value as IdeaStatus | "all" }))
            }
          >
            <option value="all">Any status</option>
            {Object.entries(ideaStatuses).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
      </div>

      {shown.length === 0 ? (
        <div className={s.noMatch} role="status">
          <p className="muted" style={{ margin: 0 }}>
            No ideas match these filters.
          </p>
          <button
            type="button"
            className="btn ghost sm"
            onClick={() => setFilter({ category: "all", status: "all" })}
          >
            Clear filters
          </button>
        </div>
      ) : (
        <ul className={s.board} aria-label="Ideas">
          {shown.map((idea, i) => {
            const meta = [
              idea.rating !== null ? `★ ${idea.rating.toFixed(1)}` : null,
              priceLabel(idea.priceLevel),
              shortArea(idea.address),
            ].filter(Boolean);
            const today = todaysHours(idea.hours, idea.timeZone, now);
            return (
              <li key={idea.id} className={`pinc ${s.card}`}>
                {tapes[i % tapes.length] && (
                  <span className={`tape ${tapes[i % tapes.length]}`} aria-hidden="true" />
                )}
                <div className="pinimg">
                  <IdeaPhoto
                    photoRef={idea.photoRef}
                    category={idea.category}
                    name={idea.name}
                    className={s.photo}
                  />
                  <span className={s.pill}>
                    <StatusPill status={idea.status} scheduledOn={idea.scheduledOn} />
                  </span>
                </div>
                <div className="pinmeta">
                  <div className="row">
                    <Stamp kind="place" category={idea.category} />
                  </div>
                  <Link href={`/trips/${tripId}/ideas/${idea.id}`} className={s.title}>
                    {idea.name}
                  </Link>
                  {meta.length > 0 && <span className="tiny muted">{meta.join(" · ")}</span>}
                  {today && <span className={`small ${s.laptopOnly}`}>{today}</span>}
                  {idea.notes && <span className={`hand ${s.notes}`}>{idea.notes}</span>}
                  <div className={`row ${s.laptopOnly} ${s.actions}`}>
                    <a
                      className="btn sec sm"
                      href={directionsUrl({ name: idea.name, googlePlaceId: idea.googlePlaceId })}
                      target="_blank"
                      rel="noreferrer"
                      aria-label={`Navigate to ${idea.name}`}
                    >
                      <Icon name="navigate" size="s" />
                      Navigate
                    </a>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <OnlineLink href={`/trips/${tripId}/ideas/new`} className={`fab ${s.fab}`}>
        <Icon name="plus" />
        Add idea
      </OnlineLink>
    </>
  );
}
