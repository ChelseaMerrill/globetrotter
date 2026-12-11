import type { Metadata } from "next";
import { Suspense } from "react";
import { ScanCapture } from "./scan-capture";

export const metadata: Metadata = { title: "Scan receipt · Globetrotter" };

/** Scan a receipt (F24), step 0: capture. */
export default function ScanPage({ params }: PageProps<"/trips/[id]/costs/scan">) {
  return (
    <Suspense>
      <Capture params={params} />
    </Suspense>
  );
}

async function Capture({ params }: Pick<PageProps<"/trips/[id]/costs/scan">, "params">) {
  const { id } = await params;
  return <ScanCapture tripId={id} />;
}
