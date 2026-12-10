"use client";

import { useActionState, useState } from "react";
import { Dialog } from "@/components/overlays";
import { Button, TextInput } from "@/components/ui";
import { deleteTrip, type DeleteTripState } from "@/app/trips/actions";

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Delete with type-the-name confirmation (Main: destructive confirmations). */
export function DeleteTrip({
  tripId,
  title,
  contents,
}: {
  tripId: string;
  title: string;
  contents: { items: number; ideas: number; costs: number; attachments: number };
}) {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [state, action, pending] = useActionState<DeleteTripState, FormData>(
    deleteTrip.bind(null, tripId),
    {},
  );

  const parts = [
    contents.items && plural(contents.items, "itinerary item"),
    contents.ideas && plural(contents.ideas, "idea"),
    contents.costs && plural(contents.costs, "cost"),
    contents.attachments && plural(contents.attachments, "attachment"),
  ].filter(Boolean);
  const removes = parts.length
    ? `This removes ${parts.join(", ").replace(/, ([^,]*)$/, " and $1")}.`
    : "This removes the trip and its travelers.";

  return (
    <>
      <Button
        variant="dangerline"
        icon="trash"
        onClick={() => setOpen(true)}
        style={{ alignSelf: "flex-start" }}
      >
        Delete trip
      </Button>
      <Dialog
        open={open}
        onClose={() => {
          setOpen(false);
          setTyped("");
        }}
        title={`Delete “${title}”?`}
      >
        <form action={action} className="col" style={{ gap: 10 }}>
          <p className="muted small" style={{ margin: 0 }} id="delete-trip-help">
            {removes} Type the trip name to confirm.
          </p>
          <TextInput
            small
            name="confirm"
            aria-label="Trip name"
            aria-describedby="delete-trip-help"
            autoComplete="off"
            placeholder={title}
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
          />
          {state.error && (
            <p className="small" role="alert" style={{ margin: 0, color: "var(--err)" }}>
              {state.error}
            </p>
          )}
          <div className="row" style={{ justifyContent: "flex-end", marginTop: 6 }}>
            <Button
              variant="ghost"
              small
              onClick={() => {
                setOpen(false);
                setTyped("");
              }}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="danger"
              small
              disabled={typed.trim() !== title || pending}
            >
              {pending ? "Deleting…" : "Delete trip"}
            </Button>
          </div>
        </form>
      </Dialog>
    </>
  );
}
