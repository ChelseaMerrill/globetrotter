import { placePhoto } from "@/data/places";
import { assertOwner, NotAuthorizedError } from "@/lib/auth-guard";

/**
 * A Google Places photo (`?ref=places/…/photos/…`), fetched on the server so
 * the API key stays private. Owner only.
 */
export async function GET(request: Request) {
  try {
    await assertOwner();
  } catch (error) {
    if (error instanceof NotAuthorizedError) return new Response("Not found", { status: 404 });
    throw error;
  }
  const ref = new URL(request.url).searchParams.get("ref") ?? "";
  const photo = await placePhoto(ref);
  if (!photo?.body) return new Response("Not found", { status: 404 });
  return new Response(photo.body, {
    headers: {
      "Content-Type": photo.headers.get("content-type") ?? "image/jpeg",
      "Cache-Control": "private, max-age=86400",
    },
  });
}
