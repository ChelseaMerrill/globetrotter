import type { Metadata } from "next";
import { Suspense } from "react";
import { signIn } from "@/auth";
import { ForgetOfflineCopy } from "@/components/offline";
import { Alert, PassportStamp } from "@/components/ui";
import styles from "./sign-in.module.css";

export const metadata: Metadata = { title: "Sign in · Globetrotter" };

async function continueWithGoogle() {
  "use server";
  await signIn("google", { redirectTo: "/" });
}

/** Reads the URL, so it streams in after the static shell. */
async function SignInError({
  searchParams,
}: {
  searchParams: PageProps<"/sign-in">["searchParams"];
}) {
  const { error } = await searchParams;
  if (!error) return null;
  return (
    <div style={{ textAlign: "left", width: "100%" }}>
      {error === "AccessDenied" ? (
        <Alert title="This app is private.">
          That account isn’t allowed. Sign in with the owner’s Google account.
        </Alert>
      ) : (
        <Alert title="Sign-in didn’t work.">Please try again.</Alert>
      )}
    </div>
  );
}

// A signed-in owner never sees this page: proxy.ts redirects them to "/".
export default function SignInPage({ searchParams }: PageProps<"/sign-in">) {
  return (
    <main className={styles.page}>
      {/* Signed out: the saved offline copy of the owner's trips goes too. */}
      <ForgetOfflineCopy />
      <div className={styles.hero} aria-hidden="true">
        {/* eslint-disable-next-line @next/next/no-img-element -- static decorative SVG */}
        <img className={styles.map} src="/brand/sign-in-map.svg" alt="" />
        <div className={`pinimg ${styles.postcard} ${styles.postcardLeft}`}>
          <div className="wash wash-terra" style={{ height: 110 }} />
        </div>
        <div className={`pinimg ${styles.postcard} ${styles.postcardRight}`}>
          <div className="wash wash-ocean" style={{ height: 110 }} />
        </div>
        <PassportStamp
          top="GLOBE"
          middle="TROTTER"
          bottom="EST. 2025"
          color="#A84A2B"
          size={96}
          rotate={-12}
          style={{ right: 22, top: 40 }}
        />
        <PassportStamp
          top="PASSPORT"
          middle="✈"
          bottom="CONTROL"
          color="#245F82"
          shape="rect"
          size={80}
          rotate={6}
          style={{ left: 24, top: 36 }}
        />
      </div>

      <div className={styles.panel}>
        <h1 className="disp" style={{ margin: 0, fontSize: 44, fontWeight: 600, lineHeight: 1 }}>
          Globetrotter
        </h1>
        <p className="muted" style={{ margin: 0, fontSize: 16 }}>
          Plan it, live it, settle up.
        </p>
        <Suspense fallback={null}>
          <SignInError searchParams={searchParams} />
        </Suspense>
        <span className="sp" />
        <form action={continueWithGoogle} style={{ width: "100%" }}>
          <button type="submit" className={`btn sec block ${styles.google}`}>
            <span aria-hidden="true" className={styles.g}>
              G
            </span>
            Continue with Google
          </button>
        </form>
        <p className="tiny muted" style={{ margin: 0 }}>
          Private app · only the owner’s account can sign in
        </p>
      </div>
    </main>
  );
}
