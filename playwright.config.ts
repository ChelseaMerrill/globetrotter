import { defineConfig, devices } from "@playwright/test";
import { config as loadEnv } from "dotenv";

// e2e/auth.ts signs tests in with AUTH_SECRET and OWNER_EMAIL from .env.local.
loadEnv({ path: ".env.local", quiet: true });

// E2E_PORT lets a second checkout run its own servers alongside the usual ones.
const port = Number(process.env.E2E_PORT ?? 3000);
// The offline tests need the service worker, which only registers in a production build.
const prodPort = Number(process.env.E2E_PROD_PORT ?? port + 1);

const phone = { ...devices["Pixel 7"] };
const laptop = { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } };
const settingsSpec = /settings\.spec\.ts$/;
const offlineSpec = /offline\.spec\.ts$/;
const prod = { baseURL: `http://localhost:${prodPort}` };

export default defineConfig({
  testDir: "./e2e",
  // Removes any "E2E …" trips a failed test left behind.
  globalTeardown: "./e2e/global-teardown.ts",
  use: { baseURL: `http://localhost:${port}` },
  projects: [
    { name: "phone", use: phone, testIgnore: [settingsSpec, offlineSpec] },
    { name: "laptop", use: laptop, testIgnore: [settingsSpec, offlineSpec] },
    { name: "offline-phone", use: { ...phone, ...prod }, testMatch: offlineSpec },
    { name: "offline-laptop", use: { ...laptop, ...prod }, testMatch: offlineSpec },
    // Settings change the app-wide home currency, which every cost test relies
    // on, so they run only after everything else has finished.
    {
      name: "settings-phone",
      use: phone,
      testMatch: settingsSpec,
      dependencies: ["phone", "laptop", "offline-phone", "offline-laptop"],
    },
    {
      name: "settings-laptop",
      use: laptop,
      testMatch: settingsSpec,
      dependencies: ["phone", "laptop", "offline-phone", "offline-laptop"],
    },
  ],
  webServer: [
    {
      command: `npx next dev -p ${port}`,
      url: `http://localhost:${port}`,
      reuseExistingServer: !process.env.CI,
      // Canned receipt readings and Places results in tests (src/data/receipt-reader.ts, places.ts),
      // and error states on request (src/data/faults.ts, e2e/faults.ts).
      env: {
        RECEIPT_READER: "fake",
        PLACES_PROVIDER: "fake",
        MAPS_PROVIDER: "fake",
        E2E_FAULTS: "1",
      },
    },
    {
      // A production build, so the service worker registers (see e2e/offline.spec.ts).
      command: `npm run build && npx next start -p ${prodPort}`,
      url: `http://localhost:${prodPort}/sign-in`,
      reuseExistingServer: !process.env.CI,
      timeout: 600_000,
      // `next start` is not on Vercel, so Auth.js must be told to trust localhost.
      env: { AUTH_TRUST_HOST: "true" },
    },
  ],
});
