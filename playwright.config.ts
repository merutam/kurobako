import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "test/browser",
  // Each test has boxes of its own on the one server.
  fullyParallel: true,
  workers: 3,
  use: {
    headless: true,
    launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || undefined },
  },
  webServer: {
    command: "bun --no-env-file test/browser/server.ts",
    url: "http://127.0.0.1:33110/k/protocol",
    reuseExistingServer: false,
  },
});
