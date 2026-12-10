"use client";

import { useActionState, useState } from "react";
import { Icon } from "@/components/icon";
import { Dialog } from "@/components/overlays";
import { Avatar, Button, TextInput } from "@/components/ui";
import {
  addTraveler,
  removeTraveler,
  renameTraveler,
  type TravelerState,
} from "@/app/trips/actions";
import styles from "./trip-settings.module.css";

export type SettingsTraveler = {
  id: string;
  name: string;
  isMe: boolean;
  colorIndex: number;
  /** e.g. "On 4 costs · 1 payment". */
  usage: string;
  /** Why they can't be removed right now, if anything. */
  blocker: string | null;
};

/** Travelers card (P-TripSettings): Me first, then rename/remove each, then Add traveler. */
export function Travelers({
  tripId,
  people,
  max,
}: {
  tripId: string;
  people: SettingsTraveler[];
  max: number;
}) {
  const [editing, setEditing] = useState<SettingsTraveler | null>(null);
  const [adding, setAdding] = useState(false);
  const full = people.filter((p) => !p.isMe).length >= max;

  return (
    <>
      <ul className={`card ${styles.list}`} aria-label="Travelers">
        {people.map((p) => (
          <li key={p.id} className={styles.person}>
            <Avatar person={p} large />
            <div className="col sp" style={{ minWidth: 0 }}>
              <strong className={styles.truncate}>{p.name}</strong>
              <span className="small muted">{p.isMe ? "Owner" : p.usage}</span>
            </div>
            {p.isMe ? (
              <span className="tiny muted">Always included</span>
            ) : (
              <button
                type="button"
                className="iconbtn"
                aria-label={`Rename ${p.name}`}
                onClick={() => setEditing(p)}
              >
                <Icon name="edit" />
              </button>
            )}
          </li>
        ))}
        <li>
          <button
            type="button"
            className={styles.add}
            disabled={full}
            onClick={() => setAdding(true)}
          >
            <Icon name="plus" />
            {full ? `Up to ${max} travelers besides you` : "Add traveler"}
          </button>
        </li>
      </ul>

      <Dialog open={adding} onClose={() => setAdding(false)} title="Add traveler">
        {adding && <AddForm tripId={tripId} onDone={() => setAdding(false)} />}
      </Dialog>

      <Dialog
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={editing ? `Edit ${editing.name}` : "Edit traveler"}
      >
        {editing && (
          <EditForm
            key={editing.id}
            tripId={tripId}
            person={editing}
            onDone={() => setEditing(null)}
          />
        )}
      </Dialog>
    </>
  );
}

function NameField({ defaultValue, error }: { defaultValue?: string; error?: string }) {
  return (
    <div className="field">
      <label htmlFor="traveler-name">Name</label>
      <TextInput
        id="traveler-name"
        name="name"
        defaultValue={defaultValue}
        maxLength={40}
        autoComplete="off"
        autoFocus
        required
        {...(error
          ? { "aria-invalid": true, "aria-describedby": "traveler-error", state: "error" as const }
          : {})}
      />
      {error && (
        <span id="traveler-error" className="small" style={{ color: "var(--err)" }}>
          {error}
        </span>
      )}
    </div>
  );
}

function AddForm({ tripId, onDone }: { tripId: string; onDone: () => void }) {
  const [state, action, pending] = useActionState<TravelerState, FormData>(async (prev, form) => {
    const result = await addTraveler(tripId, prev, form);
    if (result.done) onDone();
    return result;
  }, {});
  return (
    <form action={action} className="col" style={{ gap: 12 }}>
      <NameField error={state.error} />
      <div className="row" style={{ justifyContent: "flex-end" }}>
        <Button variant="ghost" small onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" small disabled={pending}>
          {pending ? "Adding…" : "Add"}
        </Button>
      </div>
    </form>
  );
}

function EditForm({
  tripId,
  person,
  onDone,
}: {
  tripId: string;
  person: SettingsTraveler;
  onDone: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const [renamed, rename, renaming] = useActionState<TravelerState, FormData>(
    async (prev, form) => {
      const result = await renameTraveler(tripId, person.id, prev, form);
      if (result.done) onDone();
      return result;
    },
    {},
  );
  const [removed, remove, removing] = useActionState<TravelerState, FormData>(async () => {
    const result = await removeTraveler(tripId, person.id);
    if (result.done) onDone();
    return result;
  }, {});

  if (confirming) {
    return (
      <form action={remove} className="col" style={{ gap: 12 }}>
        <p className="muted small" style={{ margin: 0 }}>
          Remove {person.name} from this trip? They aren’t on any costs or payments, so no balances
          change.
        </p>
        {removed.error && (
          <p className="small" role="alert" style={{ margin: 0, color: "var(--err)" }}>
            {removed.error}
          </p>
        )}
        <div className="row" style={{ justifyContent: "flex-end" }}>
          <Button variant="ghost" small onClick={() => setConfirming(false)}>
            Keep {person.name}
          </Button>
          <Button type="submit" variant="danger" small icon="trash" disabled={removing}>
            {removing ? "Removing…" : "Remove"}
          </Button>
        </div>
      </form>
    );
  }

  return (
    <div className="col" style={{ gap: 14 }}>
      <form action={rename} className="col" style={{ gap: 12 }}>
        <NameField defaultValue={person.name} error={renamed.error} />
        <div className="row" style={{ justifyContent: "flex-end" }}>
          <Button variant="ghost" small onClick={onDone}>
            Cancel
          </Button>
          <Button type="submit" small disabled={renaming}>
            {renaming ? "Saving…" : "Save"}
          </Button>
        </div>
      </form>
      <div className={styles.removeBox}>
        {person.blocker ? (
          <p className="small muted" style={{ margin: 0 }}>
            {person.blocker}
          </p>
        ) : (
          <Button variant="dangerline" small icon="trash" onClick={() => setConfirming(true)}>
            Remove from trip
          </Button>
        )}
      </div>
    </div>
  );
}
