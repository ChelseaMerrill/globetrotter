import { Suspense } from "react";
import { Skeleton } from "@/components/ui";
import { requireOwner } from "@/lib/auth-guard";

/** Reads the session, so it streams in behind a Suspense boundary. */
async function SignedInAs() {
  const user = await requireOwner();
  return (
    <p className="muted" style={{ margin: 0 }}>
      Signed in as {user.email}. Trips and travel stats arrive with Home (#7).
    </p>
  );
}

// Placeholder until Home (#7).
export default function Home() {
  return (
    <main className="page">
      <h1 className="h1">Home</h1>
      <Suspense fallback={<Skeleton width="80%" height={20} />}>
        <SignedInAs />
      </Suspense>
    </main>
  );
}
