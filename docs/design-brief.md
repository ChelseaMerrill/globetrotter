# Globetrotter: Design Brief

> **For Claude Design.** This brief describes every screen, flow and state for Globetrotter, a personal trip planning and tracking app. Please design all screens listed in [Screens](#screens), including the states in [States to design](#states-to-design), and use the [Feature checklist](#feature-checklist) at the end to confirm full coverage.

## 1. Product summary

Globetrotter is a private app for **one person** (the owner) to plan, run and settle up trips. Trips are organized by **year**. Each trip has four working areas:

- **Ideas**: restaurants, sights, activities and tours worth considering
- **Itinerary**: the schedule, shown as a calendar
- **Costs**: every expense, who paid, who it's for, and who owes whom
- **Map**: every place in the trip on a Google map, one tap from navigation

Travel companions never log in. They only exist as names on a trip so costs can be split.

## 2. Platform and context of use

- **Phone-first responsive web app**, installable to the home screen (PWA). It also needs to work well on a laptop.
- **On the phone**, the owner is usually mid-trip: standing at a restaurant table snapping a receipt, checking what's next, or tapping to navigate. One-handed use matters. Keep primary actions within thumb reach and make tap targets at least 44px.
- **On the laptop**, the owner is planning: researching ideas, building the itinerary, reviewing costs. Use the extra width for multi-column layouts such as a wider calendar or the costs table next to balances.
- **Offline (read-only):** the itinerary, ideas, costs and attachments of upcoming trips can be viewed without a connection. Editing, receipt scanning and maps need a connection, so design an offline indicator and disabled states.
- **Sign-in:** Google sign-in only. Only the owner's account is allowed in.

## 3. Visual direction

**Warm travel journal.** The app should feel like a well-kept travel scrapbook or postcard collection, not a spreadsheet.

- Warm, soft palette: paper or cream backgrounds, muted earthy accents (terracotta, sage, ocean blue, sand)
- Each trip can have an optional **cover photo**, which shows on trip cards and in the trip header. Without a photo, show a tasteful generated fallback such as a color wash with the destination name.
- Friendly, readable typography. A characterful display face for trip titles is welcome, but body text and numbers (especially money) must be very legible.
- Subtle journal touches are welcome (stamp-like category badges, postcard cards, handwritten-style accents) as long as they don't hurt clarity.
- **Category colors** are used consistently across Ideas, Itinerary, Costs and Map. Proposed categories:
  - Places and ideas: Restaurant / Food, Sight, Activity, Tour, Lodging, Transport hub (airport, train station), Other
  - Costs: Transportation, Accommodations, Food, Tours, Miscellaneous
- **Accessibility:** WCAG 2.1 AA contrast, color never the only signal (pair color with an icon or label), visible focus states, legible at 200% zoom.

## 4. Information architecture and navigation

```
Sign in
Home
├── Year tabs (2025 · 2026 · 2027 · +)
│   └── Year view → trip cards → Trip
│       ├── Itinerary (calendar)
│       ├── Ideas
│       ├── Costs (table + balances)
│       ├── Map
│       └── Trip settings (title, dates, travelers, cover photo)
└── App settings (home currency, account, sign out)
```

- **Primary navigation bar:** **Home** first, then **one tab per year**, then **+ (add year)**. Year tabs appear automatically for any year that has a trip. On the phone this bar scrolls horizontally and starts on the current year, so design the overflow.
- **Inside a trip:** a trip header (cover photo, title, dates, destination, travelers) and **trip tabs: Itinerary · Ideas · Costs · Map**, plus a way into trip settings. On the phone the trip tabs can be a bottom tab bar. On the laptop they can be a top tab bar or side rail.
- **Which year a trip belongs to:** the year of its start date. A trip with no dates yet ("someday" planning) is filed under a year the owner picks.

## 5. Screens

### 5.1 Sign in
- Google sign-in button, app name and a warm hero image or illustration
- Error state: "This app is private. That account isn't allowed."

### 5.2 Home
- **All trips at a glance:** trip cards (cover, title, dates, destination, status: upcoming / in progress / past / someday). Group or order so upcoming and in-progress trips come first.
- **Travel stats:** trips per year, countries and cities visited, total days traveled, total spent (in home currency). Optionally a small world map highlighting visited countries.
- Primary action: **New trip**.

### 5.3 Year view
- Header for the year with a summary (number of trips, total days, total spent)
- Trip cards for that year in date order, with undated trips in a "Someday" group
- **New trip** action (pre-fills this year)
- Empty state for a year with no trips yet

### 5.4 Create / edit trip
- Title (required)
- Destination(s), searchable with Google Places (city or country)
- Start and end date, **or** "No dates yet" plus year picker
- Travelers: add names and remove names. "Me" is always included.
- Cover photo (optional upload)
- Delete trip, with a confirmation

### 5.5 Trip: Itinerary (calendar grid)
- **Calendar grid** spanning the trip's dates, with time blocks like a calendar app
  - **Laptop:** multi-day/week grid covering the trip
  - **Phone:** single-day grid with easy swipe or tap between days, plus a compact day strip showing all trip days
- **Multi-day items** (e.g. a hotel stay) show as all-day banners across their days
- Times are shown in the **destination's local time**. If a trip spans time zones, show the zone on items where it changes.
- Items are colored by category with an icon, and show time, title and place
- **Item detail** (sheet or panel):
  - Title, category, date, start and end time, place (Google Places), notes
  - **Confirmation number**, **booking links**
  - **Attachments** (tickets, boarding passes, PDFs), viewable and downloadable
  - **Navigate** button, which opens Google Maps directions to the place
  - Link back to the originating idea, if any
  - Edit and delete
- **Add item:** tap an empty slot or use an add button. Choose a place via Google Places or enter a title only.
- Empty state: a trip with no itinerary yet, nudging the owner to schedule ideas

### 5.6 Trip: Ideas
- List or cards of ideas, each with:
  - Name, category badge, Google data (photo, rating, price level, address, opening hours, website)
  - Owner's notes (e.g. "recommended by Sam", "book 2 weeks ahead")
  - **Status:** Idea · Planned · Booked · Done
- Filter by category and status
- **Add idea:** search Google Places, pick a result, and details fill in automatically. Then set the category (auto-suggested), add notes and save.
- **Schedule it:** from an idea, pick a date and time to create an itinerary item. The idea becomes "Planned" and stays linked.
- Idea detail view, with edit, delete and Navigate
- Empty state

### 5.7 Trip: Costs
Two areas, side by side on the laptop and stacked or tabbed on the phone.

**A. Costs table (running list)**
- Columns: date, description, category, **total price** (in home currency; foreign amounts are converted when the cost is entered), **paid by**, **applies to** (people chips), **price per person** (when split evenly), receipt indicator
- Totals: trip total, per-category breakdown (small chart or bars), and **each person's share**
- Sort and filter by category and person
- On the phone, the table becomes cost cards. Make sure the key facts (amount, who paid, who it's for) stay scannable.

**B. Balances: who owes whom**
- Running net balance for each traveler (owed or owes)
- List of debts: "Alex owes Me $142.50"
- **Record payment** (e.g. "Alex paid Me $120") to reduce a balance
- **Settled** state when everything is zero, with a celebratory but subtle moment
- Payment history

**Add / edit cost form**
- Description, date, category (Transportation / Accommodations / Food / Tours / Miscellaneous)
- Amount and **currency** (any currency). The converted home-currency amount is shown using that day's rate.
- **Currency rule (decided 2026-12-09, per the designs):** foreign currency appears only while entering a cost. Once saved, the cost table, totals and balances show the home currency only.
- **Paid by** (one traveler)
- **Applies to** (multi-select travelers, defaulting to everyone)
- **Split method:**
  - **Equal**: shows the price per person
  - **Exact amounts**: enter each person's amount, with a "remaining to assign" indicator
  - **Shares**: e.g. 2 shares vs 1 share
- Optional link to an itinerary item (e.g. this hotel cost belongs to this hotel stay)
- Optional receipt photo
- **Scan receipt** entry point (see 5.8)

### 5.8 Receipt scan flow (Costs)
A multi-step flow, mostly used on the phone at the table:
1. **Capture:** open the camera or pick a photo, with guidance for framing the receipt
2. **Processing:** the app reads the receipt (a few seconds). Show progress, and offer cancel or retake.
3. **Review items:** the extracted line items (name, quantity, price), plus subtotal, **tax**, **tip/service** and total. Every value is editable. The owner can add or delete lines. Flag a mismatch if the items don't add up to the total. Show the receipt image alongside (on the laptop) or as a toggle (on the phone) for comparison.
4. **Assign items:** for each line item, tap the people who had it. A shared item (e.g. a bottle of wine) can be assigned to several people and splits evenly among them. Include an "assign remaining to everyone" shortcut.
5. **Summary:** each person's subtotal, plus a **proportional** share of tax and tip, plus their total. Also paid by, category (defaults to Food), date and currency.
6. **Save:** this creates one cost in the Costs table with exact per-person amounts, keeps the receipt photo on the cost, and updates balances.
- States: unreadable photo (retake), partial read (some fields blank and highlighted), offline (scanning not available)

### 5.9 Trip: Map
- Google map fitted to the trip's places
- **Itinerary places** as solid pins and **unscheduled ideas** as lighter or outlined pins, both colored by category with icons
- **Current location** dot, and a "near me" control that recenters on you
- Tap a pin to open a preview card (name, category, scheduled time if any, photo) with **Navigate** (opens Google Maps directions) and **Open details**
- A simple legend
- **Export to Google My Maps:** downloads a KML file, with brief instructions for importing it into My Maps
- States: no places yet, location permission denied, offline (map unavailable, show a list of places instead)

### 5.10 Trip settings
Edit the trip (same fields as 5.4) and manage travelers. Removing a traveler who has costs assigned must warn first.

### 5.11 App settings
Home currency (default USD), signed-in account, sign out.

## 6. Key user flows to design end-to-end

1. **Start a trip:** Home → New trip → enter title, destination, dates, travelers → land on the empty trip
2. **Collect ideas:** Ideas → search "Time Out Market" → save with a note → it appears in the list and on the map as a light pin
3. **Plan:** idea → Schedule → choose a date and time → it appears in the Itinerary calendar and as a solid map pin
4. **Book something:** Itinerary item → add a confirmation number and a booking link → attach a PDF ticket → link a cost
5. **On the day:** open the app on the phone → Itinerary today → tap the next item → Navigate
6. **Split dinner:** Costs → Scan receipt → review → assign items → save → balances update
7. **Settle up:** Costs → Balances → record "Alex paid Me $120" → the trip shows as settled once everyone is at zero
8. **Look back:** Home → travel stats → a past year → a past trip

## 7. States to design

For each main screen (Home, Year, Itinerary, Ideas, Costs, Map):

- **Empty** (first use): friendly illustration or message plus the primary action
- **Loading:** skeletons that match the layout
- **Error:** inline, with retry
- **Offline:** banner, with edit actions disabled or explained
- **Long content:** long trip titles, 10+ travelers, 100+ costs, a 3-week trip, an idea with no photo

Also design destructive-action confirmations (delete a trip, idea, item or cost, or remove a traveler) and success toasts (cost saved, payment recorded).

## 8. Sample content (use realistic placeholder data)

**Trip:** "Portugal with the Crew", Lisbon & Porto, Jun 12–21, 2027
**Travelers:** Me, Alex, Priya, Jordan
**Ideas:** Time Out Market (Restaurant), Belém Tower (Sight), Sintra day tour (Tour), Livraria Lello (Sight), Port tasting at Graham's (Activity), Cervejaria Ramiro (Restaurant)
**Itinerary:** Jun 12 TAP flight JFK→LIS 7:40pm, arrives Jun 13 7:35am (Transport hub) · Jun 13–17 Lisbon apartment (Lodging, multi-day) · Jun 14 10:00 Belém Tower · Jun 15 9:00–17:00 Sintra day tour · Jun 17 11:05 train Lisbon Santa Apolónia → Porto Campanhã
**Costs:**
- Lisbon apartment, €1,240, paid by Me, everyone, equal → €310 each, Accommodations
- Sintra tour, €260, paid by Alex, Me / Alex / Priya, equal, Tours
- Dinner at Cervejaria Ramiro, €187.40 (scanned receipt), paid by Priya, item-by-item, Food
- Train to Porto, €98, paid by Jordan, everyone, Transportation
**Balance example:** Alex owes Me €142.50 · Jordan owes Priya €38.20 · payment recorded: Priya paid Me €100

Other years for navigation: 2025 (2 past trips), 2026 (3 trips), 2027 (1 upcoming + 1 someday).

## 9. Out of scope (don't design)
- Multiple user accounts, sharing or collaboration
- Booking or purchasing inside the app
- Full offline editing
- Native app-store specific UI

## 10. Feature checklist

Use this list to confirm the designs cover everything. IDs will be referenced in the build issues.

| ID | Feature | Screen |
|----|---------|--------|
| F1 | Google sign-in, restricted to owner | 5.1 |
| F2 | Home: all trips at a glance with status | 5.2 |
| F3 | Home: travel stats | 5.2 |
| F4 | Navigation bar: Home + one tab per year + add year | 4 |
| F5 | Year view with trip cards and "Someday" group | 5.3 |
| F6 | Create / edit / delete trip (title, destination, dates or year, travelers, cover photo) | 5.4 |
| F7 | Trip header + trip tabs (Itinerary, Ideas, Costs, Map) | 4 |
| F8 | Ideas: add via Google Places search with auto-filled details | 5.6 |
| F9 | Ideas: category, notes, status, filters | 5.6 |
| F10 | Ideas: schedule an idea into the itinerary | 5.6 |
| F11 | Itinerary: calendar grid (multi-day on laptop, day view on phone) | 5.5 |
| F12 | Itinerary: multi-day items as banners | 5.5 |
| F13 | Itinerary: item detail with confirmation number and links | 5.5 |
| F14 | Itinerary: file attachments | 5.5 |
| F15 | Itinerary: local time zone display | 5.5 |
| F16 | Navigate button (opens Google Maps directions) | 5.5, 5.6, 5.9 |
| F17 | Costs: running table with total, paid by, applies to, per person, category | 5.7 |
| F18 | Costs: enter in any currency, converted and shown in home currency once saved | 5.7 |
| F19 | Costs: split methods (equal, exact, shares) | 5.7 |
| F20 | Costs: totals by category and per person | 5.7 |
| F21 | Costs: link a cost to an itinerary item | 5.7 |
| F22 | Balances: who owes whom (running) | 5.7 |
| F23 | Balances: record settle-up payments and settled state | 5.7 |
| F24 | Receipt scan: capture → read → review / edit items | 5.8 |
| F25 | Receipt scan: assign items to people, proportional tax and tip, save as cost | 5.8 |
| F26 | Map: itinerary pins + lighter idea pins, by category | 5.9 |
| F27 | Map: current location / near me | 5.9 |
| F28 | Map: pin preview with Navigate | 5.9 |
| F29 | Map: export KML for Google My Maps | 5.9 |
| F30 | Read-only offline viewing + offline indicator | 2, 7 |
| F31 | Trip settings and traveler management | 5.10 |
| F32 | App settings: home currency, sign out | 5.11 |
| F33 | Empty, loading, error and offline states for all main screens | 7 |
| F34 | Warm travel-journal visual system with consistent category colors | 3 |

## 11. Assumptions to confirm
- Home currency defaults to **USD** (changeable in settings).
- Trip cover photos are optional, uploaded by the owner.
- Itinerary times use the destination's local time zone.
- Receipt reading is done by an AI vision model. The owner always reviews before saving.
