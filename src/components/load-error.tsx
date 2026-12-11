"use client";

import { useEffect } from "react";
import { Alert, Button } from "./ui";

/**
 * Inline "couldn't load" error with Retry (F33; S-Entry, S-Itinerary, S-Costs).
 * Use it as a route's error.tsx body: `<LoadError title="Couldn’t load costs" retry={retry} />`.
 */
export function LoadError({
  title,
  retry,
  error,
}: {
  title: string;
  retry: () => void;
  /** Logged for debugging; never shown. */
  error?: unknown;
}) {
  useEffect(() => {
    if (error) console.error(error);
  }, [error]);
  return (
    <Alert
      title={title}
      action={
        <Button variant="sec" small icon="retry" onClick={retry}>
          Retry
        </Button>
      }
    >
      Check your connection and try again.
    </Alert>
  );
}
