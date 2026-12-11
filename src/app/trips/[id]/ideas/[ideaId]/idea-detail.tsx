"use client";

import { useActionState, useEffect, useId, useState, useTransition } from "react";
import { Icon } from "@/components/icon";
import { SaveButton, useOnline } from "@/components/offline";
import { ConfirmDialog, Sheet } from "@/components/overlays";
import { Alert, Button, Stamp } from "@/components/ui";
import { deleteIdea, setIdeaStatus, updateIdea, type IdeaState } from "@/app/trips/idea-actions";
import Link from "next/link";
import type { IdeaRow, IdeaScheduleRow } from "@/data/ideas";
import type { CalendarItem } from "@/lib/itinerary";
import type { ScheduleDay } from "@/lib/schedule";
import { placeCategories, type PlaceCategory } from "@/lib/categories";
import { ideaStatuses, MAX_IDEA_NAME, MAX_IDEA_NOTES, type IdeaStatus } from "@/lib/ideas";
import { directionsUrl, priceLabel, shortArea, siteLabel, todaysHours } from "@/lib/places";
import { IdeaPhoto } from "@/app/(app)/trips/[id]/ideas/idea-bits";
import s from "./idea-detail.module.css";
import { dayLabel, ScheduleForm } from "./schedule-sheet";

export function IdeaDetail({
  tripId,
  idea,
  schedule,
  days,
  items,
  today: tripToday,
  tripZone,
}: {
  tripId: string;
  idea: IdeaRow;
  schedule: IdeaScheduleRow[];
  days: ScheduleDay[];
  items: CalendarItem[];
  today: string;
  tripZone: string;
}) {
  const [scheduling, setScheduling] = useState(false);
  const online = useOnline();
  const [status, setStatus] = useState<IdeaStatus>(idea.status);
  // Follow the saved status when it changes elsewhere (scheduling makes it Planned).
  const [savedStatus, setSavedStatus] = useState(idea.status);
  if (idea.status !== savedStatus) {
    setSavedStatus(idea.status);
    setStatus(idea.status);
  }
  const [statusError, setStatusError] = useState<string | null>(null);
  const [, startStatus] = useTransition();
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const area = shortArea(idea.address);
  const today = todaysHours(idea.hours, idea.timeZone, new Date());
  const ideas = `/trips/${tripId}/ideas`;

  function changeStatus(next: IdeaStatus) {
    if (next === status) return;
    const before = status;
    setStatus(next);
    setStatusError(null);
    startStatus(async () => {
      const r = await setIdeaStatus(tripId, idea.id, next).catch(() => ({
        error: "Couldn’t change the status. Check your connection and try again.",
      }));
      if (r.error) {
        setStatus(before);
        setStatusError(r.error);
      }
    });
  }

  return (
    <main className={s.screen}>
      <div className={s.hero}>
        <IdeaPhoto photoRef={idea.photoRef} category={idea.category} className={s.photo} />
        <a
          className={`iconbtn dark ${s.back}`}
          href={ideas}
          aria-label="Back to ideas"
          onClick={(e) => {
            if (window.history.length > 1) {
              e.preventDefault();
              window.history.back();
            }
          }}
        >
          <Icon name="chevronLeft" />
        </a>
        <button
          type="button"
          className={`iconbtn dark ${s.more}`}
          aria-label={online ? "Edit or delete" : "Edit or delete · needs a connection"}
          disabled={!online}
          onClick={() => setEditing(true)}
        >
          <Icon name="more" />
        </button>
      </div>

      <div className={s.body}>
        <div className="row" style={{ gap: 8 }}>
          <Stamp kind="place" category={idea.category} />
          {area && <span className="small muted">{area}</span>}
        </div>
        <h1 className="disp" style={{ margin: 0, fontSize: 30, fontWeight: 600, lineHeight: 1.05 }}>
          {idea.name}
        </h1>

        <div className="seg" role="radiogroup" aria-label="Status">
          {(Object.keys(ideaStatuses) as IdeaStatus[]).map((k) => (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={status === k}
              className={status === k ? "on" : undefined}
              disabled={!online}
              onClick={() => changeStatus(k)}
            >
              {ideaStatuses[k]}
            </button>
          ))}
        </div>
        {statusError && <Alert title={statusError} />}

        {idea.notes ? (
          <div className="lined">
            <p className={`hand ${s.notes}`}>{idea.notes}</p>
          </div>
        ) : (
          <p className="small muted" style={{ margin: 0 }}>
            No notes yet.
          </p>
        )}

        <ul className={s.facts} aria-label="Details">
          {schedule.map((r) => (
            <li key={r.id}>
              <Icon name="calendar" size="s" />
              <Link href={`/trips/${tripId}?day=${r.startDate}`} className={`sp ${s.link}`}>
                {dayLabel(r.startDate)}
                {r.allDay || !r.startTime
                  ? " · all day"
                  : ` · ${r.startTime}${r.endTime ? `–${r.endTime}` : ""}`}
              </Link>
              <span className="small muted">In the itinerary</span>
            </li>
          ))}
          {(idea.rating !== null || idea.priceLevel !== null) && (
            <li>
              <Icon name="star" size="s" />
              <span className="sp">
                {idea.rating !== null ? `${idea.rating.toFixed(1)} on Google` : "No rating"}
              </span>
              {priceLabel(idea.priceLevel) && (
                <span className="small muted">{priceLabel(idea.priceLevel)}</span>
              )}
            </li>
          )}
          {idea.address && (
            <li>
              <Icon name="pin" size="s" />
              <span className="sp">{idea.address}</span>
            </li>
          )}
          {idea.hours && (
            <li>
              <Icon name="clock" size="s" />
              <details className="sp">
                <summary>{today ?? "Opening hours"}</summary>
                <ul className={s.hours}>
                  {idea.hours.map((h) => (
                    <li key={h}>{h}</li>
                  ))}
                </ul>
              </details>
            </li>
          )}
          {idea.website && (
            <li>
              <Icon name="globe" size="s" />
              <span className="sp">
                <a href={idea.website} target="_blank" rel="noreferrer" className={s.link}>
                  {siteLabel(idea.website)}
                </a>
              </span>
            </li>
          )}
        </ul>
        {idea.googlePlaceId && (
          <p className="tiny muted" style={{ margin: 0 }}>
            Details from Google Places
          </p>
        )}
      </div>

      <div className={s.footer}>
        <a
          className={`btn sec ${s.nav}`}
          href={directionsUrl({ name: idea.name, googlePlaceId: idea.googlePlaceId })}
          target="_blank"
          rel="noreferrer"
        >
          <Icon name="navigate" />
          Navigate
        </a>
        <Button
          className={s.schedule}
          icon="calendar"
          disabled={!online}
          onClick={() => setScheduling(true)}
        >
          {online ? "Schedule it" : "Schedule it · needs a connection"}
        </Button>
      </div>

      <Sheet open={scheduling} onClose={() => setScheduling(false)} label={`Schedule ${idea.name}`}>
        {scheduling && (
          <ScheduleForm
            tripId={tripId}
            idea={idea}
            days={days}
            items={items}
            today={tripToday}
            tripZone={tripZone}
            onClose={() => setScheduling(false)}
          />
        )}
      </Sheet>
      <Sheet open={editing} onClose={() => setEditing(false)} label="Edit idea">
        {editing && (
          <EditIdea
            tripId={tripId}
            idea={idea}
            onDone={() => setEditing(false)}
            onDelete={() => setConfirmDelete(true)}
          />
        )}
      </Sheet>
      <ConfirmDialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        title={`Delete “${idea.name}”?`}
        consequence={
          deleteError ??
          "It’s removed from your ideas. Anything already in the itinerary stays there."
        }
        confirmLabel="Delete idea"
        onConfirm={async () => {
          setDeleteError(null);
          const r = await deleteIdea(tripId, idea.id);
          if (r?.error) setDeleteError(r.error);
        }}
      />
    </main>
  );
}

