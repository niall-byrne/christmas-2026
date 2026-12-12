import { writeFile } from "node:fs/promises"

const config = {
  extends: "./tsconfig.json",
}

await writeFile(
  "tsconfig.e2e.generated.json",
  `${JSON.stringify(config, null, 2)}\n`
)
