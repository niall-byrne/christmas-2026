import { BaseStep } from "@/cli/lib/step/bases/baseStep"

export interface OutputStepOptions {
  readonly lines: readonly ((
    context: Readonly<Record<string, unknown>>
  ) => string)[]
  readonly jsonKey?: string
  readonly jsonOptionKey?: string
  readonly jsonLines?: readonly ((
    context: Readonly<Record<string, unknown>>
  ) => string)[]
}

export class OutputStep extends BaseStep {
  constructor(protected readonly options: OutputStepOptions) {
    super()
  }

  async run(
    context: Readonly<Record<string, unknown>>
  ): Promise<Record<string, unknown>> {
    const options = context.options
    if (
      this.options.jsonKey &&
      this.options.jsonOptionKey &&
      typeof options === "object" &&
      options !== null &&
      (options as Record<string, unknown>)[this.options.jsonOptionKey] === true
    ) {
      console.log(JSON.stringify(context[this.options.jsonKey]))
      for (const line of this.options.jsonLines ?? []) {
        console.error(line(context))
      }
      return {}
    }

    for (const line of this.options.lines) {
      console.log(line(context))
    }
    return {}
  }
}
