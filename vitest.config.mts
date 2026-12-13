import { configDefaults, defineConfig } from "vitest/config"
import react from "@vitejs/plugin-react"

export default defineConfig({
  plugins: [react()],
  resolve: {
    tsconfigPaths: true,
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./vitest.setup.ts"],
    include: [...configDefaults.include, "**/*.integration.test.ts"],
    exclude: [...configDefaults.exclude, "src/e2e/**"],
    coverage: {
      provider: "v8",
      reporter: ["text", "text-summary", "html", "json-summary", "lcov"],
      reportsDirectory: "coverage",
      include: ["src/**/*.{ts,tsx}"],
      exclude: [
        "src/**/tests/**",
        "src/e2e/**",
        "src/app/**",
        "src/ui/components/primitives/**",
        "src/game/api/endpoints/*.ts",
        "src/game/api/endpoints/levelOne/**",
        "src/game/api/redis/scripts/**",
        "**/*.d.ts",
      ],
      thresholds: {
        statements: 90,
        branches: 80,
        functions: 90,
        lines: 90,
      },
    },
  },
})
