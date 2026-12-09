import type { Metadata } from "next";
import { Icon, iconNames } from "@/components/icon";
import {
  Alert,
  Avatar,
  Button,
  CoverWash,
  Field,
  FilterChip,
  IdeaStatusPill,
  OfflineBanner,
  PassportStamp,
  PersonChip,
  Skeleton,
  Stamp,
  TextInput,
  Toast,
  TripStatusPill,
  type Person,
} from "@/components/ui";
import {
  costCategories,
  placeCategories,
  type CostCategory,
  type PlaceCategory,
} from "@/lib/categories";
import { OverlayDemo } from "./overlay-demo";
import styles from "./styleguide.module.css";

export const metadata: Metadata = { title: "Visual system · Globetrotter" };

const swatches = [
  ["#F6F0E4", "Paper", "App background", "#2A251F"],
  ["#FFFCF5", "Card", "Cards, sheets", "#2A251F"],
  ["#2A251F", "Ink", "Text, selected", "#fff"],
  ["#5F564B", "Ink 2", "Secondary text", "#fff"],
  ["#A84A2B", "Terracotta", "Primary actions", "#fff"],
  ["#245F82", "Ocean", "Sights, “Me”", "#fff"],
  ["#44683F", "Sage", "Activities, success", "#fff"],
  ["#C9A66B", "Sand", "Decor only", "#2A251F"],
] as const;

const people: Person[] = [
  { name: "Me", isMe: true },
  { name: "Alex", colorIndex: 0 },
  { name: "Priya", colorIndex: 1 },
  { name: "Jordan", colorIndex: 2 },
];

