import "server-only"

import type { ApiEndpointInput } from "@/contracts/game/api"
import { ApiEndpointBase } from "@/game/api/endpoints/bases/apiEndpointBase"
import { GameRematchService } from "@/game/api/services/gameRematch"
import {
  GameParamsSchema,
  GameRematchBodySchema,
} from "@/schemas/game/api/data/game"
import { z } from "zod"

class GameRematchEndpoint extends ApiEndpointBase<
  typeof GameParamsSchema,
  typeof GameRematchBodySchema
> {
  protected override paramsSchema = GameParamsSchema
  protected override bodySchema = GameRematchBodySchema

  protected async execute({
    params,
    body,
    request,
    logger,
  }: ApiEndpointInput<
    z.output<typeof GameParamsSchema>,
    z.output<typeof GameRematchBodySchema>
  >) {
    const result = await new GameRematchService().execute({
      gameId: params.gameId,
      password: body.password,
      requestHeaders: request.headers,
      logger,
    })

    return {
      status: 201,
      data: result,
    }
  }
}

export const POST = new GameRematchEndpoint().handle
