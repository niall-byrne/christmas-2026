import "server-only"
import type { GameApiRedisClient } from "@/game/api/redis/client"
import type { AuthorizedPlayerSession } from "@/contracts/game/api/auth"
import type { GameApiService } from "@/contracts/game/api"
import type { ApiEndpointLogger } from "@/contracts/game/api/logger"
import { redisKeys } from "@/game/api/redis/redisKeys"
import { executeGameScript } from "@/game/api/redis/scripts/execute"
import { setReadyStatusScript } from "@/game/api/redis/scripts/setReadyStatus"
import { RedisClient } from "@/redis/api/client"
import { GameStatePublishService } from "@/game/api/services/gameStatePublish"

export interface PlayerReadySetInput {
  gameId: string
  player: AuthorizedPlayerSession
  ready: boolean
  logger: Pick<ApiEndpointLogger, "warn">
}

export interface PlayerReadySetOutput {
  playerId: string
  ready: boolean
}

export class PlayerReadySetService implements GameApiService<
  PlayerReadySetInput,
  PlayerReadySetOutput
> {
  constructor(
    private readonly client: Pick<
      GameApiRedisClient,
      "eval"
    > = RedisClient.getClient(),
    private readonly publishState = new GameStatePublishService()
  ) {}

  async execute({
    gameId,
    player,
    ready,
    logger,
  }: PlayerReadySetInput): Promise<PlayerReadySetOutput> {
    const result = await executeGameScript(
      this.client,
      setReadyStatusScript,
      [
        redisKeys.game(gameId),
        redisKeys.gamePlayer(gameId, player.playerId),
        redisKeys.teams(gameId),
      ],
      [ready ? "1" : "0"]
    )
    await this.publishState.execute({ gameId, logger, result })
    return { playerId: player.playerId, ready }
  }
}
