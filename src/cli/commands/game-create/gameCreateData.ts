import type { GameCreateRequest } from "@/contracts/game/api/data"
import { CliBaseError } from "@/cli/lib/error/bases/cliBaseError"
import { formatValidationIssues } from "@/cli/lib/util/validation"
import { ERROR_MESSAGES } from "@/schemas/game/api/error"
import { GameCreateBodySchema } from "@/schemas/game/api/data/game"

export function gameCreateDataValidate(value: unknown): GameCreateRequest {
  const parsed = GameCreateBodySchema.safeParse(value)
  if (!parsed.success) {
    throw new CliBaseError(
      formatValidationIssues(parsed.error.issues, ERROR_MESSAGES)
    )
  }
  return parsed.data
}
