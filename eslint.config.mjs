import { defineConfig, globalIgnores } from "eslint/config"
import nextVitals from "eslint-config-next/core-web-vitals"
import nextTs from "eslint-config-next/typescript"

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  globalIgnores([
    ".next/**",
    ".next-e2e*/**",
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
