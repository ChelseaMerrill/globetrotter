import type { BrowserContext } from "@playwright/test";
import { encode } from "next-auth/jwt";

/** Auth.js cookie name on http://localhost (no __Secure- prefix). */
export const SESSION_COOKIE = "authjs.session-token";

/**
 * Signs a browser context in without Google by writing the same signed
 * session cookie Auth.js would. Uses AUTH_SECRET from .env.local.
 */
export async function signInAs(context: BrowserContext, email = process.env.OWNER_EMAIL) {
  const secret = process.env.AUTH_SECRET;
  if (!secret || !email) throw new Error("AUTH_SECRET and OWNER_EMAIL must be set in .env.local");
  const value = await encode({
    token: { email, name: "Test", sub: "e2e" },
    secret,
    salt: SESSION_COOKIE,
  });
  await context.addCookies([
    { name: SESSION_COOKIE, value, url: "http://localhost:3000", httpOnly: true, sameSite: "Lax" },
  ]);
}
