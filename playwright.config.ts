import { defineConfig, devices } from "@playwright/test";
import { config as loadEnv } from "dotenv";

// e2e/auth.ts signs tests in with AUTH_SECRET and OWNER_EMAIL from .env.local.
loadEnv({ path: ".env.local", quiet: true });

export default defineConfig({
  testDir: "./e2e",
  // Removes any "E2E …" trips a failed test left behind.
  globalTeardown: "./e2e/global-teardown.ts",
  use: { baseURL: "http://localhost:3000" },
  projects: [
    { name: "phone", use: { ...devices["Pixel 7"] } },
    {
      name: "laptop",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } },
    },
  ],
  webServer: {
    command: "npm run dev",
    url: "http://localhost:3000",
    reuseExistingServer: !process.env.CI,
  },
});
