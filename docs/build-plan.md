# Globetrotter: Build Plan

Sources: [design brief](design-brief.md) (F1–F34) and [designs](designs/README.md).
Where the two disagree, the designs win (for example, the currency rule in brief 5.7).

## 1. Tech stack

| Concern | Choice | Why |
|---|---|---|
| App | **Next.js (App Router) + TypeScript**, deployed on **Vercel** | One codebase for UI and server; Server Actions cover all mutations; easy previews |
| Styling | Port `designs/assets/globetrotter.css` as the global stylesheet (tokens + component classes), plus CSS Modules for screen layout | The designs are written in these classes, so screens port almost 1:1 and colors stay exact |
| Fonts | `next/font/google`: Fraunces, Inter, Caveat, Special Elite | Self-hosted, no layout shift, works offline |
| Database | **Postgres (Neon via Vercel Marketplace)** + **Drizzle ORM** | Relational data (trips → items/ideas/costs/splits); typed queries and migrations |
| Auth | **Auth.js** with Google provider; sign-in callback rejects any email other than `OWNER_EMAIL` | F1: Google only, owner only |
| Files | **Vercel Blob** (cover photos, attachments, receipt photos), private, served through an auth-checked route | Simple, no bucket setup |
| Places and maps | Google **Places API (New)** for search and details; **Maps JavaScript API** for the map; directions via `https://www.google.com/maps/dir/?api=1&destination=…` URLs | F8, F16, F26–F28; deep links open the Google Maps app on phones |
| Exchange rates | **Frankfurter** (ECB rates, free, historical by date), cached per day in the DB | Conversion "at that day's rate" (F18) |
| Receipt reading | **Claude API** (Sonnet 5.5, image input, structured JSON output) from a Server Action | F24; the owner always reviews before saving |
| Offline | **Serwist** service worker + web app manifest; cache upcoming trips' pages, data and attachments | F30, read-only offline |
| Tests | **Vitest** for domain logic (splits, balances, rounding, receipt math); **Playwright** for key flows | Money logic must be exactly right |

## 2. Core rules (decided up front)

