"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Icon } from "@/components/icon";
import { Button } from "@/components/ui";
import {
  discardScan,
  readScan,
  saveScanReview,
  type ReadState,
  type ScanStep,
} from "@/app/trips/scan-actions";
import type { ReceiptDraft } from "@/lib/receipt";
import { ScanAssign } from "./scan-assign";
import { ScanReview } from "./scan-review";
import type { ScanTraveler } from "./scan-shared";
import { ScanSummary } from "./scan-summary";
import s from "./scan.module.css";

export type FlowState =
  | { state: "reading" }
  | Extract<ReadState, { state: "failed" }>
  | { state: ScanStep; draft: ReceiptDraft };

const titles = {
  reading: "Reading receipt",
  failed: "Reading receipt",
  review: "Review items",
  assign: "Who had what?",
  summary: "Summary",
};
const steps = { reading: 1, failed: 1, review: 2, assign: 3, summary: 4 };

/**
 * The receipt scan after capture (F24, F25): reading (with cancel/retake),
 * review, assign, summary. Each step is kept on the draft, so a reload
 * resumes where the owner left off.
 */
export function ScanFlow({
  tripId,
  draftId,
  imageUrl,
  initial,
  travelers,
  homeCurrency,
  defaultDate,
}: {
  tripId: string;
  draftId: string;
  imageUrl: string;
  initial: FlowState;
  travelers: ScanTraveler[];
  homeCurrency: string;
  defaultDate: string;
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

  /** Saves the draft at `step` and moves there; returns an error to show. */
  const moveTo = (step: ScanStep) => async (draft: ReceiptDraft) => {
    const r = await saveScanReview(tripId, draftId, draft, step).catch(() => ({
      error: "Couldn’t save. Check your connection and try again.",
    }));
    if (r.error) return r.error;
    setFlow({ state: step, draft });
    window.scrollTo(0, 0);
    return null;
  };
  const back =
    flow.state === "assign"
      ? () => setFlow({ state: "review", draft: flow.draft })
      : flow.state === "summary"
        ? () => setFlow({ state: "assign", draft: flow.draft })
        : () => void leave(`${costs}/scan`);

  const step = steps[flow.state];
  return (
    <main className={s.flow}>
      <header className="topbar">
        <button
          type="button"
          className="iconbtn"
          aria-label={step <= 2 ? "Discard scan" : "Back"}
          onClick={back}
        >
          <Icon name={step <= 2 ? "close" : "chevronLeft"} />
        </button>
        <div className="col sp" style={{ gap: 6, paddingRight: 12 }}>
          <div className="row">
            <h1 className="h3" style={{ fontSize: 17 }}>
              {titles[flow.state]}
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
        <ScanReview imageUrl={imageUrl} draft={flow.draft} onNext={moveTo("assign")} />
      )}
      {flow.state === "assign" && (
        <ScanAssign
          draft={flow.draft}
          travelers={travelers}
          onNext={moveTo("summary")}
          otherSplitHref={async (draft) => {
            const r = await saveScanReview(tripId, draftId, draft, "review").catch(() => ({
              error: "Couldn’t save. Check your connection and try again.",
            }));
            if (r.error) return r.error;
            router.push(`${costs}/new?draft=${draftId}`);
            return null;
          }}
        />
      )}
      {flow.state === "summary" && (
        <ScanSummary
          tripId={tripId}
          draftId={draftId}
          draft={flow.draft}
          travelers={travelers}
          homeCurrency={homeCurrency}
          defaultDate={defaultDate}
        />
      )}
    </main>
  );
}