export default function StyleguidePage() {
  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <div className="col" style={{ gap: 8 }}>
          <p className="lbl">Globetrotter · visual system</p>
          <h1 className="disp" style={{ margin: 0, fontSize: 64, fontWeight: 600, lineHeight: 1 }}>
            Warm travel journal
          </h1>
        </div>
        <p className="muted" style={{ margin: "0 0 8px", maxWidth: 520 }}>
          Paper grounds and earthy accents, dressed with the things travelers keep: photos of the
          place, old-map textures with route lines, and passport stamps. Every category keeps one
          color and one icon across Ideas, Itinerary, Costs and Map, and color is always paired with
          an icon or a word.
        </p>
      </header>

      <div className={styles.grid}>
        <section className={`card col ${styles.card} ${styles.span2}`} style={{ gap: 18 }}>
          <h2 className="lbl">Color</h2>
          <div className={styles.swatches}>
            {swatches.map(([hex, name, use, fg]) => (
              <div key={hex} className="col" style={{ gap: 6 }}>
                <div className={styles.swatch} style={{ background: hex, color: fg }}>
                  {hex}
                </div>
                <strong style={{ fontSize: 13 }}>{name}</strong>
                <span className="tiny muted">{use}</span>
              </div>
            ))}
          </div>
        </section>

        <section className={`card col ${styles.card}`} style={{ gap: 14 }}>
          <h2 className="lbl">Type</h2>
          <div className="disp" style={{ fontSize: 36, fontWeight: 600, lineHeight: 1.05 }}>
            Portugal with the Crew
          </div>
          <span className="tiny muted">Fraunces 600 · trip titles, headings</span>
          <div style={{ fontSize: 16 }}>
            Body copy in Inter: readable at a glance, mid‑trip, one‑handed.
          </div>
          <span className="tiny muted">Inter 400–700 · UI and body</span>
          <div className="row num" style={{ gap: 16, fontSize: 24, fontWeight: 650 }}>
            <span>€1,240.00</span>
            <span className="muted" style={{ fontWeight: 500, fontSize: 18 }}>
              $1,345.40
            </span>
          </div>
          <span className="tiny muted">
            Inter tabular figures · foreign amounts only appear while entering a cost; everything
            saved shows in the home currency
          </span>
          <div className="hand" style={{ fontSize: 24 }}>
            book 2 weeks ahead!
          </div>
          <span className="tiny muted">Caveat · owner’s notes only, never data</span>
        </section>
      </div>

      <div className={styles.grid}>
        <section className={`card col ${styles.card}`} style={{ gap: 16 }}>
          <h2 className="lbl">Place categories</h2>
          <div className="row wrap">
            {(Object.keys(placeCategories) as PlaceCategory[]).map((c) => (
              <Stamp key={c} kind="place" category={c} />
            ))}
          </div>
          <h2 className="lbl" style={{ marginTop: 8 }}>
            Cost categories (share colors)
          </h2>
          <div className="row wrap">
            {(Object.keys(costCategories) as CostCategory[]).map((c) => (
              <Stamp key={c} kind="cost" category={c} />
            ))}
          </div>
          <h2 className="lbl" style={{ marginTop: 8 }}>
            Idea status
          </h2>
          <div className="row wrap">
            <IdeaStatusPill status="idea" />
            <IdeaStatusPill status="planned" />
            <IdeaStatusPill status="booked" />
            <IdeaStatusPill status="done" />
          </div>
          <h2 className="lbl" style={{ marginTop: 8 }}>
            Trip status
          </h2>
          <div className="row wrap">
            <TripStatusPill status="upcoming" />
            <TripStatusPill status="now" day={3} />
            <TripStatusPill status="past" />
            <TripStatusPill status="someday" />
          </div>
        </section>

        <section className={`card col ${styles.card}`} style={{ gap: 16 }}>
          <h2 className="lbl">Actions · 44px minimum</h2>
          <div className="row wrap" style={{ gap: 10 }}>
            <Button icon="plus">Add cost</Button>
            <Button variant="sec" icon="navigate">
              Navigate
            </Button>
            <Button variant="ghost">Cancel</Button>
          </div>
          <div className="row wrap" style={{ gap: 10 }}>
            <Button icon="lock" disabled>
              Edit · offline
            </Button>
            <Button variant="dangerline" icon="trash">
              Delete
            </Button>
            <FilterChip icon="filter" selected>
              Filter chip
            </FilterChip>
          </div>
          <h2 className="lbl" style={{ marginTop: 8 }}>
            Travelers
          </h2>
          <div className="row wrap">
            {people.map((p, i) => (
              <PersonChip key={p.name} person={p} selected={i < 2} />
            ))}
          </div>
          <p className="tiny muted" style={{ margin: 0 }}>
            Avatars carry an initial, so people never rely on color alone.
          </p>
          <h2 className="lbl" style={{ marginTop: 8 }}>
            Map pins
          </h2>
          <div className="row" style={{ gap: 28, height: 64 }}>
            <div style={{ position: "relative", width: 48, height: 48 }}>
              <span className="pin p-sight" style={{ left: 6, top: 4 }}>
                <Icon name="sight" />
              </span>
            </div>
            <span className="small">
              Scheduled
              <br />
              (solid)
            </span>
            <div style={{ position: "relative", width: 48, height: 48 }}>
              <span className="pin idea p-food" style={{ left: 6, top: 4 }}>
                <Icon name="food" />
              </span>
            </div>
            <span className="small">
              Idea only
              <br />
              (dashed outline)
            </span>
          </div>
        </section>

        <section className={`card col ${styles.card}`} style={{ gap: 14 }}>
          <h2 className="lbl">Travel textures</h2>
          <div style={{ position: "relative", height: 118 }}>
            <PassportStamp
              top="LISBOA"
              middle="12 JUN"
              bottom="PORTUGAL"
              color="#A84A2B"
              rotate={-10}
              style={{ left: 0, top: 6 }}
            />
            <PassportStamp
              top="PORTO"
              middle="17 JUN"
              bottom="CP · COMBOIO"
              color="#245F82"
              shape="rect"
              size={98}
              rotate={6}
              style={{ left: 120, top: 20 }}
            />
            <PassportStamp
              top="SOMEDAY"
              middle="✦"
              bottom="PATAGONIA"
              color="#74510F"
              dashed
              size={92}
              rotate={-4}
              style={{ left: 240, top: 10 }}
            />
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element -- static decorative SVG */}
          <img
            src="/styleguide/route-map.svg"
            alt="Map of places visited"
            style={{
              display: "block",
              width: "100%",
              borderRadius: 10,
              border: "1px solid var(--line)",
            }}
          />
          <CoverWash tone="ocean" name="Lisbon & Porto" postmark="LISBOA · 2027" height={110} />
          <p className="tiny muted" style={{ margin: 0 }}>
            Passport stamps mark trips (solid = been or booked, dashed = someday). Every trip and
            idea leads with a photo of the place: your upload, else a Google Places photo, else a
            color wash.
          </p>
        </section>
      </div>

      <div className={styles.grid}>
        <section className={`card col ${styles.card}`} style={{ gap: 14 }}>
          <h2 className="lbl">Feedback</h2>
          <OfflineBanner />
          <Toast
            action={
              <Button variant="ghost" small style={{ color: "#F2C6B3" }}>
                Undo
              </Button>
            }
          >
            Cost saved · balances updated
          </Toast>
          <Toast>Payment recorded · Alex paid Me $120.00</Toast>
          <Alert
            title="Couldn’t load costs"
            action={
              <Button variant="sec" small icon="retry">
                Retry
              </Button>
            }
          >
            Check your connection and try again.
          </Alert>
          <div className="col" style={{ gap: 8 }}>
            <Skeleton width="60%" height={18} />
            <Skeleton width="90%" height={12} light />
            <Skeleton width={120} height={36} round />
          </div>
        </section>

        <section className={`card col ${styles.card} ${styles.span2}`} style={{ gap: 14 }}>
          <h2 className="lbl">Destructive confirmations</h2>
          <OverlayDemo />
          <p className="tiny muted" style={{ margin: 0 }}>
            Same pattern for ideas and itinerary items: name the thing, state the consequence, make
            the safe choice the quiet one.
          </p>
        </section>
      </div>

      <div className={styles.grid}>
        <section className={`card col ${styles.card}`} style={{ gap: 14 }}>
          <h2 className="lbl">Fields</h2>
          <Field id="sg-title" label="Trip title">
            <TextInput id="sg-title" defaultValue="Portugal with the Crew" />
          </Field>
          <Field id="sg-amount" label="Amount" hint="Partial read: check this value">
            <TextInput id="sg-amount" className="num" defaultValue="187.40" state="warn" />
          </Field>
        </section>

        <section className={`card col ${styles.card} ${styles.span2}`} style={{ gap: 14 }}>
          <h2 className="lbl">Icons</h2>
          <ul className={styles.icons}>
            {iconNames.map((n) => (
              <li key={n}>
                <Icon name={n} size="l" />
                <span className="tiny muted">{n}</span>
              </li>
            ))}
          </ul>
          <div className="row">
            {people.map((p) => (
              <Avatar key={p.name} person={p} large />
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
