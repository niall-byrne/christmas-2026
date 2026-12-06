import "server-only"
import type { GameApiService } from "@/contracts/game/api"
import { gameStateChannel } from "@/game/api/redis/gameStateChannel"
import { redisBroker } from "@/redis/api/broker"

export interface GameEventsStreamInput {
  gameId: string
  request: Request
}

export class GameEventsStreamService implements GameApiService<
  GameEventsStreamInput,
  Response
> {
  async execute({ gameId, request }: GameEventsStreamInput): Promise<Response> {
    return redisBroker.createStreamResponse(gameStateChannel(gameId), request)
  }
}
