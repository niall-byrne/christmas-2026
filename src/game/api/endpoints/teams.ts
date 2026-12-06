import "server-only"
import type { ApiEndpointInput } from "@/contracts/game/api"
import { ApiEndpointBase } from "@/game/api/endpoints/bases/apiEndpointBase"
import { TeamCreateService } from "@/game/api/services/teamCreate"
import { TeamDeleteService } from "@/game/api/services/teamDelete"
import { GameParamsSchema } from "@/schemas/game/api/data/game"
import {
  TeamCreateBodySchema,
  TeamParamsSchema,
} from "@/schemas/game/api/data/team"
import { z } from "zod"

class TeamCreateEndpoint extends ApiEndpointBase<
  typeof GameParamsSchema,
  typeof TeamCreateBodySchema
> {
  protected override paramsSchema = GameParamsSchema
  protected override bodySchema = TeamCreateBodySchema
  protected override requiresPlayerAuth = true

  protected async execute({
    params,
    body,
    logger,
    playerIdentity,
  }: ApiEndpointInput<
    z.output<typeof GameParamsSchema>,
    z.output<typeof TeamCreateBodySchema>
  >) {
    const player = this.requirePlayerIdentity(playerIdentity)
    const data = await new TeamCreateService().execute({
      gameId: params.gameId,
      name: body.name,
      color: body.color,
      player,
      logger,
    })

    return {
      status: 201,
      data,
    }
  }
}

class TeamDeleteEndpoint extends ApiEndpointBase<typeof TeamParamsSchema> {
  protected override paramsSchema = TeamParamsSchema

  protected async execute({
    params,
    logger,
  }: ApiEndpointInput<z.output<typeof TeamParamsSchema>, unknown>) {
    const data = await new TeamDeleteService().execute({
      gameId: params.gameId,
      teamId: params.teamId,
      logger,
    })

    return {
      status: 200,
      data,
    }
  }
}

export const POST = new TeamCreateEndpoint().handle
export const DELETE = new TeamDeleteEndpoint().handle
