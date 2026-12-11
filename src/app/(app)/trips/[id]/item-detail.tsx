"use client";

import Link from "next/link";
import { startTransition, useActionState, useRef, useState, type ReactNode } from "react";
import { Icon, type IconName } from "@/components/icon";
import { NEEDS_CONNECTION, OnlineLink, useOnline } from "@/components/offline";
import { ConfirmDialog } from "@/components/overlays";
import { Alert, IconButton, IdeaStatusPill, Stamp } from "@/components/ui";
import {
  addAttachment,
  deleteItem,
  removeAttachment,
  type DetailState,
} from "@/app/trips/item-detail-actions";
import { whenText, type CalendarItem, type ItemAttachment } from "@/lib/itinerary";
import { attachmentHref } from "@/lib/files";
import { attachmentInfo, checkAttachment, navigateUrl } from "@/lib/items";
import { formatMoney } from "@/lib/money/format";
import { shrinkImage } from "@/lib/shrink-image";
import s from "./itinerary.module.css";

/** Item detail (P-ItemDetail, F13, F14, F16): everything about one plan, plus Navigate. */
export function ItemDetail({
  tripId,
  item,
  onEdit,
  onClose,
  onDeleted,
}: {
  tripId: string;
  item: CalendarItem;
  onEdit: () => void;
  onClose: () => void;
  /** After a delete: close with a toast. */
  onDeleted: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  // Offline it's read-only (F30): tickets and confirmation numbers still open.
  const online = useOnline();
  const offline = online ? {} : { disabled: true, "data-offline": "" };
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const files = item.attachments ?? [];
  const links = item.links ?? [];
  const costs = item.costs ?? [];

  const remove = async () => {
    setDeleting(true);
    const result = await deleteItem(tripId, item.id);
    setDeleting(false);
    setConfirming(false);
    if (result.error) setDeleteError(result.error);
    else onDeleted();
  };

  const extras = [
    files.length && `${files.length} ${files.length === 1 ? "attachment" : "attachments"}`,
    links.length && `${links.length} ${links.length === 1 ? "link" : "links"}`,
  ].filter(Boolean);

  return (
    <div className={s.detail}>
      <div className="row">
        <span className="sp" />
        <IconButton
          icon="edit"
          label={online ? "Edit" : `Edit · ${NEEDS_CONNECTION}`}
          onClick={onEdit}
          {...offline}
        />
        <IconButton
          icon="trash"
          label={online ? "Delete item" : `Delete item · ${NEEDS_CONNECTION}`}
          onClick={() => setConfirming(true)}
          {...offline}
        />
        <IconButton icon="close" label="Close" onClick={onClose} />
      </div>
      <div className="row" style={{ gap: 8, marginTop: -4 }}>
        <Stamp kind="place" category={item.category} />
        {item.status && item.status !== "idea" && <IdeaStatusPill status={item.status} />}
      </div>
      <h2 className={`disp ${s.detailTitle}`}>{item.title}</h2>
      <p className="muted num" style={{ margin: "0 0 6px" }}>
        {whenText(item)}
      </p>

      {deleteError && <Alert title={deleteError} />}

      {item.where && (
        <Row icon="pin" label="Place">
          <strong style={{ fontSize: 15 }}>{item.where}</strong>
        </Row>
      )}

      {item.confirmationNo && (
        <Row icon="receipt" label="Confirmation number">
          <Confirmation value={item.confirmationNo} />
        </Row>
      )}

      {links.length > 0 && (
        <Row icon="link" label="Booking links">
          {links.map((l) => (
            <a
              key={l.url + l.label}
              href={l.url}
              target="_blank"
              rel="noopener noreferrer"
              className={`row ${s.extLink}`}
            >
              {l.label}
              <Icon name="externalLink" size="s" />
            </a>
          ))}
        </Row>
      )}

      <Row icon="paperclip" label="Attachments">
        <Attachments tripId={tripId} itemId={item.id} files={files} online={online} />
      </Row>

      <Row icon="wallet" label={costs.length > 1 ? "Linked costs" : "Linked cost"}>
        {costs.length ? (
          costs.map((c) => (
            <Link key={c.id} href={`/trips/${tripId}/costs`} className={`row ${s.costLink}`}>
              <strong className="money">{formatMoney(c.amountHome, c.homeCurrency)}</strong>
              <span className="small muted">
                · paid by {c.paidBy}
                {c.people > 1 ? ` · split ${c.people} ways` : ""}
              </span>
            </Link>
          ))
        ) : (
          <span className="small muted">None yet.</span>
        )}
        <OnlineLink
          href={`/trips/${tripId}/costs/new?item=${item.id}`}
          className={`row ${s.extLink}`}
        >
          <Icon name="plus" size="s" />
          Add a cost for this
        </OnlineLink>
      </Row>

      {item.ideaId && item.ideaName && (
        <Row icon="ideas" label="From idea">
          <Link href={`/trips/${tripId}/ideas/${item.ideaId}`} style={{ fontWeight: 600 }}>
            {item.ideaName}
          </Link>
        </Row>
      )}

      {item.notes && (
        <Row icon="edit" label="Notes">
          <p className={`small ${s.notesText}`}>{item.notes}</p>
        </Row>
      )}

      {!online && (
        <p className={`card small ${s.offlineNote}`}>
          <strong>Navigate</strong> needs a connection. Your tickets and confirmation numbers still
          open.
        </p>
      )}
      <div className="row" style={{ gap: 10, marginTop: 14 }}>
        {online ? (
          <a
            className="btn pri"
            style={{ flex: 1 }}
            href={navigateUrl({ lat: item.lat, lng: item.lng, query: item.where ?? item.title })}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Navigate to ${item.title} in Google Maps`}
          >
            <Icon name="navigate" size="s" />
            Navigate
          </a>
        ) : (
          <button type="button" className="btn dis" style={{ flex: 1 }} disabled>
            <Icon name="navigate" size="s" />
            Navigate · offline
          </button>
        )}
        <button
          type="button"
          className={online ? "btn sec" : "btn dis"}
          style={{ flex: 1 }}
          onClick={onEdit}
          disabled={!online}
        >
          <Icon name={online ? "edit" : "lock"} size="s" />
          {online ? "Edit" : "Edit · offline"}
        </button>
      </div>

      <ConfirmDialog
        open={confirming}
        onClose={() => setConfirming(false)}
        onConfirm={remove}
        title={`Delete “${item.title}”?`}
        consequence={
          extras.length
            ? `Its ${extras.join(" and ")} go too. Linked costs stay, just unlinked.`
            : "Linked costs stay, just unlinked."
        }
        confirmLabel={deleting ? "Deleting…" : "Delete item"}
        cancelLabel="Keep it"
      />
    </div>
  );
}

function Row({ icon, label, children }: { icon: IconName; label: string; children: ReactNode }) {
  return (
    <div className={s.detailRow}>
      <span className="muted" style={{ paddingTop: 2 }}>
        <Icon name={icon} />
      </span>
      <div className="col sp" style={{ gap: 4, minWidth: 0 }}>
        <span className="tiny muted" style={{ fontWeight: 600 }}>
          {label}
        </span>
        {children}
      </div>
    </div>
  );
}

function Confirmation({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="row" style={{ gap: 4 }}>
      <strong className={`num ${s.confirmation}`}>{value}</strong>
      <button
        type="button"
        className="iconbtn"
        aria-label="Copy confirmation number"
        style={{ width: 36, height: 36 }}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          } catch {
            // Clipboard blocked: the number is still selectable.
          }
        }}
      >
        <Icon name={copied ? "check" : "copy"} size="s" />
      </button>
      <span role="status" className="tiny muted">
        {copied ? "Copied" : ""}
      </span>
    </div>
  );
}

const fileHref = (f: ItemAttachment, download = false) =>
  attachmentHref(f.url, f.fileName, download);

function Attachments({
  tripId,
  itemId,
  files,
  online,
}: {
  tripId: string;
  itemId: string;
  files: ItemAttachment[];
  online: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [state, upload, uploading] = useActionState(
    addAttachment.bind(null, tripId, itemId),
    {} as DetailState,
  );
  const [localError, setLocalError] = useState<string | null>(null);
  const [removing, setRemoving] = useState<ItemAttachment | null>(null);
  const [removeError, setRemoveError] = useState<string | null>(null);
  const error = localError ?? removeError ?? state.error;

  async function pick(file: File | undefined) {
    setLocalError(null);
    setRemoveError(null);
    if (!file) return;
    let chosen = file;
    // Photos are shrunk (and stripped of location data) before upload.
    if (file.type.startsWith("image/")) {
      try {
        const small = await shrinkImage(file);
        chosen = new File([small], file.name.replace(/\.\w+$/, "") + ".jpg", {
          type: "image/jpeg",
        });
      } catch {
        setLocalError("Couldn’t read that photo. Try a JPEG or PNG.");
        return;
      }
    }
    const problem = checkAttachment(chosen);
    if (problem) return setLocalError(problem);
    const form = new FormData();
    form.set("file", chosen);
    startTransition(() => upload(form));
  }

  return (
    <>
      <ul className={s.files} aria-label="Attachments">
        {files.map((f) => (
          <li key={f.id} className={`card row ${s.file}`}>
            <a href={fileHref(f)} target="_blank" rel="noopener" className={`row sp ${s.fileOpen}`}>
              <span
                style={{ color: f.mimeType === "application/pdf" ? "var(--err)" : "var(--sight)" }}
              >
                <Icon name={f.mimeType === "application/pdf" ? "file" : "image"} />
              </span>
              <span className="col" style={{ minWidth: 0 }}>
                <strong className={`small ${s.fileName}`}>{f.fileName}</strong>
                <span className="tiny muted">{attachmentInfo(f.mimeType, f.size)}</span>
              </span>
            </a>
            <a
              className="iconbtn"
              href={fileHref(f, true)}
              download={f.fileName}
              aria-label={`Download ${f.fileName}`}
            >
              <Icon name="download" size="s" />
            </a>
            <IconButton
              icon="close"
              label={`Remove ${f.fileName}${online ? "" : ` · ${NEEDS_CONNECTION}`}`}
              onClick={() => setRemoving(f)}
              disabled={!online}
              data-offline={online ? undefined : ""}
            />
          </li>
        ))}
      </ul>
      <div className="row" style={{ gap: 8 }}>
        <button
          type="button"
          className={`btn ${online ? "sec" : "dis"} sm ${s.attach}`}
          disabled={uploading || !online}
          onClick={() => input.current?.click()}
        >
          <Icon name="plus" size="s" />
          {uploading ? "Attaching…" : files.length ? "Add attachment" : "Attach a ticket or PDF"}
        </button>
        <input
          ref={input}
          type="file"
          accept="application/pdf,image/jpeg,image/png,image/webp"
          className="sr-only"
          tabIndex={-1}
          aria-label="Attachment file"
          onChange={(e) => {
            void pick(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
      </div>
      {error && (
        <span role="alert" className="small" style={{ color: "var(--err)" }}>
          {error}
        </span>
      )}
      <ConfirmDialog
        open={!!removing}
        onClose={() => setRemoving(null)}
        onConfirm={async () => {
          const f = removing;
          setRemoving(null);
          if (!f) return;
          const result = await removeAttachment(tripId, f.id);
          setRemoveError(result.error ?? null);
        }}
        title={`Remove “${removing?.fileName ?? "file"}”?`}
        consequence="The file is deleted from the trip."
        confirmLabel="Remove file"
        cancelLabel="Keep it"
      />
    </>
  );
}
