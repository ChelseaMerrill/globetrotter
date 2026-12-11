import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { Icon, type IconName } from "./icon";
import {
  costCategories,
  placeCategories,
  type CostCategory,
  type PlaceCategory,
} from "@/lib/categories";

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

/* ---------- Buttons ---------- */

type Variant = "pri" | "sec" | "ghost" | "dark" | "danger" | "dangerline";
type ButtonLook = {
  variant?: Variant;
  small?: boolean;
  block?: boolean;
  icon?: IconName;
};

function buttonClass({ variant = "pri", small, block }: ButtonLook, disabled?: boolean) {
  return cx("btn", disabled ? "dis" : variant, small && "sm", block && "block");
}

export function Button({
  variant,
  small,
  block,
  icon,
  className,
  children,
  type = "button",
  ...rest
}: ButtonLook & ComponentProps<"button">) {
  return (
    <button
      type={type}
      className={cx(buttonClass({ variant, small, block }, rest.disabled), className)}
      {...rest}
    >
      {icon && <Icon name={icon} size={small ? "s" : "m"} />}
      {children}
    </button>
  );
}

/** A link styled as a button. `disabled` shows it greyed out and not followable (e.g. offline). */
export function ButtonLink({
  variant,
  small,
  block,
  icon,
  className,
  children,
  disabled,
  ...rest
}: ButtonLook & ComponentProps<typeof Link> & { disabled?: boolean }) {
  if (disabled) {
    return (
      <span
        className={cx(buttonClass({ variant, small, block }, true), className)}
        aria-disabled="true"
        role="link"
        style={rest.style}
      >
        {icon && <Icon name={icon} size={small ? "s" : "m"} />}
        {children}
      </span>
    );
  }
  return (
    <Link className={cx(buttonClass({ variant, small, block }), className)} {...rest}>
      {icon && <Icon name={icon} size={small ? "s" : "m"} />}
      {children}
    </Link>
  );
}

/** Icon-only button: `label` is required so screen readers can name it. */
export function IconButton({
  icon,
  label,
  look,
  className,
  type = "button",
  ...rest
}: { icon: IconName; label: string; look?: "bg" | "dark" } & ComponentProps<"button">) {
  return (
    <button type={type} aria-label={label} className={cx("iconbtn", look, className)} {...rest}>
      <Icon name={icon} />
    </button>
  );
}

/* ---------- Category stamps and status pills ---------- */

export function Stamp(
  props: { kind: "place"; category: PlaceCategory } | { kind: "cost"; category: CostCategory },
) {
  const c =
    props.kind === "place" ? placeCategories[props.category] : costCategories[props.category];
  return (
    <span className={`stamp c-${c.tone}`}>
      <Icon name={c.icon} />
      {c.label}
    </span>
  );
}

const ideaStatus = {
  idea: { label: "Idea", cls: "st-idea", icon: undefined },
  planned: { label: "Planned", cls: "st-planned", icon: "calendar" },
  booked: { label: "Booked", cls: "st-booked", icon: "check" },
  done: { label: "Done", cls: "st-done", icon: "check" },
} as const;

const tripStatus = {
  upcoming: { label: "Upcoming", cls: "st-up" },
  now: { label: "In progress", cls: "st-now" },
  past: { label: "Past", cls: "st-past" },
  someday: { label: "Someday", cls: "st-some" },
} as const;

export type IdeaStatus = keyof typeof ideaStatus;
export type TripStatus = keyof typeof tripStatus;

export function IdeaStatusPill({ status }: { status: IdeaStatus }) {
  const s = ideaStatus[status];
  return (
    <span className={`st ${s.cls}`}>
      {s.icon && <Icon name={s.icon} />}
      {s.label}
    </span>
  );
}

/** `day` adds "· Day N" to the in-progress pill; `label` replaces the text ("In 13 days"). */
export function TripStatusPill({
  status,
  day,
  label,
}: {
  status: TripStatus;
  day?: number;
  label?: string;
}) {
  const s = tripStatus[status];
  return (
    <span className={`st ${s.cls}`}>
      {label ?? s.label}
      {!label && status === "now" && day ? ` · Day ${day}` : ""}
    </span>
  );
}

/* ---------- People ---------- */

const avatarColors = ["al", "pr", "jo", "x1", "x2"] as const;

export type Person = { name: string; isMe?: boolean; colorIndex?: number };

/** Avatars always carry an initial, so people never rely on color alone. */
export function Avatar({ person, large }: { person: Person; large?: boolean }) {
  const color = person.isMe ? "me" : avatarColors[(person.colorIndex ?? 0) % avatarColors.length];
  const text = person.isMe ? "Me" : person.name.trim().charAt(0).toUpperCase();
  return (
    <span className={cx("av", color, large && "lg")} title={person.name}>
      {text}
    </span>
  );
}

/**
 * Overlapping avatars, then "+N" for the rest (S-Long: 12 travelers).
 * One image named with everyone, so a screen reader hears the whole list once.
 */
