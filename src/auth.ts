import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import { isOwnerEmail } from "@/lib/owner";

/**
 * Google sign-in for the owner only (F1).
 * Sessions are signed JWT cookies, so no auth tables are needed.
 */
export const { handlers, auth, signIn, signOut } = NextAuth({
  providers: [
    Google({
      // Always show the account picker: the owner may be signed in to several Google accounts.
      authorization: { params: { prompt: "select_account" } },
    }),
  ],
  session: { strategy: "jwt", maxAge: 60 * 60 * 24 * 30 },
  pages: { signIn: "/sign-in", error: "/sign-in" },
  callbacks: {
    // Returning false sends the user to /sign-in?error=AccessDenied.
    signIn({ account, profile }) {
      if (account?.provider !== "google") return false;
      return profile?.email_verified === true && isOwnerEmail(profile.email);
    },
    // Used by proxy.ts: every route except the public ones needs the owner.
    authorized({ auth, request }) {
      const owner = isOwnerEmail(auth?.user?.email);
      if (request.nextUrl.pathname === "/sign-in") {
        // Already signed in: skip the sign-in screen.
        return owner ? Response.redirect(new URL("/", request.nextUrl)) : true;
      }
      return owner;
    },
  },
});
