"use client";

import { useEffect, useState } from "react";
import { Toast } from "@/components/ui";
import styles from "./costs.module.css";

/** "Cost saved" after Add/Edit cost; clears ?saved= so a reload doesn't repeat it. */
export function SavedToast({ message }: { message: string }) {
  const [shown, setShown] = useState(true);
  useEffect(() => {
    const url = new URL(window.location.href);
    url.searchParams.delete("saved");
    url.searchParams.delete("n");
    window.history.replaceState(window.history.state, "", url);
    const t = setTimeout(() => setShown(false), 4000);
    return () => clearTimeout(t);
  }, []);
  if (!shown) return null;
  return (
    <div className={styles.toast}>
      <Toast>{message}</Toast>
    </div>
  );
}
