# Globetrotter designs

Snapshot of the Claude Design canvas "Globetrotter" (version `1796850195-be9f`, pulled 2026-12-09).
Live canvas: https://claude.ai/artifact/DK3UvFdZVRjD7RokUhRyUk

These files are a reference for the build, not app code. Each `*.dc.html` board links the shared
stylesheet as `/_blob/7823a047e0985e51b504647bcc476be3`, which is saved here as
[`assets/globetrotter.css`](assets/globetrotter.css). That file holds the design tokens
(`:root` custom properties) and the component classes. The stamp texture mask is saved as
`assets/stamp-texture.svg`. `canvas.json` is the canvas index: board sizes, titles and pages.

Fonts (Google Fonts): Fraunces (display), Inter (UI and body), Caveat (owner's notes),
Special Elite (passport stamps).

| Page | Boards |
|------|--------|
| Visual system | `Main` |
| Phone (390×844) | `P-SignIn`, `P-Home`, `P-Year`, `P-NewTrip`, `P-AppSettings`, `P-Itinerary`, `P-ItemDetail`, `P-AddItem`, `P-TripSettings`, `P-Ideas`, `P-AddIdea`, `P-IdeaDetail`, `P-Schedule`, `P-Costs`, `P-AddCost`, `P-Balances`, `P-RecordPayment`, `P-Settled`, `P-ScanCapture`, `P-ScanProcessing`, `P-ScanReview`, `P-ScanAssign`, `P-ScanSummary`, `P-Map`, `P-MapExport` |
| Laptop (1440, fluid) | `L-Home`, `L-Itinerary`, `L-Ideas`, `L-Costs`, `L-Map`, `L-Receipt` |
| States | `S-Entry`, `S-Itinerary`, `S-Ideas`, `S-Costs`, `S-Map`, `S-Scan`, `S-Long` |
