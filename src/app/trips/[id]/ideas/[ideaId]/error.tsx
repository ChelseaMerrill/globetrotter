"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { Icon } from "@/components/icon";
import { LoadError } from "@/components/load-error";
import s from "./idea-detail.module.css";

/** An idea couldn't load (F33): inline error with Retry, and a way back to the board. */
export default function IdeaError({ error, retry }: { error: unknown; retry: () => void }) {
  const { id } = useParams<{ id: string }>();
  return (
    <main className={s.screen}>
      <header className="topbar">
        <Link className="iconbtn" href={`/trips/${id}/ideas`} aria-label="Back to ideas">
          <Icon name="chevronLeft" />
        </Link>
        <h1 className="h3 sp" style={{ textAlign: "center", fontSize: 17 }}>
          Idea
        </h1>
        <span style={{ width: 44 }} />
      </header>
      <div className={s.body}>
        <LoadError title="Couldn’t load this idea" retry={retry} error={error} />
      </div>
    </main>
  );
}
