import type { ApiEndpointInput } from "@/contracts/game/api"
import { ApiEndpointBase } from "@/game/api/endpoints/bases/apiEndpointBase"
import { LevelOneAnswerService } from "@/game/api/services/levelOneAnswer"
import { GameParamsSchema } from "@/schemas/game/api/data/game"
import { LevelOneAnswerBodySchema } from "@/schemas/game/api/data/levelOne"
import { z } from "zod"
import type { LevelOneAnswerRequest } from "@/contracts/game/api/data/levelOne"

class LevelOneAnswerEndpoint extends ApiEndpointBase<
  typeof GameParamsSchema,
  typeof LevelOneAnswerBodySchema
> {
  protected override paramsSchema = GameParamsSchema
  protected override bodySchema = LevelOneAnswerBodySchema
  protected override requireRequestBody = true
  protected override requiresPlayerAuth = true

  protected override async execute({
    params,
    body,
    logger,
    playerIdentity,
  }: ApiEndpointInput<
    z.output<typeof GameParamsSchema>,
    z.output<typeof LevelOneAnswerBodySchema>
  >) {
    const player = this.requirePlayerIdentity(playerIdentity)
    const request: LevelOneAnswerRequest = { answer: body.answer }
    const data = await new LevelOneAnswerService().execute({
      gameId: params.gameId,
      player,
      answer: request.answer,
      logger,
    })
    return { status: 200, data }
  }
}

export const LevelOneAnswer = new LevelOneAnswerEndpoint().handle
