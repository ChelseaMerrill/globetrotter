"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useState } from "react";
import { Icon } from "@/components/icon";
import { Alert, Button } from "@/components/ui";
import { discardScan, readScan, saveScanReview, type ReadState } from "@/app/trips/scan-actions";
import { minorDigits } from "@/lib/money/convert";
import { formatMoney, parseMoney } from "@/lib/money/format";
import { blanks, totalsCheck, type ReceiptDraft } from "@/lib/receipt";
import s from "./scan.module.css";

type FlowState = { state: "reading" } | Exclude<ReadState, { state: "gone" }>;

const toText = (minor: number | null, currency: string) =>
  minor === null ? "" : (minor / 10 ** minorDigits(currency)).toFixed(minorDigits(currency));

/** Steps 1–2 of the receipt scan: reading (with cancel/retake), then review. */
export function ScanFlow({
  tripId,
  draftId,
  imageUrl,
  initial,
}: {
  tripId: string;
  draftId: string;
  imageUrl: string;
  initial: FlowState;
}) {
  const router = useRouter();
  const [flow, setFlow] = useState<FlowState>(initial);
  const [attempt, setAttempt] = useState(0);
  const costs = `/trips/${tripId}/costs`;

  // Read once per attempt; a reload picks up where the draft left off.
  useEffect(() => {
    if (flow.state !== "reading") return;
    let live = true;
    readScan(tripId, draftId)
      .catch((): ReadState => ({ state: "failed", reason: "unavailable" }))
      .then((r) => {
        if (!live) return;
        if (r.state === "gone") router.replace(costs);
        else setFlow(r);
      });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `attempt` re-runs a retry
  }, [attempt, flow.state === "reading"]);

  const leave = async (to: string) => {
    await discardScan(tripId, draftId);
    router.replace(to);
  };

  const step = flow.state === "review" ? 2 : 1;
  return (
    <main className={s.flow}>
      <header className="topbar">
        <button
          type="button"
          className="iconbtn"
          aria-label="Back"
          onClick={() => void leave(`${costs}/scan`)}
        >
          <Icon name="close" />
        </button>
        <div className="col sp" style={{ gap: 6, paddingRight: 12 }}>
          <div className="row">
            <h1 className="h3" style={{ fontSize: 17 }}>
              {step === 1 ? "Reading receipt" : "Review items"}
            </h1>
            <span className="sp" />
            <span className="tiny muted">Step {step} of 4</span>
          </div>
          <div className="steps" aria-hidden="true">
            {[1, 2, 3, 4].map((n) => (
              <span key={n} className={n <= step ? "on" : ""} />
            ))}
          </div>
        </div>
      </header>

      {flow.state === "reading" && (
        <div className={s.center}>
          <div className={s.receiptArt} aria-hidden="true">
            {Array.from({ length: 10 }, (_, i) => (
              <span key={i} className={s.artLine}>
                <span />
                <span />
              </span>
            ))}
            <span className={s.scanLine} />
          </div>
          <div className="col" style={{ gap: 8, alignItems: "center", textAlign: "center" }}>
            <h2 className="h2">Reading your receipt…</h2>
            <p className="muted small" style={{ margin: 0 }}>
              Finding line items, tax and tip. Usually a few seconds.
            </p>
            <div className={s.progress} role="progressbar" aria-label="Reading progress">
              <div />
            </div>
          </div>
          <div className="row" style={{ gap: 10, width: "100%" }}>
            <Button variant="sec" className={s.grow} onClick={() => void leave(costs)}>
              Cancel
            </Button>
            <Button
              variant="sec"
              icon="camera"
              className={s.grow}
              onClick={() => void leave(`${costs}/scan`)}
            >
              Retake
            </Button>
          </div>
        </div>
      )}

      {flow.state === "failed" && (
        <div className={s.center}>
          <span className={s.failIcon} aria-hidden="true">
            <Icon name={flow.reason === "unreadable" ? "receipt" : "offline"} size="xl" />
          </span>
          <h2 className="h2" style={{ textAlign: "center" }}>
            {flow.reason === "unreadable"
              ? "We couldn’t read that one"
              : flow.reason === "not-set-up"
                ? "Receipt reading isn’t set up yet"
                : "Couldn’t reach the receipt reader"}
          </h2>
          <p className="muted small" style={{ margin: 0, textAlign: "center" }}>
            {flow.reason === "unreadable"
              ? "The photo is blurry or cut off. Try again in better light with the whole receipt in frame."
              : flow.reason === "not-set-up"
                ? "You can enter this cost by hand for now."
                : "Check your connection and try again."}
          </p>
          {flow.reason === "unavailable" ? (
            <Button
              block
              icon="retry"
              onClick={() => {
                setFlow({ state: "reading" });
                setAttempt((a) => a + 1);
              }}
            >
              Try again
            </Button>
          ) : (
            <Button block icon="camera" onClick={() => void leave(`${costs}/scan`)}>
              Retake photo
            </Button>
          )}
          <Button variant="ghost" onClick={() => void leave(`${costs}/new`)}>
            Enter it by hand
          </Button>
        </div>
      )}

      {flow.state === "review" && (
        <Review
          tripId={tripId}
          draftId={draftId}
          imageUrl={imageUrl}
          draft={flow.draft}
          onDone={() => router.push(`${costs}/new?draft=${draftId}`)}
        />
      )}
    </main>
  );
}

