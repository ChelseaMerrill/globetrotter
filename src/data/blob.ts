import "server-only";
import { del, put } from "@vercel/blob";

/** Images the app accepts for covers (the browser converts photos to JPEG first). */
export const IMAGE_TYPES = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
} as const;
export const MAX_IMAGE_BYTES = 4 * 1024 * 1024;

export function checkImage(file: File): string | null {
  if (!(file.type in IMAGE_TYPES)) return "Use a JPEG, PNG or WebP photo.";
  if (file.size > MAX_IMAGE_BYTES) return "That photo is too large (4 MB at most).";
  return null;
}

/** Stores a trip's cover privately; returns its pathname. */
export async function uploadCover(tripId: string, file: File): Promise<string> {
  const ext = IMAGE_TYPES[file.type as keyof typeof IMAGE_TYPES];
  const blob = await put(`trips/${tripId}/cover.${ext}`, file, {
    access: "private",
    contentType: file.type,
    addRandomSuffix: true,
  });
  return blob.pathname;
}

/** Best effort: a leftover file is harmless, a failed delete shouldn't block the user. */
export async function deleteBlobs(pathnames: (string | null | undefined)[]) {
  const list = pathnames.filter((p): p is string => !!p);
  if (list.length === 0) return;
  try {
    await del(list);
  } catch (error) {
    console.error("Couldn't delete blobs", list, error);
  }
}

/** Stores a cost's receipt photo privately; returns its pathname. */
export async function uploadReceipt(tripId: string, file: File): Promise<string> {
  const ext = IMAGE_TYPES[file.type as keyof typeof IMAGE_TYPES];
  const blob = await put(`trips/${tripId}/receipts/receipt.${ext}`, file, {
    access: "private",
    contentType: file.type,
    addRandomSuffix: true,
  });
  return blob.pathname;
}

/** Stores a photo to be scanned; the file name is kept (sanitized) in the path. */
export async function uploadScan(tripId: string, file: File): Promise<string> {
  const ext = IMAGE_TYPES[file.type as keyof typeof IMAGE_TYPES];
  const base =
    file.name
      .replace(/\.[^.]*$/, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 40) || "receipt";
  const blob = await put(`trips/${tripId}/receipts/scan-${base}.${ext}`, file, {
    access: "private",
    contentType: file.type,
    addRandomSuffix: true,
  });
  return blob.pathname;
}
