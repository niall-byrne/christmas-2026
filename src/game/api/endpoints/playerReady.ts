import "server-only"
import type { ApiEndpointInput } from "@/contracts/game/api"
import { ApiEndpointBase } from "@/game/api/endpoints/bases/apiEndpointBase"
import { PlayerReadySetService } from "@/game/api/services/playerReadySet"
import { GameParamsSchema } from "@/schemas/game/api/data/game"
import { z } from "zod"

class PlayerReadySetEndpoint extends ApiEndpointBase<typeof GameParamsSchema> {
  protected override paramsSchema = GameParamsSchema
  protected override requiresPlayerAuth = true

  protected async execute({
    params,
    logger,
    playerIdentity,
  }: ApiEndpointInput<z.output<typeof GameParamsSchema>, unknown>) {
    const player = this.requirePlayerIdentity(playerIdentity)
    const data = await new PlayerReadySetService().execute({
      gameId: params.gameId,
      player,
      ready: true,
      logger,
    })

    return {
      status: 200,
      data,
    }
  }
}

class PlayerReadyUnsetEndpoint extends ApiEndpointBase<
  typeof GameParamsSchema
> {
  protected override paramsSchema = GameParamsSchema
  protected override requiresPlayerAuth = true

  protected async execute({
    params,
    logger,
    playerIdentity,
  }: ApiEndpointInput<z.output<typeof GameParamsSchema>, unknown>) {
    const player = this.requirePlayerIdentity(playerIdentity)
    const data = await new PlayerReadySetService().execute({
      gameId: params.gameId,
      player,
      ready: false,
      logger,
    })

    return {
      status: 200,
      data,
    }
  }
}

export const POST = new PlayerReadySetEndpoint().handle
export const DELETE = new PlayerReadyUnsetEndpoint().handle
