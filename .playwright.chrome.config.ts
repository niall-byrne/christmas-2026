import { defineConfig } from "@playwright/test"
import { E2E_REDIS_URL } from "@/e2e/resources/redis"

const port = 3000

export default defineConfig({
  testDir: "./src/e2e",
  fullyParallel: false,
  workers: 1,
  reporter: "list",
  use: {
    baseURL: `http://localhost:${port}`,
    launchOptions: {
      executablePath:
        "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    },
  },
  webServer: {
    command: "npm run dev:next",
    url: `http://localhost:${port}`,
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      AUTH_SECRET: "playwright-test-auth-secret",
      REDIS_URL: E2E_REDIS_URL,
      GAME_AUTH_RATE_LIMIT_MAX_REQUESTS: "10",
      GAME_AUTH_RATE_LIMIT_WINDOW_SECONDS: "900",
    },
  },
})
