import { defineConfig, globalIgnores } from "eslint/config"
import nextVitals from "eslint-config-next/core-web-vitals"
import nextTs from "eslint-config-next/typescript"

function warningsAsErrors(configs) {
  return configs.map((config) => {
    if (!config.rules) return config

    return {
      ...config,
      rules: Object.fromEntries(
        Object.entries(config.rules).map(([rule, value]) => {
          const severity = Array.isArray(value) ? value[0] : value
          if (severity !== "warn" && severity !== 1) return [rule, value]

          return [
            rule,
            Array.isArray(value) ? ["error", ...value.slice(1)] : "error",
          ]
        })
      ),
    }
  })
}

const eslintConfig = defineConfig([
  ...warningsAsErrors(nextVitals),
  ...warningsAsErrors(nextTs),
  globalIgnores([
    ".next/**",
    ".next-e2e*/**",
    ".vercel/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "src/ui/components/primitives/**",
    "coverage/**",
  ]),
  {
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["./*", "../*"],
              message:
                "Relative imports are forbidden. Use @/ path aliases instead.",
            },
          ],
        },
      ],
    },
  },
])

export default eslintConfig
