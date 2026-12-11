# Globetrotter

A private, phone-first app for planning, running and settling up trips.

- Product brief: [docs/design-brief.md](docs/design-brief.md)
- Designs: [docs/designs/](docs/designs/README.md)
- Build plan: [docs/build-plan.md](docs/build-plan.md)

## Setup

Requires Node.js 24.

```bash
npm install
vercel link                 # once: link to the Vercel project
vercel env pull .env.local  # database and storage settings
npm run db:migrate          # create tables
npm run dev                 # http://localhost:3000
```

Values that aren't stored in Vercel (for example the Google sign-in client) are listed in
[.env.example](.env.example); add them to `.env.local` by hand.

## Scripts

| Script                                        | What it does                                          |
| --------------------------------------------- | ----------------------------------------------------- |
| `npm run dev`                                 | Start the dev server                                  |
| `npm run lint` / `typecheck` / `format:check` | Code checks (run in CI)                               |
| `npm test`                                    | Unit tests (Vitest)                                   |
| `npm run e2e`                                 | End-to-end tests (Playwright, phone and laptop sizes) |
| `npm run db:generate`                         | Create a migration after changing `src/db/schema.ts`  |
| `npm run db:migrate`                          | Apply migrations                                      |
| `npm run db:studio`                           | Browse the database                                   |

End-to-end tests start a dev server on port 3000 and a production build on 3001 (the
offline tests need the service worker, which only registers in production). Set
`E2E_PORT` to move both, e.g. `E2E_PORT=3100` uses 3100 and 3101.
