import {
  boolean,
  date,
  doublePrecision,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  primaryKey,
  real,
  text,
  time,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

/*
 * Money rules (docs/build-plan.md section 2):
 * - All amounts are integers in minor units (cents for USD/EUR; whole yen for JPY).
 * - `amountHome` is what the UI shows once saved, in `homeCurrency`.
 * - `amountOrig` + `currencyOrig` + `fxRate` are kept (hidden) so costs can be
 *   checked against a receipt and re-converted if the home currency changes.
 */

export const placeCategory = pgEnum("place_category", [
  "food",
  "sight",
  "activity",
  "tour",
  "lodging",
  "transport",
  "other",
]);

export const costCategory = pgEnum("cost_category", [
  "transportation",
  "accommodations",
  "food",
  "tours",
  "misc",
]);

export const ideaStatus = pgEnum("idea_status", ["idea", "planned", "booked", "done"]);

export const splitMethod = pgEnum("split_method", ["equal", "exact", "shares", "itemized"]);

export const receiptState = pgEnum("receipt_state", [
  "reading",
  "review",
  "assign",
  "summary",
  "failed",
  "saved",
]);

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
};

/** Single row (id = 1): the owner's preferences. */
export const userSettings = pgTable("user_settings", {
  id: integer("id").primaryKey().default(1),
  homeCurrency: text("home_currency").notNull().default("USD"),
  /** Years added with + that have no trips yet (shown as tabs). */
  extraYears: integer("extra_years").array().notNull().default([]),
  ...timestamps,
});

export type Destination = {
  /** Set once Google Places search is on; plain names until then. */
  googlePlaceId?: string;
  name: string;
  country?: string;
  lat?: number;
  lng?: number;
};

export const trip = pgTable("trip", {
  id: uuid("id").primaryKey().defaultRandom(),
  title: text("title").notNull(),
  destinations: jsonb("destinations").$type<Destination[]>().notNull().default([]),
  startDate: date("start_date"),
  endDate: date("end_date"),
  /** Start date's year, or the year the owner picked for an undated trip. */
  year: integer("year").notNull(),
  coverBlob: text("cover_blob"),
  /** IANA zone of the main destination; default for itinerary items. */
  timeZone: text("time_zone").notNull(),
  ...timestamps,
});