type Line = { key: number; name: string; quantity: string; price: string };

function Review({
  tripId,
  draftId,
  imageUrl,
  draft,
  onDone,
}: {
  tripId: string;
  draftId: string;
  imageUrl: string;
  draft: ReceiptDraft;
  onDone: () => void;
}) {
  const c = draft.currency;
  const [lines, setLines] = useState<Line[]>(() =>
    draft.lines.map((l, i) => ({
      key: i,
      name: l.name,
      quantity: String(l.quantity),
      price: toText(l.amount, c),
    })),
  );
  const [nextKey, setNextKey] = useState(draft.lines.length);
  const [totals, setTotals] = useState({
    subtotal: toText(draft.subtotal, c),
    tax: toText(draft.tax, c),
    tip: toText(draft.tip, c),
    total: toText(draft.total, c),
  });
  const [showPhoto, setShowPhoto] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const uid = useId();
  const blankCount = blanks(draft).length;

  const money = (t: string) => (t.trim() ? parseMoney(t, c) : null);
  const current: ReceiptDraft = {
    ...draft,
    lines: lines.map((l) => ({
      name: l.name.trim(),
      quantity: Math.max(1, Number.parseInt(l.quantity, 10) || 1),
      amount: money(l.price),
    })),
    subtotal: money(totals.subtotal),
    tax: money(totals.tax),
    tip: money(totals.tip),
    total: money(totals.total),
  };
  const check = totalsCheck(current);
  const badNumber =
    lines.some((l) => l.price.trim() && money(l.price) === null) ||
    Object.values(totals).some((t) => t.trim() && money(t) === null);

  async function next() {
    setError(null);
    if (current.lines.some((l) => !l.name || l.amount === null) || current.total === null) {
      setError("Fill in the highlighted fields first.");
      return;
    }
    if (badNumber) {
      setError("Check the amounts: numbers only.");
      return;
    }
    setSaving(true);
    const r = await saveScanReview(tripId, draftId, current);
    if (r.error) {
      setError(r.error);
      setSaving(false);
    } else onDone();
  }

  const warn = (empty: boolean) => (empty ? "input sm warn" : "input sm");
  return (
    <div className={s.review}>
      <div className={s.reviewMain}>
        {blankCount > 0 && (
          <div className="note-warn" role="status">
            <Icon name="warning" size="s" />
            {blankCount === 1
              ? "1 field couldn’t be read — it’s highlighted"
              : `${blankCount} fields couldn’t be read — they’re highlighted`}
          </div>
        )}
        <button
          type="button"
          className={`btn ghost sm ${s.photoToggle}`}
          aria-expanded={showPhoto}
          onClick={() => setShowPhoto((v) => !v)}
        >
          <Icon name="image" size="s" />
          {showPhoto ? "Hide receipt photo" : "Show receipt photo"}
        </button>
        {showPhoto && (
          // eslint-disable-next-line @next/next/no-img-element -- private, auth-checked file
          <img src={imageUrl} alt="Receipt photo" className={s.phonePhoto} />
        )}

        <div className={s.merchant}>
          <span className="tiny muted">{draft.merchant || "Receipt"}</span>
          <span className="tiny muted">{c}</span>
        </div>
        <ul className={s.lines} aria-label="Line items">
          {lines.map((l, i) => (
            <li key={l.key} className="row" style={{ gap: 6 }}>
              <input
                className={`${warn(!l.name.trim())} ${s.lineName}`}
                aria-label={`Item ${i + 1} name`}
                placeholder="Item name"
                value={l.name}
                onChange={(e) =>
                  setLines((ls) =>
                    ls.map((x) => (x.key === l.key ? { ...x, name: e.target.value } : x)),
                  )
                }
              />
              <input
                className={`input sm num ${s.qty}`}
                aria-label={`Item ${i + 1} quantity`}
                inputMode="numeric"
                value={l.quantity}
                onChange={(e) =>
                  setLines((ls) =>
                    ls.map((x) => (x.key === l.key ? { ...x, quantity: e.target.value } : x)),
                  )
                }
              />
              <input
                className={`${warn(!l.price.trim())} num ${s.price}`}
                aria-label={`Item ${i + 1} price`}
                inputMode="decimal"
                placeholder={toText(0, c)}
                value={l.price}
                onChange={(e) =>
                  setLines((ls) =>
                    ls.map((x) => (x.key === l.key ? { ...x, price: e.target.value } : x)),
                  )
                }
              />
              <button
                type="button"
                className="iconbtn"
                aria-label={`Delete ${l.name.trim() || `item ${i + 1}`}`}
                onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))}
              >
                <Icon name="trash" size="s" />
              </button>
            </li>
          ))}
        </ul>
        <Button
          variant="ghost"
          small
          icon="plus"
          className={s.addLine}
          onClick={() => {
            setLines((ls) => [...ls, { key: nextKey, name: "", quantity: "1", price: "" }]);
            setNextKey((k) => k + 1);
          }}
        >
          Add a line
        </Button>

        <div className={`card col ${s.totals}`}>
          {(
            [
              ["subtotal", "Subtotal"],
              ["tax", "Tax"],
              ["tip", "Tip / service"],
              ["total", "Total"],
            ] as const
          ).map(([k, label]) => (
            <div key={k} className="row">
              <label className={`sp ${k === "total" ? "" : "muted"}`} htmlFor={`${uid}${k}`}>
                {label}
              </label>
              <input
                id={`${uid}${k}`}
                className={`${warn(k === "total" && !totals.total.trim())} num ${s.price}`}
                inputMode="decimal"
                placeholder={k === "total" ? toText(0, c) : "—"}
                value={totals[k]}
                onChange={(e) => setTotals((t) => ({ ...t, [k]: e.target.value }))}
              />
            </div>
          ))}
        </div>
        {!check.ok && !badNumber && (
          <div className="alert" role="alert">
            <Icon name="warning" />
            <div className="col sp" style={{ gap: 2 }}>
              <strong style={{ fontSize: 14.5 }}>
                Off by {formatMoney(Math.abs(check.off), c)}
              </strong>
              <span className="small">{check.message} A line may be missing.</span>
            </div>
          </div>
        )}
        {error && <Alert title={error} />}
      </div>

      {/* eslint-disable-next-line @next/next/no-img-element -- private, auth-checked file */}
      <img src={imageUrl} alt="Receipt photo" className={s.laptopPhoto} />

      <div className={s.footer}>
        <Button block disabled={saving} onClick={() => void next()}>
          {saving ? "Saving…" : check.ok ? "Continue" : "Continue anyway"}
        </Button>
      </div>
    </div>
  );
}
