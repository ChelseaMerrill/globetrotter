// Optimistic auth check on every page (reads the session cookie only).
// Data and actions are guarded again with requireOwner() in src/lib/auth-guard.ts.
export { auth as proxy } from "@/auth";

export const config = {
  matcher: [
    // Everything except Auth.js endpoints, Next internals and public static files.
    "/((?!api/auth|_next/static|_next/image|favicon.ico|brand/|textures/).*)",
  ],
};
