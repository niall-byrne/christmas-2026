import "server-only"
import type { ApiEndpointInput } from "@/contracts/game/api"
import { ApiErrorCode } from "@/contracts/game/api/data"
import { ApiEndpointBase } from "@/game/api/endpoints/bases/apiEndpointBase"
import { MessageSendService } from "@/game/api/services/messageSend"
import { GameParamsSchema } from "@/schemas/game/api/game"
import { SendGameMessageRequestSchema } from "@/schemas/game/api/data/message"
import { z } from "zod"

class MessageSendEndpoint extends ApiEndpointBase<
  typeof GameParamsSchema,
  typeof SendGameMessageRequestSchema
> {
  protected override paramsSchema = GameParamsSchema
  protected override bodySchema = SendGameMessageRequestSchema
  protected override requiresPlayerAuth = true
  protected override requireRequestBody = true
  protected override maxBodyBytes = 2 * 1024
  protected override playerAuthorizationUnavailableCode =
    ApiErrorCode.MESSAGE_SERVICE_UNAVAILABLE

  protected async execute({
    params,
    body,
    logger,
    playerIdentity,
  }: ApiEndpointInput<
    z.output<typeof GameParamsSchema>,
    z.output<typeof SendGameMessageRequestSchema>
  >) {
    const player = this.requirePlayerIdentity(playerIdentity)
    const data = await new MessageSendService().execute({
      gameId: params.gameId,
      playerId: player.playerId,
      text: body.text,
      logger,
    })
    return { status: 202, data }
  }
}

export const POST = new MessageSendEndpoint().handle
