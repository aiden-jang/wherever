import { fileURLToPath } from "node:url";
import { defineConfig, devices } from "@playwright/test";

const port = 34501;
const baseURL = `http://127.0.0.1:${port}`;
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.GITHUB_ACTIONS ? [["dot"], ["github"]] : undefined,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  use: { baseURL, trace: "retain-on-failure", screenshot: "only-on-failure", serviceWorkers: "block" },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    {
      name: "webkit",
      use: {
        ...devices["Desktop Safari"],
        // Windows WebKit crashes while taking native view-transition snapshots.
        // Keep normal motion on the CI WebKit port and in the explicit motion tests.
        contextOptions: process.platform === "win32" ? { reducedMotion: "reduce" } : {},
      },
    },
  ],
  webServer: {
    cwd: fileURLToPath(new URL("../worker", import.meta.url)),
    command: `pnpm run e2e:serve --port ${port} --inspector-port 34502`,
    url: `${baseURL}/api/health`,
    reuseExistingServer: false,
    timeout: 60_000,
    env: { WRANGLER_LOG_PATH: "../../.wrangler/e2e-logs/" },
  },
});