- **Money** is stored as integer minor units (cents). Each cost stores its **home-currency amount** (what the UI shows everywhere once saved), plus the **original amount, currency and rate**, hidden from the UI but kept for checking against a receipt.
- **Splits** are always saved as exact per-person cent amounts, whatever the method. The method (equal / exact / shares) and share counts are kept only so the form can be edited again. Leftover cents from rounding go to people in a fixed order, so the parts always add up to the total.
- **Balances** are never stored. They are computed from costs (paid by vs. owed) and recorded payments, then simplified into "X owes Y" debts.
- **Receipt split:** each line goes to the people who had it (split evenly). Tax and tip are shared in proportion to each person's subtotal. Result: one cost with exact per-person amounts.
- **Time:** itinerary items store a local date, a local time and an IANA time zone (default: the trip destination's zone; from Places when a place is set). Items show a zone label only when it differs from the previous item's.
- **Trip year** = the start date's year; an undated trip stores the year the owner picks.
- **Trip status** (upcoming / in progress / past / someday) is derived from dates, never stored.

## 3. Data model (first cut)

```
user_settings   (home_currency)
trip            (id, title, destinations[], start_date?, end_date?, year, cover_blob?, time_zone)
traveler        (id, trip_id, name, is_me, color_index)
place           (id, google_place_id, name, address, lat, lng, photo_ref, rating, price_level, hours, website, time_zone)
idea            (id, trip_id, place_id?, name, category, notes, status)
itinerary_item  (id, trip_id, idea_id?, place_id?, title, category, start_date, end_date, start_time?, end_time?, time_zone, all_day, notes, confirmation_no)
item_link       (id, item_id, label, url)
attachment      (id, item_id, blob, file_name, mime, size)
cost            (id, trip_id, item_id?, date, description, category, amount_home, amount_orig, currency_orig, fx_rate, paid_by, split_method, receipt_blob?)
cost_share      (cost_id, traveler_id, amount_home, shares?)
payment         (id, trip_id, from_traveler, to_traveler, amount_home, date)
receipt_draft   (id, trip_id, image_blob, extracted_json, state)    -- scan in progress
fx_rate         (date, currency, rate_to_home)
```

**Decided (2026-12-09):** if the owner changes home currency, saved costs, splits and payments are converted again into the new home currency from their stored original amounts.

## 4. Build order

Each phase ends with something usable on a phone. Issues are listed with the checklist IDs they cover.

### Phase 0: Foundation
1. **Project setup:** Next.js, TypeScript, lint, Vitest, Playwright, Vercel project, Neon, Blob, env vars.
2. **Visual system (F34):** port tokens and classes, fonts, the icon set (inline SVGs from the designs as components), buttons, stamps, status pills, avatars and chips, toast, alert, offline banner, sheet, dialog, skeletons. Includes a `/styleguide` route that matches `Main.dc.html`.
3. **Auth (F1):** Google sign-in, owner allowlist, "This app is private" error (P-SignIn, S-Entry).
4. **App shell and navigation (F4):** Home + year tabs + add year; scrolls on phone, starts on current year.
5. **App settings (F32):** home currency, account, sign out.

### Phase 1: Trips
6. **Trip create / edit / delete (F6):** title, destinations (Places autocomplete, cities/countries), dates or "no dates yet" + year, travelers, cover upload, delete with type-to-confirm.
7. **Home (F2, F3):** trip cards (cover → Places photo → color wash fallback), status grouping, travel stats, visited map.
8. **Year view (F5):** summary header, cards by date, Someday group, empty state.
9. **Trip header and tabs (F7):** bottom tab bar on phone, top tabs on laptop.
10. **Trip settings and travelers (F31):** warn before removing a traveler who has costs.

### Phase 2: Ideas
11. **Add idea via Places (F8):** search, auto-fill details, suggested category.
12. **Ideas list and detail (F9, F16):** cards, filters by category and status, notes, Navigate, edit, delete.

### Phase 3: Itinerary
13. **Calendar grid (F11, F12, F15):** phone day view + day strip; laptop week grid; all-day banners for multi-day items; local time and zone labels.
14. **Add / edit item:** tap an empty slot or add button, Places or title only.
15. **Item detail (F13, F14, F16):** confirmation number, booking links, attachments (upload, view, download), Navigate, link to originating idea.
16. **Schedule an idea (F10):** pick date and time → item created, idea becomes Planned and stays linked.

### Phase 4: Costs
17. **Split and balance logic (tested first):** equal / exact / shares, rounding, receipt proportional tax and tip, debt simplification.
18. **FX rates (F18):** fetch and cache daily rates; show conversion while entering.
19. **Add / edit cost (F19, F21):** form, split methods with "remaining to assign", link to itinerary item, receipt photo.
20. **Costs table (F17, F20):** laptop table with totals, per-category bars and per-person shares; phone cost cards; sort and filter.
21. **Balances and settling up (F22, F23):** net balances, who owes whom, record payment, payment history, settled moment.

### Phase 5: Receipt scan
22. **Capture and reading (F24):** camera or photo pick, upload, Claude extraction, progress and cancel, unreadable and partial-read states.
23. **Review, assign, summary, save (F24, F25):** editable lines, mismatch flag, image toggle (phone) or side-by-side (laptop), assign people, "assign remaining to everyone", summary, save as one cost.

### Phase 6: Map
24. **Trip map (F26, F27, F28):** fit to places, solid itinerary pins and dashed idea pins by category, current location and "near me", pin preview with Navigate, legend.
25. **Export KML (F29):** download plus My Maps import instructions.

### Phase 7: Offline and states
26. **PWA and offline read-only (F30):** manifest, install, cache upcoming trips and attachments, offline banner, edit actions disabled.
27. **States pass (F33):** empty, loading skeletons, error with retry, offline, long content for each main screen, checked against the `S-*` boards.

## 5. Before Phase 0 starts

- **Google Cloud project:** OAuth client (sign-in), plus an API key for Places API (New) and Maps JavaScript API, restricted to the app's domains. Places calls are billed per request, so cache place details in the `place` table.
- **Anthropic API key** for receipt reading.
- **Vercel account** with Neon and Blob added.
- **Owner email** for the allowlist.
