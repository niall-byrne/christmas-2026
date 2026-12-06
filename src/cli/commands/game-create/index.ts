import path from "node:path"
import { pathToFileURL } from "node:url"
import { ConfigDrivenCliCommand } from "@/cli/commands/bases/baseCommand"
import { gameCreateConfig } from "@/cli/commands/game-create/config"

export class GameCreateCommand extends ConfigDrivenCliCommand<
  typeof gameCreateConfig
> {
  constructor() {
    super(gameCreateConfig)
  }
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href
) {
  void new GameCreateCommand().run(process.argv.slice(2)).then((exitCode) => {
    process.exitCode = exitCode
  })
}
