import "server-only"
import type { ApiEndpointInput } from "@/contracts/game/api"
import { ApiEndpointBase } from "@/game/api/endpoints/bases/apiEndpointBase"
import { GameEventsStreamService } from "@/game/api/services/gameEventsStream"
import { GameParamsSchema } from "@/schemas/game/api/data/game"
import { z } from "zod"

export const dynamic = "force-dynamic"

class GameEventsStreamEndpoint extends ApiEndpointBase<
  typeof GameParamsSchema
> {
  protected override paramsSchema = GameParamsSchema

  protected execute({
    params,
    request,
  }: ApiEndpointInput<z.output<typeof GameParamsSchema>, unknown>) {
    return new GameEventsStreamService().execute({
      gameId: params.gameId,
      request,
    })
  }
}

export const GET = new GameEventsStreamEndpoint().handle
