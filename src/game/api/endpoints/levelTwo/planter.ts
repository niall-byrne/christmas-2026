import type { ApiEndpointInput } from "@/contracts/game/api"
import { ApiEndpointBase } from "@/game/api/endpoints/bases/apiEndpointBase"
import { LevelTwoPlanterService } from "@/game/api/services/levelTwoPlanter"
import { GameParamsSchema } from "@/schemas/game/api/data/game"
import { LevelTwoPlanterActionBodySchema } from "@/schemas/game/api/data/levelTwo"
import { z } from "zod"

class LevelTwoPlanterEndpoint extends ApiEndpointBase<
  typeof GameParamsSchema,
  typeof LevelTwoPlanterActionBodySchema
> {
  protected override paramsSchema = GameParamsSchema
  protected override bodySchema = LevelTwoPlanterActionBodySchema
  protected override requireRequestBody = true
  protected override requiresPlayerAuth = true

  protected override async execute({
    params,
    body,
    logger,
    playerIdentity,
  }: ApiEndpointInput<
    z.output<typeof GameParamsSchema>,
    z.output<typeof LevelTwoPlanterActionBodySchema>
  >) {
    const player = this.requirePlayerIdentity(playerIdentity)
    const data = await new LevelTwoPlanterService().execute({
      gameId: params.gameId,
      player,
      body,
      logger,
    })
    return { status: 200, data }
  }
}

export const LevelTwoPlanter = new LevelTwoPlanterEndpoint().handle
