"use client";

import { useState, type CSSProperties, type ReactNode } from "react";

/**
 * A trip's cover picture that shows `fallback` (the color wash) instead when
 * it can't load: a destination without a Places photo, or offline.
 */
export function CoverImage({
  src,
  fallback,
  className,
  style,
  lazy,
}: {
  src: string;
  fallback: ReactNode;
  className?: string;
  style?: CSSProperties;
  lazy?: boolean;
}) {
  const [failed, setFailed] = useState<string | null>(null);
  if (failed === src) return fallback;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- private files and Places photos, served by the app
    <img
      src={src}
      alt=""
      className={className}
      style={style}
      loading={lazy ? "lazy" : undefined}
      onError={() => setFailed(src)}
    />
  );
}
