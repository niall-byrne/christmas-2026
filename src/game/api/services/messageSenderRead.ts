import "server-only"
import type { GameApiRedisClient } from "@/game/api/redis/client"
import type { GameApiService } from "@/contracts/game/api"
import { redisKeys } from "@/game/api/redis/redisKeys"
import { messageRateLimitScript } from "@/game/api/redis/scripts/messageRateLimit"
import {
  messageRateLimitResultParse,
  type MessageSender,
} from "@/game/api/redis/scripts/messageRateLimitResult"
import { RedisClient } from "@/redis/api/client"

export interface MessageSenderReadInput {
  gameId: string
  playerId: string
}

export class MessageSenderReadService implements GameApiService<
  MessageSenderReadInput,
  MessageSender
> {
  constructor(
    private readonly client: Pick<
      GameApiRedisClient,
      "eval"
    > = RedisClient.getClient()
  ) {}

  async execute({
    gameId,
    playerId,
  }: MessageSenderReadInput): Promise<MessageSender> {
    const result: unknown = await this.client.eval(
      messageRateLimitScript,
      5,
      redisKeys.game(gameId),
      redisKeys.players(gameId),
      redisKeys.gamePlayer(gameId, playerId),
      redisKeys.messageRateLimit(gameId, playerId),
      redisKeys.teamPrefix(gameId),
      playerId
    )
    return messageRateLimitResultParse(result)
  }
}
