import "server-only"
import type { ApiEndpointInput } from "@/contracts/game/api"
import { ApiEndpointBase } from "@/game/api/endpoints/bases/apiEndpointBase"
import { PlayerRemovalVoteApproveService } from "@/game/api/services/playerRemovalVoteApprove"
import { PlayerRemovalVoteCancelService } from "@/game/api/services/playerRemovalVoteCancel"
import { PlayerRemovalVoteStatusService } from "@/game/api/services/playerRemovalVoteStatus"
import { PlayerRemovalVoteParamsSchema } from "@/schemas/game/api/data/player"
import { z } from "zod"

class PlayerRemovalVoteStatusEndpoint extends ApiEndpointBase<
  typeof PlayerRemovalVoteParamsSchema
> {
  protected override paramsSchema = PlayerRemovalVoteParamsSchema
  protected override requiresPlayerAuth = true

  protected async execute({
    params,
    playerIdentity,
  }: ApiEndpointInput<
    z.output<typeof PlayerRemovalVoteParamsSchema>,
    unknown
  >) {
    const caller = this.requirePlayerIdentity(playerIdentity)
    const data = await new PlayerRemovalVoteStatusService().execute({
      gameId: params.gameId,
      targetPlayerId: params.playerId,
      caller,
    })

    return {
      status: 200,
      data,
      headers: {
        "Cache-Control": "private, no-store",
      },
    }
  }
}

class PlayerRemovalVoteApproveEndpoint extends ApiEndpointBase<
  typeof PlayerRemovalVoteParamsSchema
> {
  protected override paramsSchema = PlayerRemovalVoteParamsSchema
  protected override requiresPlayerAuth = true

  protected async execute({
    params,
    logger,
    playerIdentity,
  }: ApiEndpointInput<
    z.output<typeof PlayerRemovalVoteParamsSchema>,
    unknown
  >) {
    const caller = this.requirePlayerIdentity(playerIdentity)
    const data = await new PlayerRemovalVoteApproveService().execute({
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

class PlayerRemovalVoteCancelEndpoint extends ApiEndpointBase<
  typeof PlayerRemovalVoteParamsSchema
> {
  protected override paramsSchema = PlayerRemovalVoteParamsSchema
  protected override requiresPlayerAuth = true

  protected async execute({
    params,
    playerIdentity,
  }: ApiEndpointInput<
    z.output<typeof PlayerRemovalVoteParamsSchema>,
    unknown
  >) {
    const caller = this.requirePlayerIdentity(playerIdentity)
    const data = await new PlayerRemovalVoteCancelService().execute({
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

export const POST = new PlayerRemovalVoteApproveEndpoint().handle
export const DELETE = new PlayerRemovalVoteCancelEndpoint().handle
export const GET = new PlayerRemovalVoteStatusEndpoint().handle
