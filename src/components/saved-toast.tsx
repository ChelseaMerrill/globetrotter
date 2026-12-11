"use client";

import { useEffect, useState } from "react";
import { Toast } from "./ui";
import s from "./saved-toast.module.css";

/**
 * A success toast ("Cost saved", "Item deleted"). Used after a redirect with
 * `?saved=…&n=…` (it clears those so a reload doesn't repeat it) or straight
 * from a client action; key it by a nonce so each save shows anew.
 *
 * The message fills in just after the status region appears, so screen
 * readers announce it (a region that mounts already filled is often missed).
 */
export function SavedToast({ message }: { message: string }) {
  const [text, setText] = useState("");
  const [shown, setShown] = useState(true);
  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.has("saved")) {
      url.searchParams.delete("saved");
      url.searchParams.delete("n");
      window.history.replaceState(window.history.state, "", url);
    }
    const fill = setTimeout(() => setText(message), 60);
    const hide = setTimeout(() => setShown(false), 4000);
    return () => {
      clearTimeout(fill);
      clearTimeout(hide);
    };
  }, [message]);
  if (!shown) return null;
  return (
    <div className={s.toast} data-empty={text ? undefined : ""}>
      <Toast>{text}</Toast>
    </div>
  );
}
