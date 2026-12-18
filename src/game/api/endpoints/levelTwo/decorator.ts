import type { ApiEndpointInput } from "@/contracts/game/api"
import { ApiEndpointBase } from "@/game/api/endpoints/bases/apiEndpointBase"
import { LevelTwoDecoratorService } from "@/game/api/services/levelTwoDecorator"
import { GameParamsSchema } from "@/schemas/game/api/data/game"
import { LevelTwoDecoratorActionBodySchema } from "@/schemas/game/api/data/levelTwo"
import { z } from "zod"

class LevelTwoDecoratorEndpoint extends ApiEndpointBase<
  typeof GameParamsSchema,
  typeof LevelTwoDecoratorActionBodySchema
> {
  protected override paramsSchema = GameParamsSchema
  protected override bodySchema = LevelTwoDecoratorActionBodySchema
  protected override requireRequestBody = true
  protected override requiresPlayerAuth = true

  protected override async execute({
    params,
    body,
    logger,
    playerIdentity,
  }: ApiEndpointInput<
    z.output<typeof GameParamsSchema>,
    z.output<typeof LevelTwoDecoratorActionBodySchema>
  >) {
    const player = this.requirePlayerIdentity(playerIdentity)
    const data = await new LevelTwoDecoratorService().execute({
      gameId: params.gameId,
      player,
      body,
      logger,
    })
    return { status: 200, data }
  }
}

export const LevelTwoDecorator = new LevelTwoDecoratorEndpoint().handle
