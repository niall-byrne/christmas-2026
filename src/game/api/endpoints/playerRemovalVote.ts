import "server-only"
import type { ApiEndpointInput } from "@/contracts/game/api"
import { ApiEndpointBase } from "@/game/api/endpoints/bases/apiEndpointBase"
import { PlayerRemovalApproveService } from "@/game/api/services/playerRemovalApprove"
import { PlayerRemovalCancelService } from "@/game/api/services/playerRemovalCancel"
import { GameParamsSchema } from "@/schemas/game/api/game"
import { z } from "zod"

const RemoveVoteParamsSchema = GameParamsSchema.extend({
  playerId: z.string().regex(/^[a-z0-9]{24}$/),
})

class PlayerRemovalApproveEndpoint extends ApiEndpointBase<
  typeof RemoveVoteParamsSchema
> {
  protected override paramsSchema = RemoveVoteParamsSchema
  protected override requiresPlayerAuth = true

  protected async execute({
    params,
    logger,
    playerIdentity,
  }: ApiEndpointInput<z.output<typeof RemoveVoteParamsSchema>, unknown>) {
    const caller = this.requirePlayerIdentity(playerIdentity)
    const data = await new PlayerRemovalApproveService().execute({
      gameId: params.gameId,
      targetPlayerId: params.playerId,
      caller,
      logger,
    })

    return {
      status: 200,
      data,
    }
  }
}

class PlayerRemovalCancelEndpoint extends ApiEndpointBase<
  typeof RemoveVoteParamsSchema
> {
  protected override paramsSchema = RemoveVoteParamsSchema
  protected override requiresPlayerAuth = true

  protected async execute({
    params,
    playerIdentity,
  }: ApiEndpointInput<z.output<typeof RemoveVoteParamsSchema>, unknown>) {
    const caller = this.requirePlayerIdentity(playerIdentity)
    const data = await new PlayerRemovalCancelService().execute({
      gameId: params.gameId,
      targetPlayerId: params.playerId,
      caller,
    })

    return {
      status: 200,
      data,
    }
  }
}

export const POST = new PlayerRemovalApproveEndpoint().handle
export const DELETE = new PlayerRemovalCancelEndpoint().handle
