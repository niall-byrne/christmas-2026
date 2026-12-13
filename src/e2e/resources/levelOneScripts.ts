import { execFile } from "node:child_process"
import { promisify } from "node:util"
import { z } from "zod"

const execFileAsync = promisify(execFile)
const SCRIPT_LOADER = `
  import { levelOneNextScript } from "./src/game/api/redis/scripts/levelOneNext.ts"
  import { levelOnePassScript } from "./src/game/api/redis/scripts/levelOnePass.ts"
  import { levelOneAnswerScript } from "./src/game/api/redis/scripts/levelOneAnswer.ts"
  console.log(JSON.stringify({ next: levelOneNextScript, pass: levelOnePassScript, answer: levelOneAnswerScript }))
`
const CLOCK_FUNCTION = `local function levelOneNow()
    local time = redis.call("TIME")
    return tonumber(time[1]) * 1000 + math.floor(tonumber(time[2]) / 1000)
  end`
const ScriptSchema = z.object({
  next: z.string(),
  pass: z.string(),
  answer: z.string(),
})
let scriptsPromise: Promise<z.output<typeof ScriptSchema>> | undefined

export async function levelOneScriptAt(
  action: keyof z.output<typeof ScriptSchema>,
  now: number
): Promise<string> {
  scriptsPromise ??= execFileAsync(process.execPath, [
    "--conditions=react-server",
    "--import",
    "tsx",
    "--input-type=module",
    "-e",
    SCRIPT_LOADER,
  ]).then(({ stdout }) => ScriptSchema.parse(JSON.parse(stdout)))
  const script = (await scriptsPromise)[action]
  if (script.split(CLOCK_FUNCTION).length !== 2) {
    throw new Error(
      "Level One script does not contain the expected Redis clock"
    )
  }
  return script.replace(
    CLOCK_FUNCTION,
    `local function levelOneNow() return ${now} end`
  )
}
