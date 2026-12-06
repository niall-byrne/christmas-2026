import "server-only"
import type { ApiEndpointInput } from "@/contracts/game/api"
import { Authorization } from "@/game/api/auth"
import { ApiEndpointBase } from "@/game/api/endpoints/bases/apiEndpointBase"
import { PlayerIdentityService } from "@/game/api/services/playerIdentity"
import { RedisClient } from "@/redis/api/client"
import { GameParamsSchema } from "@/schemas/game/api/game"
import { z } from "zod"

class PlayerIdentityEndpoint extends ApiEndpointBase<typeof GameParamsSchema> {
  protected override paramsSchema = GameParamsSchema

  protected async execute({
    params,
    request,
  }: ApiEndpointInput<z.output<typeof GameParamsSchema>, unknown>) {
    const service = new PlayerIdentityService(RedisClient.getClient())
    const { identity, name, teamId } = await service.execute({
      gameId: params.gameId,
      request,
    })

    return {
      status: 200,
      data: {
        playerId: identity.playerId,
        name,
        teamId,
      },
      headers: {
        "Set-Cookie": Authorization.playerResponseHeaderFactory(
          params.gameId,
          identity.playerId
        ),
      },
    }
  }
}

export const GET = new PlayerIdentityEndpoint().handle
