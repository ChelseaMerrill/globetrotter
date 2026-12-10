import { get } from "@vercel/blob";
import { assertOwner, NotAuthorizedError } from "@/lib/auth-guard";
import { safeFileName } from "@/lib/items";

/**
 * Serves private Blob files (covers, attachments, receipts) to the owner only.
 * `?name=` names the file; `&download=1` saves it instead of opening it.
 */
export async function GET(request: Request, { params }: RouteContext<"/files/[...path]">) {
  try {
    await assertOwner();
  } catch (error) {
    if (error instanceof NotAuthorizedError) return new Response("Not found", { status: 404 });
    throw error;
  }

  const pathname = (await params).path.join("/");
  if (!pathname.startsWith("trips/") || pathname.includes("..")) {
    return new Response("Not found", { status: 404 });
  }

  const result = await get(pathname, {
    access: "private",
    ifNoneMatch: request.headers.get("if-none-match") ?? undefined,
  }).catch(() => null);
  if (!result) return new Response("Not found", { status: 404 });
  if (result.statusCode === 304) return new Response(null, { status: 304 });

  const query = new URL(request.url).searchParams;
  const name = query.get("name");
  const disposition = name
    ? `${query.get("download") === "1" ? "attachment" : "inline"}; filename="${safeFileName(name)}"`
    : null;

  return new Response(result.stream, {
    headers: {
      ...(disposition ? { "Content-Disposition": disposition } : {}),
      "Content-Type": result.blob.contentType,
      "Content-Length": String(result.blob.size),
      ETag: result.blob.etag,
      // Private: browsers may keep it, shared caches may not.
      "Cache-Control": "private, max-age=86400",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
