import type { ApiEndpointInput } from "@/contracts/game/api"
import { ApiEndpointBase } from "@/game/api/endpoints/bases/apiEndpointBase"
import { LevelOneNextService } from "@/game/api/services/levelOneNext"
import { GameParamsSchema } from "@/schemas/game/api/data/game"
import { z } from "zod"

class LevelOneNextEndpoint extends ApiEndpointBase<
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
    const data = await new LevelOneNextService().execute({
      gameId: params.gameId,
      player,
      logger,
    })
    return { status: 200, data }
  }
}

export const LevelOneNext = new LevelOneNextEndpoint().handle
