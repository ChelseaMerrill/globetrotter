"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { Button } from "./ui";
import type { IconName } from "./icon";

/** Native <dialog> keeps focus trapped and Esc-to-close for free. */
function useModal(open: boolean) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return ref;
}

export function Sheet({
  open,
  onClose,
  label,
  children,
}: {
  open: boolean;
  onClose: () => void;
  label: string;
  children: ReactNode;
}) {
  const ref = useModal(open);
  return (
    <dialog
      ref={ref}
      className="sheet"
      aria-label={label}
      // React passes a nested dialog's close up the tree; only react to our own.
      onClose={(e) => e.target === e.currentTarget && onClose()}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <span className="grab" aria-hidden="true" />
      {children}
    </dialog>
  );
}

export function Dialog({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}) {
  const ref = useModal(open);
  const titleId = useId();
  return (
    <dialog
      ref={ref}
      className="dialog"
      aria-labelledby={titleId}
      onClose={(e) => e.target === e.currentTarget && onClose()}
    >
      <h2 id={titleId} className="h2">
        {title}
      </h2>
      {children}
    </dialog>
  );
}

/**
 * Destructive confirmation: name the thing, state the consequence,
 * make the safe choice the quiet one (Main board). Wording everywhere:
 * title `Delete “Name”?`, confirm `Delete <thing>` (danger), cancel `Keep it`
 * (`Cancel` only when the person types to confirm, as for a trip).
 */
export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  consequence,
  confirmLabel,
  cancelLabel = "Keep it",
  confirmIcon = "trash",
  children,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  consequence: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  confirmIcon?: IconName;
  /** Extra content, e.g. a type-the-name input. */
  children?: ReactNode;
}) {
  return (
    <Dialog open={open} onClose={onClose} title={title}>
      <p className="muted small" style={{ margin: 0 }}>
        {consequence}
      </p>
      {children}
      <div className="row" style={{ justifyContent: "flex-end", marginTop: 6 }}>
        <Button variant="ghost" small onClick={onClose}>
          {cancelLabel}
        </Button>
        <Button variant="danger" small icon={confirmIcon} onClick={onConfirm}>
          {confirmLabel}
        </Button>
      </div>
    </Dialog>
  );
}

export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          className={o.value === value ? "on" : undefined}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
