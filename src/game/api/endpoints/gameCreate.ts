import "server-only"
import type { ApiEndpointInput } from "@/contracts/game/api"
import { Authorization } from "@/game/api/auth"
import { ApiEndpointBase } from "@/game/api/endpoints/bases/apiEndpointBase"
import { GameCreateService } from "@/game/api/services/gameCreate"
import { z } from "zod"
import { CreateGameBodySchema } from "@/schemas/game/api/game"

class GameCreateEndpoint extends ApiEndpointBase<
  z.ZodType,
  typeof CreateGameBodySchema
> {
  protected override bodySchema = CreateGameBodySchema
  protected override requiresAnonymousSession = false

  protected async execute({
    body,
    request,
  }: ApiEndpointInput<unknown, z.output<typeof CreateGameBodySchema>>) {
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
