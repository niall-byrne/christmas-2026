import "server-only"
import type { ApiEndpointInput } from "@/contracts/game/api"
import { Authorization } from "@/game/api/auth"
import { ApiEndpointBase } from "@/game/api/endpoints/bases/apiEndpointBase"
import { GameJoinService } from "@/game/api/services/gameJoin"
import { GameParamsSchema, JoinGameBodySchema } from "@/schemas/game/api/game"
import { z } from "zod"

class GameJoinEndpoint extends ApiEndpointBase<
  typeof GameParamsSchema,
  typeof JoinGameBodySchema
> {
  protected override paramsSchema = GameParamsSchema
  protected override bodySchema = JoinGameBodySchema
  protected override requiresAnonymousSession = false

  protected async execute({
    params,
    body,
    request,
  }: ApiEndpointInput<
    z.output<typeof GameParamsSchema>,
    z.output<typeof JoinGameBodySchema>
  >) {
    const { gameId } = await new GameJoinService().execute({
      gameId: params.gameId,
      password: body.password,
      requestHeaders: request.headers,
    })

    return {
      status: 200,
      data: { gameId },
      headers: {
        "Set-Cookie": Authorization.responseHeaderFactory(gameId),
      },
    }
  }
}

export const POST = new GameJoinEndpoint().handle
