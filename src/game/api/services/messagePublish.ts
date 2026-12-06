import "server-only"
import type { GameApiService } from "@/contracts/game/api"
import type { GameMessageSentEvent } from "@/contracts/game/api/data"
import { gameStateChannel } from "@/game/api/redis/gameStateChannel"
import { redisBroker } from "@/redis/api/broker"

export interface MessagePublishInput {
  gameId: string
  event: GameMessageSentEvent
}

export class MessagePublishService implements GameApiService<
  MessagePublishInput,
  void
> {
  async execute({ gameId, event }: MessagePublishInput): Promise<void> {
    await redisBroker.publish(gameStateChannel(gameId), event)
  }
}
