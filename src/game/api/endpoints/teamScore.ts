import "server-only"
import type { ApiEndpointInput } from "@/contracts/game/api"
import { ApiEndpointBase } from "@/game/api/endpoints/bases/apiEndpointBase"
import { TeamScoreUpdateService } from "@/game/api/services/teamScoreUpdate"
import {
  TeamParamsSchema,
  TeamScoreUpdateBodySchema,
} from "@/schemas/game/api/data/team"
import { z } from "zod"

class TeamScoreUpdateEndpoint extends ApiEndpointBase<
  typeof TeamParamsSchema,
  typeof TeamScoreUpdateBodySchema
> {
  protected override paramsSchema = TeamParamsSchema
  protected override bodySchema = TeamScoreUpdateBodySchema

  protected async execute({
    params,
    body,
    logger,
  }: ApiEndpointInput<
    z.output<typeof TeamParamsSchema>,
    z.output<typeof TeamScoreUpdateBodySchema>
  >) {
    const data = await new TeamScoreUpdateService().execute({
      gameId: params.gameId,
      teamId: params.teamId,
      delta: body.delta,
      logger,
    })

    return {
      status: 200,
      data,
    }
  }
}

export const PATCH = new TeamScoreUpdateEndpoint().handle
