"use client";

/**
 * Offline support (F30): connection state, the offline banner, the service
 * worker that keeps upcoming trips readable, and links that need a connection.
 */
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useSyncExternalStore, type ComponentProps, type ReactNode } from "react";
import { savedAgo } from "@/lib/offline";
import { PRIVATE_CACHES, type FromWorker, type ToWorker } from "@/sw/rules";
import { Icon } from "./icon";
import { Button, ButtonLink, OfflineBanner } from "./ui";

/* ---------- Connection state ---------- */

function subscribeOnline(onChange: () => void) {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

/** False while the browser reports no connection. Always true on the server. */
export function useOnline(): boolean {
  return useSyncExternalStore(
    subscribeOnline,
    () => navigator.onLine,
    () => true,
  );
}

/** Explains what's unavailable; for an action's accessible name or a note. */
export const NEEDS_CONNECTION = "needs a connection";

/** The offline banner at the top of every screen (Main, S-* boards). */
export function ConnectionBanner() {
  const online = useOnline();
  const path = usePathname();
  if (online) return null;
  return <OfflineBanner>{bannerText(path)}</OfflineBanner>;
}

/** Per-screen wording (S-Entry, S-Map); otherwise the banner's general line. */
function bannerText(path: string): string | undefined {
  if (path === "/") return "Offline · showing your saved trips. New trips need a connection.";
  if (/\/map$/.test(path)) return "You’re offline — the map needs a connection.";
  return undefined;
}

/* ---------- Saved copy ---------- */

/** Kept in the browser so "saved N min ago" survives a reload while offline. */
const READY_KEY = "gt-offline-at";

let readyAt: number | null = null;
const readyListeners = new Set<() => void>();

function storedReadyAt(): number | null {
  if (readyAt !== null) return readyAt;
  try {
    const n = Number(localStorage.getItem(READY_KEY));
    return n > 0 ? n : null;
  } catch {
    return null;
  }
}

function setReadyAt(at: number | null) {
  readyAt = at;
  try {
    if (at) localStorage.setItem(READY_KEY, String(at));
    else localStorage.removeItem(READY_KEY);
  } catch {
    // Private mode or storage full: the time just won't survive a reload.
  }
  readyListeners.forEach((l) => l());
}

function subscribeReady(onChange: () => void) {
  readyListeners.add(onChange);
  return () => readyListeners.delete(onChange);
}

/** When the service worker last finished saving upcoming trips, or null. */
export function useOfflineReadyAt(): number | null {
  return useSyncExternalStore(subscribeReady, storedReadyAt, () => null);
}

/** "saved 2 min ago" for the saved copy, kept current; null until trips are saved. */
export function useSavedAgo(): string | null {
  const at = useOfflineReadyAt();
  // The time, to the half minute, in the browser only (not while prerendering).
  const now = useSyncExternalStore(
    (onChange) => {
      const t = setInterval(onChange, 30_000);
      return () => clearInterval(t);
    },
    () => Math.floor(Date.now() / 30_000) * 30_000,
    () => null,
  );
  return at && now ? savedAgo(at, Math.max(now, at)) : null;
}

async function tellWorker(message: ToWorker) {
  const registration = await navigator.serviceWorker.ready;
  registration.active?.postMessage(message);
}

/**
 * Registers the service worker (production builds only: in development it
 * would serve stale pages), asks it to save upcoming trips, and refreshes the
 * page's data when the connection comes back.
 */
export function OfflineSupport() {
  const router = useRouter();

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    if (process.env.NODE_ENV !== "production") {
      // Drop a worker left behind by a production run on this address.
      void navigator.serviceWorker
        .getRegistrations()
        .then((all) => all.forEach((r) => void r.unregister()));
      return;
    }

    const onMessage = (event: MessageEvent<FromWorker>) => {
      if (event.data?.type !== "offline-ready") return;
      setReadyAt(event.data.at);
    };
    const onOnline = () => {
      router.refresh();
      void tellWorker({ type: "warm", force: true });
    };

    navigator.serviceWorker.addEventListener("message", onMessage);
    window.addEventListener("online", onOnline);
    navigator.serviceWorker
      .register("/sw.js", { scope: "/", updateViaCache: "none" })
      .then(() => tellWorker({ type: "warm" }))
      .catch(() => {});

    return () => {
      navigator.serviceWorker.removeEventListener("message", onMessage);
      window.removeEventListener("online", onOnline);
    };
  }, [router]);

  return null;
}

/** "Offline copy ready" in the laptop header (L-* boards), once trips are saved. */
export function OfflineReady({ className }: { className?: string }) {
  const ago = useSavedAgo();
  const online = useOnline();
  if (!ago) return null;
  return (
    <span className={`row small muted ${className ?? ""}`} style={{ gap: 6 }}>
      <Icon name={online ? "check" : "offline"} size="s" />
      {online ? "Synced · offline copy ready" : `Offline · ${ago}`}
    </span>
  );
}

/**
 * Signed out: forget the saved trips. Rendered on the sign-in screen, which is
 * where every signed-out visit ends up (sign out, expired session).
 */
export function ForgetOfflineCopy() {
  useEffect(() => {
    if (!("caches" in window)) return;
    void Promise.all(PRIVATE_CACHES.map((name) => caches.delete(name)));
    setReadyAt(null);
    navigator.serviceWorker?.controller?.postMessage({ type: "forget" } satisfies ToWorker);
  }, []);
  return null;
}

/* ---------- Actions that need a connection ---------- */

/**
 * A link to an edit screen. Offline it is shown dimmed and does nothing, and
 * its name says it needs a connection (S-Costs "Offline · read only").
 */
export function OnlineLink({
  className,
  children,
  "aria-label": label,
  ...rest
}: ComponentProps<typeof Link>) {
  const online = useOnline();
  if (online) {
    return (
      <Link className={className} aria-label={label} {...rest}>
        {children}
      </Link>
    );
  }
  return (
    <span
      className={className}
      role="link"
      aria-disabled="true"
      data-offline=""
      aria-label={label ? `${label} · ${NEEDS_CONNECTION}` : undefined}
      style={rest.style}
    >
      {children}
      {!label && " "}
      {!label && <span className="sr-only">· {NEEDS_CONNECTION}</span>}
    </span>
  );
}

/** ButtonLink that is disabled offline. */
export function OnlineButtonLink({
  children,
  ...rest
}: ComponentProps<typeof ButtonLink> & { children: ReactNode }) {
  const online = useOnline();
  return (
    <ButtonLink {...rest} disabled={!online}>
      {children}
      {!online && " "}
      {!online && <span className="sr-only">· {NEEDS_CONNECTION}</span>}
    </ButtonLink>
  );
}

/** A form's save button: disabled while saving, and offline (the form can't reach the server). */
export function SaveButton({ pending, children }: { pending: boolean; children: ReactNode }) {
  const online = useOnline();
  return (
    <Button type="submit" block disabled={pending || !online} icon={online ? undefined : "lock"}>
      {children}
      {!online && " · offline"}
    </Button>
  );
}
