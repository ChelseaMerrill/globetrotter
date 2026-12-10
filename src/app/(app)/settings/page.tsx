import type { Metadata } from "next";
import { Suspense } from "react";
import { signOut } from "@/auth";
import { Skeleton } from "@/components/ui";
import { requireOwner } from "@/lib/auth-guard";

export const metadata: Metadata = { title: "App settings · Globetrotter" };

async function signOutAction() {
  "use server";
  await signOut({ redirectTo: "/sign-in" });
}

async function Account() {
  const user = await requireOwner();
  return (
    <p className="muted" style={{ margin: 0 }}>
      Signed in as {user.email}
    </p>
  );
}

// Placeholder until App settings (#5): home currency and account details.
export default function SettingsPage() {
  return (
    <main className="page">
      <h1 className="h1">App settings</h1>
      <Suspense fallback={<Skeleton width="70%" height={20} />}>
        <Account />
      </Suspense>
      <form action={signOutAction}>
        <button type="submit" className="btn sec">
          Sign out
        </button>
      </form>
    </main>
  );
}
