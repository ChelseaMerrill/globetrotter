import "server-only";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireOwner } from "@/lib/auth-guard";
import { fileUrl } from "@/lib/files";
import type { ReceiptDraft } from "@/lib/receipt";
import { isTripId } from "./trips";

/** A receipt scan in progress, for the scan screens and the Add cost prefill. */
export async function getScanDraft(tripId: string, draftId: string) {
  await requireOwner();
  if (!isTripId(tripId) || !isTripId(draftId)) return null;
  const [row] = await db()
    .select()
    .from(schema.receiptDraft)
    .where(and(eq(schema.receiptDraft.id, draftId), eq(schema.receiptDraft.tripId, tripId)))
    .limit(1);
  if (!row) return null;
  return {
    id: row.id,
    state: row.state,
    imageUrl: fileUrl(row.imageBlob),
    imageBlob: row.imageBlob,
    extracted: (row.extracted as ReceiptDraft | null) ?? null,
    costId: row.costId,
  };
}
