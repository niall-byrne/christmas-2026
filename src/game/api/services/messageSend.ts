import "server-only"
import { randomUUID } from "node:crypto"
import type { ApiEndpointLogger } from "@/contracts/game/api/logger"
import type { GameMessageSentEvent } from "@/contracts/game/api/data"
import type { GameApiService } from "@/contracts/game/api"
import {
  ApiErrorCode,
  GameEventType,
  type SendGameMessageResponse,
} from "@/contracts/game/api/data"
import { ApiRouteError } from "@/game/api/error/endpoint"
import type { MessageSender } from "@/game/api/redis/scripts/messageRateLimitResult"
import { MessageSenderReadService } from "@/game/api/services/messageSenderRead"
import { MessagePublishService } from "@/game/api/services/messagePublish"

export interface MessageSendInput {
  gameId: string
  playerId: string
  text: string
  logger: Pick<ApiEndpointLogger, "error">
}

export type MessageSendOutput = SendGameMessageResponse

export class MessageSendService implements GameApiService<
  MessageSendInput,
  MessageSendOutput
> {
  constructor(
    private readonly readSender: Pick<
      MessageSenderReadService,
      "execute"
    > = new MessageSenderReadService(),
    private readonly publishMessage: Pick<
      MessagePublishService,
      "execute"
    > = new MessagePublishService()
  ) {}

  async execute({
    gameId,
    playerId,
    text,
    logger,
  }: MessageSendInput): Promise<MessageSendOutput> {
    try {
      const sender = await this.readSender.execute({ gameId, playerId })
      const event = this.createEvent(gameId, playerId, sender, text)
      await this.publishMessage.execute({ gameId, event })
      return { ok: true, id: event.data.id, sentAt: event.data.sentAt }
    } catch (error) {
      if (error instanceof ApiRouteError) throw error
      logger.error("Game message service failed", {
        id: { gameId, playerId },
        error,
      })
      throw new ApiRouteError(ApiErrorCode.MESSAGE_SERVICE_UNAVAILABLE, 503)
    }
  }

  private createEvent(
    gameId: string,
    playerId: string,
    sender: MessageSender,
    text: string
  ): GameMessageSentEvent {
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
}
