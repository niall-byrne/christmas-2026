import "server-only"
import type { ApiEndpointInput } from "@/contracts/game/api"
import { Authorization } from "@/game/api/auth"
import { ApiEndpointBase } from "@/game/api/endpoints/bases/apiEndpointBase"
import { PlayerClaimService } from "@/game/api/services/playerClaim"
import { GameParamsSchema } from "@/schemas/game/api/data/game"
import { PlayerClaimBodySchema } from "@/schemas/game/api/data/player"
import { z } from "zod"

class PlayerClaimEndpoint extends ApiEndpointBase<
  typeof GameParamsSchema,
  typeof PlayerClaimBodySchema
> {
  protected override paramsSchema = GameParamsSchema
  protected override bodySchema = PlayerClaimBodySchema

  private createClaimResponse(
    created: boolean,
    gameId: string,
    claim: { playerId: string; name: string; teamId: string | null }
  ) {
    return {
      status: created ? 201 : 200,
      data: claim,
      headers: {
        "Set-Cookie": Authorization.playerResponseHeaderFactory(
          gameId,
          claim.playerId
        ),
      },
    }
  }

  protected async execute({
    params,
    body,
    request,
    logger,
  }: ApiEndpointInput<
    z.output<typeof GameParamsSchema>,
    z.output<typeof PlayerClaimBodySchema>
  >) {
    const { created, claim } = await new PlayerClaimService().execute({
      gameId: params.gameId,
      name: body.name,
      requestHeaders: request.headers,
      logger,
    })
    return this.createClaimResponse(created, params.gameId, claim)
  }
}

export const POST = new PlayerClaimEndpoint().handle
