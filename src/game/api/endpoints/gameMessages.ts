import "server-only"
import { randomUUID } from "node:crypto"
import type { ApiEndpointInput } from "@/contracts/game/api"
import {
  ApiErrorCode,
  type GameMessageSentEvent as GameMessageSentEventContract,
  type SendGameMessageResponse,
} from "@/contracts/game/api/data"
import { ApiRouteError } from "@/game/api/error/endpoint"
import { ApiEndpointBase } from "@/game/api/endpoints/bases/apiEndpointBase"
import { gameStateChannel } from "@/game/api/redis/gameStateChannel"
import { redisKeys } from "@/game/api/redis/redisKeys"
import { messageRateLimitScript } from "@/game/api/redis/scripts/messageRateLimit"
import {
  parseMessageRateLimitResult,
  type MessageSender,
} from "@/game/api/redis/scripts/messageRateLimitResult"
import { RedisClient } from "@/redis/api/client"
import { redisBroker } from "@/redis/api/broker"
import { GameParamsSchema } from "@/schemas/game/api/game"
import { SendGameMessageRequestSchema } from "@/schemas/game/api/data/message"
import { GameEventType } from "@/contracts/game/api/data"
import { z } from "zod"

class SendGameMessageEndpoint extends ApiEndpointBase<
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

    try {
      const sender = await this.readSender(params.gameId, player.playerId)
      const event = this.createMessageEvent(
        params.gameId,
        player.playerId,
        sender,
        body.text
      )
      await this.publishMessage(params.gameId, event)
      return this.createAcceptedResponse(event)
    } catch (error) {
      if (error instanceof ApiRouteError) {
        throw error
      }
      this.logServiceError(logger, params.gameId, player.playerId, error)
      throw new ApiRouteError(ApiErrorCode.MESSAGE_SERVICE_UNAVAILABLE, 503)
    }
  }

  protected async readSender(
    gameId: string,
    playerId: string
  ): Promise<MessageSender> {
    const client = RedisClient.getClient()
    const result: unknown = await client.eval(
      messageRateLimitScript,
      5,
      redisKeys.game(gameId),
      redisKeys.players(gameId),
      redisKeys.gamePlayer(gameId, playerId),
      redisKeys.messageRateLimit(gameId, playerId),
      redisKeys.teamPrefix(gameId),
      playerId
    )
    return parseMessageRateLimitResult(result)
  }

  protected createMessageEvent(
    gameId: string,
    playerId: string,
    sender: MessageSender,
    text: string
  ): GameMessageSentEventContract {
    return {
      type: GameEventType.MESSAGE_SENT,
      data: {
        id: randomUUID(),
        gameId,
        sender: { id: playerId, ...sender },
        text,
        sentAt: new Date().toISOString(),
      },
    }
  }

  protected async publishMessage(
    gameId: string,
    event: GameMessageSentEventContract
  ): Promise<void> {
    await redisBroker.publish(gameStateChannel(gameId), event)
  }

  protected createAcceptedResponse(event: GameMessageSentEventContract) {
    return {
      status: 202,
      data: {
        ok: true,
        id: event.data.id,
        sentAt: event.data.sentAt,
      } satisfies SendGameMessageResponse,
    }
  }

  protected logServiceError(
    logger: ApiEndpointInput<unknown, unknown>["logger"],
    gameId: string,
    playerId: string,
    error: unknown
  ): void {
    logger.error("Game message service failed", {
      id: { gameId, playerId },
      error,
    })
  }
}

export const POST = new SendGameMessageEndpoint().handle
