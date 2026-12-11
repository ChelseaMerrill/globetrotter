"use client";

import type { ReactNode } from "react";
import { useOnline } from "@/components/offline";

/** Shown only while offline: notes on what the saved copy holds (S-Entry · Home offline). */
export function OfflineOnly({ children }: { children: ReactNode }) {
  return useOnline() ? null : children;
}
