import open, { apps } from "open"
import { CliBaseError } from "@/cli/lib/error/bases/cliBaseError"
import { BaseStep } from "@/cli/lib/step/bases/baseStep"

export class OpenFileStep extends BaseStep {
  constructor(
    protected readonly pathKey: string,
    protected readonly skipWhenOptionKey?: string
  ) {
    super()
  }

  async run(
    context: Readonly<Record<string, unknown>>
  ): Promise<Record<string, unknown>> {
    const options = context.options
    if (
      this.skipWhenOptionKey &&
      typeof options === "object" &&
      options !== null &&
      (options as Record<string, unknown>)[this.skipWhenOptionKey] === true
    ) {
      return {}
    }

    const filePath = context[this.pathKey]
    if (typeof filePath !== "string") {
      throw new CliBaseError(
        `Cannot open missing workflow file: ${this.pathKey}`
      )
    }

    await open(filePath, { app: { name: apps.browser } })
    return {}
  }
}
