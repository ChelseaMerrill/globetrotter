import { getOfflineUrls } from "@/data/offline";
import { assertOwner, NotAuthorizedError } from "@/lib/auth-guard";

/**
 * What the service worker should keep for offline viewing (F30): upcoming
 * trips' pages and files. Owner only, and never stored by any cache on the way.
 */
export async function GET() {
  try {
    await assertOwner();
  } catch (error) {
    if (error instanceof NotAuthorizedError) return new Response("Not signed in", { status: 401 });
    throw error;
  }
  return Response.json(
    { urls: await getOfflineUrls() },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
