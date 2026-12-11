import { defineConfig, devices } from "@playwright/test";
import { config as loadEnv } from "dotenv";

// e2e/auth.ts signs tests in with AUTH_SECRET and OWNER_EMAIL from .env.local.
loadEnv({ path: ".env.local", quiet: true });

const phone = { ...devices["Pixel 7"] };
const laptop = { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } };
const settingsSpec = /settings\.spec\.ts$/;

export default defineConfig({
  testDir: "./e2e",
  // Removes any "E2E …" trips a failed test left behind.
  globalTeardown: "./e2e/global-teardown.ts",
  use: { baseURL: "http://localhost:3000" },
  projects: [
    { name: "phone", use: phone, testIgnore: settingsSpec },
    { name: "laptop", use: laptop, testIgnore: settingsSpec },
    // Settings change the app-wide home currency, which every cost test relies
    // on, so they run only after everything else has finished.
    {
      name: "settings-phone",
      use: phone,
      testMatch: settingsSpec,
      dependencies: ["phone", "laptop"],
    },
    {
      name: "settings-laptop",
      use: laptop,
      testMatch: settingsSpec,
      dependencies: ["phone", "laptop"],
    },
  ],
  webServer: {
    command: "npm run dev",
    url: "http://localhost:3000",
    reuseExistingServer: !process.env.CI,
    // Receipt scans use a canned reading in tests (see src/data/receipt-reader.ts).
    env: { RECEIPT_READER: "fake" },
  },
});
