import "server-only"
import type { ApiEndpointInput } from "@/contracts/game/api"
import type { PlayerRemoveSelfResponse } from "@/contracts/game/api/data"
import { ApiEndpointBase } from "@/game/api/endpoints/bases/apiEndpointBase"
import { Authorization } from "@/game/api/auth"
import { PlayerRemoveSelfService } from "@/game/api/services/playerRemoveSelf"
import { GameParamsSchema } from "@/schemas/game/api/data/game"
import { z } from "zod"

class PlayerRemoveSelfEndpoint extends ApiEndpointBase<
  typeof GameParamsSchema
> {
  protected override paramsSchema = GameParamsSchema
  protected override requiresPlayerAuth = true

  protected async execute({
    params,
    logger,
    playerIdentity,
  }: ApiEndpointInput<z.output<typeof GameParamsSchema>, unknown>) {
    const player = this.requirePlayerIdentity(playerIdentity)
    const { playerId } = await new PlayerRemoveSelfService().execute({
      gameId: params.gameId,
      player,
      logger,
    })

    const expiredCookie = Authorization.playerResponseHeaderFactory(
      params.gameId,
      playerId,
      {
        maxAgeSeconds: 0,
      }
    )

    const data: PlayerRemoveSelfResponse = { message: "Player removed" }
    return {
      status: 200,
      data,
      headers: { "Set-Cookie": expiredCookie },
    }
  }
}

export const DELETE = new PlayerRemoveSelfEndpoint().handle
