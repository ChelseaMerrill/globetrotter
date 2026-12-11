"use client";

import { useRouter } from "next/navigation";
import { useId, useState, useSyncExternalStore } from "react";
import { Icon } from "@/components/icon";
import { startScan } from "@/app/trips/scan-actions";
import { shrinkImage } from "@/lib/shrink-image";
import s from "./scan.module.css";

const subscribe = (cb: () => void) => {
  window.addEventListener("online", cb);
  window.addEventListener("offline", cb);
  return () => {
    window.removeEventListener("online", cb);
    window.removeEventListener("offline", cb);
  };
};

/** Scan receipt, step 0 (P-ScanCapture): the phone's camera or a saved photo. */
export function ScanCapture({ tripId }: { tripId: string }) {
  const router = useRouter();
  const online = useSyncExternalStore(
    subscribe,
    () => navigator.onLine,
    () => true,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const camera = useId();
  const library = useId();

  async function pick(file: File | undefined) {
    if (!file) return;
    setError(null);
    setBusy(true);
    try {
      // Receipts need detail, so keep more pixels than other photos.
      const photo = await shrinkImage(file, 2400, 0.88);
      const form = new FormData();
      form.set("photo", photo);
      const r = await startScan(tripId, form);
      if (r.draftId) {
        router.push(`/trips/${tripId}/costs/scan/${r.draftId}`);
        return;
      }
      setError(r.error ?? "Couldn’t upload the photo.");
    } catch {
      setError("Couldn’t read that photo. Try a JPEG or PNG.");
    }
    setBusy(false);
  }

  const input = (id: string, label: string, capture: boolean) => (
    <input
      id={id}
      type="file"
      accept="image/*"
      className="sr-only"
      aria-label={label}
      disabled={busy || !online}
      {...(capture ? { capture: "environment" as const } : {})}
      onChange={(e) => {
        void pick(e.target.files?.[0]);
        e.target.value = "";
      }}
    />
  );

  return (
    <main className={s.capture}>
      <header className="topbar">
        <a
          className={`iconbtn ${s.light}`}
          href={`/trips/${tripId}/costs`}
          aria-label="Close"
          onClick={(e) => {
            if (window.history.length > 1) {
              e.preventDefault();
              window.history.back();
            }
          }}
        >
          <Icon name="close" />
        </a>
        <h1 className={`h3 sp ${s.light}`} style={{ textAlign: "center", fontSize: 17 }}>
          Scan receipt
        </h1>
        <span style={{ width: 44 }} />
      </header>

      {!online ? (
        <div className={s.offlineBox} role="status">
          <Icon name="offline" size="xl" />
          <h2 className="h2">Scanning needs a connection</h2>
          <p className="small">
            Snap the receipt with your camera now and scan it when you’re back online, or enter the
            cost by hand later.
          </p>
        </div>
      ) : (
        <div className={s.frame} aria-hidden="true">
          <div className={s.paper}>
            <span className={s.paperTitle} />
            {Array.from({ length: 8 }, (_, i) => (
              <span key={i} className={s.paperLine}>
                <span />
                <span />
              </span>
            ))}
          </div>
          <span className={`${s.corner} ${s.tl}`} />
          <span className={`${s.corner} ${s.tr}`} />
          <span className={`${s.corner} ${s.bl}`} />
          <span className={`${s.corner} ${s.br}`} />
          <span className={s.hint}>
            {busy ? "Uploading…" : "Fit the whole receipt inside the corners"}
          </span>
        </div>
      )}

      <ul className={s.tips} aria-label="Tips">
        <li>
          <Icon name="check" size="s" />
          Flat
        </li>
        <li>
          <Icon name="flash" size="s" />
          Good light
        </li>
        <li>
          <Icon name="info" size="s" />
          No glare
        </li>
      </ul>
      {error && (
        <p className={s.error} role="alert">
          {error}
        </p>
      )}

      <div className={s.controls}>
        <label htmlFor={library} className={s.library} data-disabled={busy || !online}>
          <Icon name="image" />
          {input(library, "Choose a photo", false)}
        </label>
        <label htmlFor={camera} className={s.shutter} data-disabled={busy || !online}>
          <span />
          {input(camera, "Take photo", true)}
        </label>
        <span style={{ width: 52 }} />
      </div>
    </main>
  );
}
