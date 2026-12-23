import { defineConfig } from "@playwright/test"
import { E2E_BASE_URL } from "@/e2e/resources/api"
import { E2E_REDIS_URL } from "@/e2e/resources/redis"

const port = Number(process.env.PLAYWRIGHT_PORT ?? 3000)

export default defineConfig({
  testDir: "./src/e2e",
  fullyParallel: false,
  workers: 4,
  timeout: 60_000,
  reporter: "list",
  projects: [
    {
      name: "api",
      testMatch: "api/**/*.spec.ts",
      workers: 4,
    },
    {
      name: "ui",
      dependencies: ["api"],
      testMatch: "ui/**/*.spec.ts",
      workers: 2,
    },
  ],
  use: {
    baseURL: E2E_BASE_URL,
    launchOptions: {
      executablePath:
        "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    },
  },
  webServer: {
    command: `node scripts/prepare-e2e-tsconfig.mjs && npm run dev:next -- --port ${port}`,
    url: E2E_BASE_URL,
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      AUTH_SECRET: "playwright-test-auth-secret",
      E2E_WORKER_DATABASES: "true",
      REDIS_URL: E2E_REDIS_URL,
      GAME_AUTH_RATE_LIMIT_MAX_REQUESTS: "10",
      GAME_AUTH_RATE_LIMIT_WINDOW_SECONDS: "900",
      NEXT_DIST_DIR: process.env.NEXT_DIST_DIR ?? `.next-e2e-${port}`,
      NEXT_TSCONFIG_PATH: "tsconfig.e2e.generated.json",
    },
  },
})