export const traveler = pgTable("traveler", {
  id: uuid("id").primaryKey().defaultRandom(),
  tripId: uuid("trip_id")
    .notNull()
    .references(() => trip.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  isMe: boolean("is_me").notNull().default(false),
  colorIndex: integer("color_index").notNull().default(0),
  sortOrder: integer("sort_order").notNull().default(0),
  ...timestamps,
});

/** Cached Google Places details, shared by ideas and itinerary items. */
export const place = pgTable("place", {
  id: uuid("id").primaryKey().defaultRandom(),
  googlePlaceId: text("google_place_id").notNull().unique(),
  name: text("name").notNull(),
  address: text("address"),
  lat: doublePrecision("lat"),
  lng: doublePrecision("lng"),
  types: text("types").array(),
  photoRef: text("photo_ref"),
  rating: real("rating"),
  priceLevel: integer("price_level"),
  hours: jsonb("hours").$type<string[]>(),
  website: text("website"),
  timeZone: text("time_zone"),
  fetchedAt: timestamp("fetched_at", { withTimezone: true }).notNull().defaultNow(),
});

export const idea = pgTable("idea", {
  id: uuid("id").primaryKey().defaultRandom(),
  tripId: uuid("trip_id")
    .notNull()
    .references(() => trip.id, { onDelete: "cascade" }),
  placeId: uuid("place_id").references(() => place.id, { onDelete: "set null" }),
  name: text("name").notNull(),
  category: placeCategory("category").notNull(),
  notes: text("notes"),
  status: ideaStatus("status").notNull().default("idea"),
  ...timestamps,
});

export const itineraryItem = pgTable("itinerary_item", {
  id: uuid("id").primaryKey().defaultRandom(),
  tripId: uuid("trip_id")
    .notNull()
    .references(() => trip.id, { onDelete: "cascade" }),
  ideaId: uuid("idea_id").references(() => idea.id, { onDelete: "set null" }),
  placeId: uuid("place_id").references(() => place.id, { onDelete: "set null" }),
  title: text("title").notNull(),
  category: placeCategory("category").notNull(),
  /** Local dates and times in `timeZone` (end in `endTimeZone` when it differs, e.g. flights). */
  startDate: date("start_date").notNull(),
  endDate: date("end_date").notNull(),
  startTime: time("start_time"),
  endTime: time("end_time"),
  allDay: boolean("all_day").notNull().default(false),
  timeZone: text("time_zone").notNull(),
  endTimeZone: text("end_time_zone"),
  notes: text("notes"),
  confirmationNo: text("confirmation_no"),
  ...timestamps,
});

export const itemLink = pgTable("item_link", {
  id: uuid("id").primaryKey().defaultRandom(),
  itemId: uuid("item_id")
    .notNull()
    .references(() => itineraryItem.id, { onDelete: "cascade" }),
  label: text("label").notNull(),
  url: text("url").notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
});

export const attachment = pgTable("attachment", {
  id: uuid("id").primaryKey().defaultRandom(),
  itemId: uuid("item_id")
    .notNull()
    .references(() => itineraryItem.id, { onDelete: "cascade" }),
  blobPathname: text("blob_pathname").notNull(),
  fileName: text("file_name").notNull(),
  mimeType: text("mime_type").notNull(),
  size: integer("size").notNull(),
  ...timestamps,
});

export const cost = pgTable("cost", {
  id: uuid("id").primaryKey().defaultRandom(),
  tripId: uuid("trip_id")
    .notNull()
    .references(() => trip.id, { onDelete: "cascade" }),
  itemId: uuid("item_id").references(() => itineraryItem.id, { onDelete: "set null" }),
  date: date("date").notNull(),
  description: text("description").notNull(),
  category: costCategory("category").notNull(),
  amountHome: integer("amount_home").notNull(),
  homeCurrency: text("home_currency").notNull(),
  amountOrig: integer("amount_orig").notNull(),
  currencyOrig: text("currency_orig").notNull(),
  /** Units of home currency per 1 unit of original currency, on `date`. */
  fxRate: numeric("fx_rate", { precision: 20, scale: 10 }).notNull(),
  paidBy: uuid("paid_by")
    .notNull()
    .references(() => traveler.id, { onDelete: "restrict" }),
  splitMethod: splitMethod("split_method").notNull(),
  receiptBlob: text("receipt_blob"),
  ...timestamps,
});

/** Each person's exact part of a cost; parts always sum to the cost total. */
export const costShare = pgTable(
  "cost_share",
  {
    costId: uuid("cost_id")
      .notNull()
      .references(() => cost.id, { onDelete: "cascade" }),
    travelerId: uuid("traveler_id")
      .notNull()
      .references(() => traveler.id, { onDelete: "restrict" }),
    amountHome: integer("amount_home").notNull(),
    amountOrig: integer("amount_orig").notNull(),
    /** Only for split method "shares". */
    shares: integer("shares"),
  },
  (t) => [primaryKey({ columns: [t.costId, t.travelerId] })],
);

export const payment = pgTable("payment", {
  id: uuid("id").primaryKey().defaultRandom(),
  tripId: uuid("trip_id")
    .notNull()
    .references(() => trip.id, { onDelete: "cascade" }),
  fromTraveler: uuid("from_traveler")
    .notNull()
    .references(() => traveler.id, { onDelete: "restrict" }),
  toTraveler: uuid("to_traveler")
    .notNull()
    .references(() => traveler.id, { onDelete: "restrict" }),
  date: date("date").notNull(),
  amountHome: integer("amount_home").notNull(),
  homeCurrency: text("home_currency").notNull(),
  amountOrig: integer("amount_orig").notNull(),
  currencyOrig: text("currency_orig").notNull(),
  fxRate: numeric("fx_rate", { precision: 20, scale: 10 }).notNull(),
  note: text("note"),
  ...timestamps,
});

/** A receipt scan in progress, so the flow survives a reload. */
export const receiptDraft = pgTable("receipt_draft", {
  id: uuid("id").primaryKey().defaultRandom(),
  tripId: uuid("trip_id")
    .notNull()
    .references(() => trip.id, { onDelete: "cascade" }),
  imageBlob: text("image_blob").notNull(),
  extracted: jsonb("extracted"),
  state: receiptState("state").notNull().default("reading"),
  costId: uuid("cost_id").references(() => cost.id, { onDelete: "set null" }),
  ...timestamps,
});

/** Daily exchange-rate cache: 1 `base` = `rate` `quote`. */
export const fxRate = pgTable(
  "fx_rate",
  {
    date: date("date").notNull(),
    base: text("base").notNull(),
    quote: text("quote").notNull(),
    rate: numeric("rate", { precision: 20, scale: 10 }).notNull(),
    fetchedAt: timestamp("fetched_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.date, t.base, t.quote] })],
);
