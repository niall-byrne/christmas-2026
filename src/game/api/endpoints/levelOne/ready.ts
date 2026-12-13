import type { ApiEndpointInput } from "@/contracts/game/api"
import { ApiEndpointBase } from "@/game/api/endpoints/bases/apiEndpointBase"
import { LevelOneReadyService } from "@/game/api/services/levelOneReady"
import { GameParamsSchema } from "@/schemas/game/api/data/game"
import { z } from "zod"

class LevelOneReadySetEndpoint extends ApiEndpointBase<
  typeof GameParamsSchema,
  z.ZodType
> {
  protected override paramsSchema = GameParamsSchema
  protected override requiresPlayerAuth = true

  protected override async execute({
    params,
    logger,
    playerIdentity,
  }: ApiEndpointInput<z.output<typeof GameParamsSchema>, unknown>) {
    const player = this.requirePlayerIdentity(playerIdentity)
    const data = await new LevelOneReadyService().execute({
      gameId: params.gameId,
      player,
      ready: true,
      logger,
    })
    return { status: 200, data }
  }
}

class LevelOneReadyUnsetEndpoint extends ApiEndpointBase<
  typeof GameParamsSchema,
  z.ZodType
> {
  protected override paramsSchema = GameParamsSchema
  protected override requiresPlayerAuth = true

  protected override async execute({
    params,
    logger,
    playerIdentity,
  }: ApiEndpointInput<z.output<typeof GameParamsSchema>, unknown>) {
    const player = this.requirePlayerIdentity(playerIdentity)
    const data = await new LevelOneReadyService().execute({
      gameId: params.gameId,
      player,
      ready: false,
      logger,
    })
    return { status: 200, data }
  }
}

export const LevelOneReadySet = new LevelOneReadySetEndpoint().handle
export const LevelOneReadyUnset = new LevelOneReadyUnsetEndpoint().handle
