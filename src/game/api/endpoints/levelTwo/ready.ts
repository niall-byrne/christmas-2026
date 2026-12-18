import type { ApiEndpointInput } from "@/contracts/game/api"
import { ApiEndpointBase } from "@/game/api/endpoints/bases/apiEndpointBase"
import { LevelTwoReadyService } from "@/game/api/services/levelTwoReady"
import { GameParamsSchema } from "@/schemas/game/api/data/game"
import { z } from "zod"

class LevelTwoReadySetEndpoint extends ApiEndpointBase<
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
    const data = await new LevelTwoReadyService().execute({
      gameId: params.gameId,
      player,
      ready: true,
      logger,
    })
    return { status: 200, data }
  }
}

class LevelTwoReadyUnsetEndpoint extends ApiEndpointBase<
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
    const data = await new LevelTwoReadyService().execute({
      gameId: params.gameId,
      player,
      ready: false,
      logger,
    })
    return { status: 200, data }
  }
}

export const LevelTwoReadySet = new LevelTwoReadySetEndpoint().handle
export const LevelTwoReadyUnset = new LevelTwoReadyUnsetEndpoint().handle