function EditIdea({
  tripId,
  idea,
  onDone,
  onDelete,
}: {
  tripId: string;
  idea: IdeaRow;
  onDone: () => void;
  onDelete: () => void;
}) {
  const uid = useId();
  const [state, action, pending] = useActionState(
    updateIdea.bind(null, tripId, idea.id),
    {} as IdeaState & { done?: number },
  );
  const errors = state.errors ?? {};
  const [category, setCategory] = useState<PlaceCategory>(idea.category);
  useEffect(() => {
    if (state.done) onDone();
  }, [state.done, onDone]);

  const err = (id: string, message?: string) =>
    message ? (
      <span id={`${uid}${id}-error`} className="small" style={{ color: "var(--err)" }}>
        {message}
      </span>
    ) : null;

  return (
    <form action={action} className="col" style={{ gap: 14 }} noValidate>
      <h2 className="h3" style={{ margin: 0 }}>
        Edit idea
      </h2>
      {errors.form && <Alert title={errors.form} />}
      <div className="field">
        <label htmlFor={`${uid}name`}>Name</label>
        <input
          id={`${uid}name`}
          name="name"
          className={`input ${errors.name ? "errb" : ""}`}
          defaultValue={idea.name}
          maxLength={MAX_IDEA_NAME}
          aria-invalid={!!errors.name}
          aria-describedby={errors.name ? `${uid}name-error` : undefined}
        />
        {err("name", errors.name)}
      </div>
      <div className="field">
        <label htmlFor={`${uid}cat`}>Category</label>
        <select
          id={`${uid}cat`}
          name="category"
          className="input"
          value={category}
          onChange={(e) => setCategory(e.target.value as PlaceCategory)}
        >
          {Object.entries(placeCategories).map(([k, v]) => (
            <option key={k} value={k}>
              {v.label}
            </option>
          ))}
        </select>
        {err("cat", errors.category)}
      </div>
      <div className="field">
        <label htmlFor={`${uid}notes`}>Your notes</label>
        <textarea
          id={`${uid}notes`}
          name="notes"
          className={`lined hand ${s.notesInput}`}
          defaultValue={idea.notes ?? ""}
          maxLength={MAX_IDEA_NOTES}
        />
        {err("notes", errors.notes)}
      </div>
      <SaveButton pending={pending}>Save changes</SaveButton>
      <Button variant="ghost" icon="trash" onClick={onDelete}>
        Delete idea
      </Button>
    </form>
  );
}
