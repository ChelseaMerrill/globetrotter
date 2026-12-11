import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui";
import { getScanDraft } from "@/data/scans";
import { ScanFlow } from "../scan-flow";

export const metadata: Metadata = { title: "Scan receipt · Globetrotter" };

/** Scan steps 1–2 (P-ScanProcessing, S-Scan): reading, then reviewing items. */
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
  const draft = await getScanDraft(id, draftId);
  if (!draft) notFound();
  if (draft.state === "saved" && draft.costId) redirect(`/trips/${id}/costs/${draft.costId}`);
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
            : { state: "review", draft: draft.extracted }
      }
    />
  );
}