export function AvatarStack({ people, max = 4 }: { people: Person[]; max?: number }) {
  if (!people.length) return null;
  const shown = people.slice(0, max);
  const extra = people.length - shown.length;
  return (
    <span className="stack" role="img" aria-label={people.map((p) => p.name).join(", ")}>
      {shown.map((p, i) => (
        <Avatar key={`${i}-${p.name}`} person={p} />
      ))}
      {extra > 0 && <span className="av more">+{extra}</span>}
    </span>
  );
}

export function PersonChip({
  person,
  selected,
  ...rest
}: { person: Person; selected?: boolean } & ComponentProps<"button">) {
  return (
    <button
      type="button"
      aria-pressed={!!selected}
      className={cx("pchip", selected && "on")}
      {...rest}
    >
      <Avatar person={person} />
      {person.name}
      {selected && <Icon name="check" size="s" />}
    </button>
  );
}

export function FilterChip({
  selected,
  icon,
  children,
  ...rest
}: { selected?: boolean; icon?: IconName } & ComponentProps<"button">) {
  return (
    <button
      type="button"
      aria-pressed={!!selected}
      className={cx("fchip", selected && "on")}
      {...rest}
    >
      {icon && <Icon name={icon} size="s" />}
      {children}
    </button>
  );
}

/* ---------- Forms ---------- */

export function Field({
  id,
  label,
  hint,
  children,
}: {
  id: string;
  label: string;
  hint?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {children}
      {hint && <span className="tiny muted">{hint}</span>}
    </div>
  );
}

export function TextInput({
  state,
  small,
  className,
  ...rest
}: { state?: "warn" | "error"; small?: boolean } & ComponentProps<"input">) {
  return (
    <input
      className={cx(
        "input",
        small && "sm",
        state === "warn" && "warn",
        state === "error" && "errb",
        className,
      )}
      {...rest}
    />
  );
}

/* ---------- Feedback ---------- */

export function OfflineBanner({
  children = "You’re offline. Viewing your saved copy — editing is paused.",
}: {
  children?: ReactNode;
}) {
  return (
    <div className="offline" role="status">
      <Icon name="offline" size="s" />
      <span>{children}</span>
    </div>
  );
}

export function Toast({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="toast" role="status">
      <span className="ok">
        <Icon name="check" size="s" />
      </span>
      <span className="sp">{children}</span>
      {action}
    </div>
  );
}

export function Alert({
  title,
  children,
  action,
}: {
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="alert" role="alert">
      <Icon name="warning" />
      <div className="col sp" style={{ gap: 2 }}>
        <strong style={{ fontSize: 14.5 }}>{title}</strong>
        {children && <span className="small">{children}</span>}
      </div>
      {action}
    </div>
  );
}

export function Skeleton({
  width,
  height,
  light,
  round,
}: {
  width: number | string;
  height: number;
  light?: boolean;
  round?: boolean;
}) {
  return (
    <span
      aria-hidden="true"
      className={cx("sk", light && "l")}
      style={{ display: "block", width, height, borderRadius: round ? height / 2 : undefined }}
    />
  );
}

/* ---------- Travel textures ---------- */

export type WashTone = "terra" | "ocean" | "sage" | "plum" | "sand";

/** Cover fallback when a trip or idea has no photo: color wash + destination name. */
export function CoverWash({
  tone,
  name,
  postmark,
  height = 160,
  radius = 16,
}: {
  tone: WashTone;
  name: string;
  postmark?: string;
  height?: number;
  radius?: number;
}) {
  return (
    <div
      className={`wash wash-${tone}`}
      style={{ height, borderRadius: radius, display: "flex", alignItems: "flex-end", padding: 16 }}
    >
      {postmark && (
        <span className="postmark" aria-hidden="true">
          {postmark}
        </span>
      )}
      <span className="washname">{name}</span>
    </div>
  );
}

/** Decorative passport stamp: solid = been or booked, dashed = someday. */
export function PassportStamp({
  top,
  middle,
  bottom,
  color,
  shape = "round",
  dashed,
  size = 100,
  rotate = -8,
  onPhoto,
  style,
}: {
  top: string;
  middle: string;
  bottom: string;
  color: string;
  shape?: "round" | "rect";
  dashed?: boolean;
  size?: number;
  rotate?: number;
  /** Lighter backing so the stamp reads on top of a cover photo. */
  onPhoto?: boolean;
  style?: React.CSSProperties;
}) {
  const rect = shape === "rect";
  return (
    <span
      className={cx("pstamp", onPhoto && "on-photo")}
      aria-hidden="true"
      style={{
        width: size,
        height: rect ? Math.round(size * 0.78) : size,
        borderRadius: rect ? 10 : "50%",
        border: dashed ? `2.5px dashed ${color}` : `3px double ${color}`,
        color,
        transform: `rotate(${rotate}deg)`,
        fontSize: Math.round(size * 0.09),
        ...style,
      }}
    >
      <span>★ {top} ★</span>
      <span className="pst-mid" style={{ fontSize: Math.round(size * 0.16) }}>
        {middle}
      </span>
      <span>{bottom}</span>
    </span>
  );
}
