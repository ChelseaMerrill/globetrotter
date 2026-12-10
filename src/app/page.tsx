import { Suspense } from "react";
import { signOut } from "@/auth";
import { requireOwner } from "@/lib/auth-guard";
import { Skeleton } from "@/components/ui";

async function signOutAction() {
  "use server";
  await signOut({ redirectTo: "/sign-in" });
}

/** Reads the session, so it streams in behind a Suspense boundary. */
async function SignedInAs() {
  const user = await requireOwner();
  return (
    <p className="muted" style={{ margin: 0 }}>
      Signed in as {user.email}. Screens arrive with the Phase 0 and Phase 1 issues.
    </p>
  );
}

// Placeholder until Home (#7). Sign out moves to App settings in #5.
export default function Home() {
  return (
    <main className="col" style={{ padding: 24, gap: 16, maxWidth: 480 }}>
      <h1 className="h1">Globetrotter</h1>
      <Suspense fallback={<Skeleton width="80%" height={20} />}>
        <SignedInAs />
      </Suspense>
      <form action={signOutAction}>
        <button type="submit" className="btn sec">
          Sign out
        </button>
      </form>
    </main>
  );
}
