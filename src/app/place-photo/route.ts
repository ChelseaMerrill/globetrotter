import { photoForPlace, placePhoto } from "@/data/places";
import { assertOwner, NotAuthorizedError } from "@/lib/auth-guard";

/**
 * A Google Places photo, fetched on the server so the API key stays private.
 * Owner only. `?ref=places/…/photos/…` names a photo; `?place=<place id>`
 * asks for that place's own photo (a trip's destination cover).
 */
export async function GET(request: Request) {
  try {
    await assertOwner();
  } catch (error) {
    if (error instanceof NotAuthorizedError) return new Response("Not found", { status: 404 });
    throw error;
  }
  const params = new URL(request.url).searchParams;
  const place = params.get("place");
  const photo = place ? await photoForPlace(place) : await placePhoto(params.get("ref") ?? "");
  if (!photo?.body) return new Response("Not found", { status: 404 });
  return new Response(photo.body, {
    headers: {
      "Content-Type": photo.headers.get("content-type") ?? "image/jpeg",
      "Cache-Control": "private, max-age=86400",
    },
  });
}
