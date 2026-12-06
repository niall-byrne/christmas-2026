import "server-only"
import type { ApiEndpointInput } from "@/contracts/game/api"
import { Authorization } from "@/game/api/auth"
import { ApiEndpointBase } from "@/game/api/endpoints/bases/apiEndpointBase"
import { GameCreateService } from "@/game/api/services/gameCreate"
import { z } from "zod"
import { GameCreateBodySchema } from "@/schemas/game/api/data/game"

class GameCreateEndpoint extends ApiEndpointBase<
  z.ZodType,
  typeof GameCreateBodySchema
> {
  protected override bodySchema = GameCreateBodySchema
  protected override requiresAnonymousSession = false

  protected async execute({
    body,
    request,
  }: ApiEndpointInput<unknown, z.output<typeof GameCreateBodySchema>>) {
    const { gameId, name, level } = await new GameCreateService().execute({
      ...body,
      requestHeaders: request.headers,
    })

    return {
      status: 201,
      data: { gameId, name, level },
      headers: {
        "Set-Cookie": Authorization.responseHeaderFactory(gameId),
      },
    }
  }
}

export const POST = new GameCreateEndpoint().handle
