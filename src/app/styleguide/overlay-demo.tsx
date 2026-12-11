"use client";

import { useState } from "react";
import { ConfirmDialog, Segmented, Sheet } from "@/components/overlays";
import { Button, Field, TextInput } from "@/components/ui";

const TRIP = "Portugal with the Crew";

export function OverlayDemo() {
  const [open, setOpen] = useState<"cost" | "trip" | "sheet" | null>(null);
  const [typed, setTyped] = useState("");
  const [split, setSplit] = useState<"equal" | "exact" | "shares">("equal");
  const close = () => setOpen(null);

  return (
    <div className="col" style={{ gap: 14 }}>
      <div className="row wrap" style={{ gap: 10 }}>
        <Button variant="dangerline" small icon="trash" onClick={() => setOpen("cost")}>
          Delete a cost
        </Button>
        <Button variant="dangerline" small icon="trash" onClick={() => setOpen("trip")}>
          Delete a trip
        </Button>
        <Button variant="sec" small onClick={() => setOpen("sheet")}>
          Open a sheet
        </Button>
      </div>
      <Segmented
        label="Split method"
        value={split}
        onChange={setSplit}
        options={[
          { value: "equal", label: "Equal" },
          { value: "exact", label: "Exact amounts" },
          { value: "shares", label: "Shares" },
        ]}
      />

      <ConfirmDialog
        open={open === "cost"}
        onClose={close}
        onConfirm={close}
        title="Delete “Train to Porto”?"
        consequence="$106.33 paid by Jordan, split 4 ways. Balances will be recalculated. This can’t be undone."
        cancelLabel="Keep it"
        confirmLabel="Delete cost"
      />

      <ConfirmDialog
        open={open === "trip"}
        onClose={() => {
          setTyped("");
          close();
        }}
        onConfirm={() => typed === TRIP && close()}
        title={`Delete “${TRIP}”?`}
        consequence="This removes 7 itinerary items, 6 ideas, 4 costs and 3 attachments. Type the trip name to confirm."
        confirmLabel="Delete trip"
        cancelLabel="Cancel"
      >
        <Field id="confirm-name" label="Trip name">
          <TextInput
            id="confirm-name"
            small
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            placeholder={TRIP}
          />
        </Field>
      </ConfirmDialog>

      <Sheet open={open === "sheet"} onClose={close} label="Example sheet">
        <h2 className="h2">Belém Tower</h2>
        <p className="muted small" style={{ margin: 0 }}>
          Sheets slide up from the bottom on the phone and float centered on the laptop.
        </p>
        <Button block onClick={close}>
          Done
        </Button>
      </Sheet>
    </div>
  );
}
