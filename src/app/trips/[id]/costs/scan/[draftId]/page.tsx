import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui";
import { getScanDraft } from "@/data/scans";
import { getHomeCurrency } from "@/data/settings";
import { getTrip } from "@/data/trips";
import { todayIn } from "@/lib/home";
import { ScanFlow } from "../scan-flow";

export const metadata: Metadata = { title: "Scan receipt · Globetrotter" };

/** Scan steps 1–4 (P-ScanProcessing, P-ScanReview, P-ScanAssign, P-ScanSummary). */
export default function ScanDraftPage({ params }: PageProps<"/trips/[id]/costs/scan/[draftId]">) {
  return (
    <Suspense
      fallback={
        <div className="col" style={{ gap: 14, padding: "64px 16px" }} aria-busy="true">
          <Skeleton width="100%" height={240} />
        </div>
      }
    >
      <Draft params={params} />
    </Suspense>
  );
}

async function Draft({ params }: Pick<PageProps<"/trips/[id]/costs/scan/[draftId]">, "params">) {
  const { id, draftId } = await params;
  const [trip, draft, homeCurrency] = await Promise.all([
    getTrip(id),
    getScanDraft(id, draftId),
    getHomeCurrency(),
  ]);
  if (!trip || !draft) notFound();
  if (draft.state === "saved" && draft.costId) redirect(`/trips/${id}/costs/${draft.costId}`);
  // Without a date on the receipt: today during the trip, else its first day.
  const today = todayIn(trip.timeZone, new Date());
  const during =
    trip.startDate && today >= trip.startDate && today <= (trip.endDate ?? trip.startDate);
  const defaultDate = during || !trip.startDate ? today : trip.startDate;
  return (
    <ScanFlow
      tripId={id}
      draftId={draft.id}
      imageUrl={draft.imageUrl}
      initial={
        draft.state === "reading"
          ? { state: "reading" }
          : draft.state === "failed" || !draft.extracted
            ? { state: "failed", reason: "unreadable" }
            : {
                state:
                  draft.state === "assign" || draft.state === "summary" ? draft.state : "review",
                draft: draft.extracted,
              }
      }
      travelers={trip.travelers.map((t) => ({
        id: t.id,
        name: t.name,
        isMe: t.isMe,
        colorIndex: t.colorIndex,
      }))}
      homeCurrency={homeCurrency}
      defaultDate={defaultDate}
    />
  );
}
