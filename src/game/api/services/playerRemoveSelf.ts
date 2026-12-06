import "server-only"
import type { GameApiRedisClient } from "@/game/api/redis/client"
import type { AuthorizedPlayerSession } from "@/contracts/game/api/auth"
import type { ApiEndpointLogger } from "@/contracts/game/api/logger"
import type { GameApiService } from "@/contracts/game/api"
import { removePlayerClaimScript } from "@/game/api/redis/scripts/removePlayerClaim"
import { executeGameScript } from "@/game/api/redis/scripts/execute"
import { redisKeys } from "@/game/api/redis/redisKeys"
import { RedisClient } from "@/redis/api/client"
import { GameStatePublishService } from "@/game/api/services/gameStatePublish"

export interface PlayerRemoveSelfInput {
  gameId: string
  player: AuthorizedPlayerSession
  logger: Pick<ApiEndpointLogger, "warn">
}

export interface PlayerRemoveSelfOutput {
  playerId: string
}

export class PlayerRemoveSelfService implements GameApiService<
  PlayerRemoveSelfInput,
  PlayerRemoveSelfOutput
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
    logger,
  }: PlayerRemoveSelfInput): Promise<PlayerRemoveSelfOutput> {
    await executeGameScript(
      this.client,
      removePlayerClaimScript,
      [
        redisKeys.game(gameId),
        redisKeys.players(gameId),
        redisKeys.playerNames(gameId),
        redisKeys.gamePlayer(gameId, player.playerId),
      ],
      [player.playerId]
    )
    await this.publishState.execute({ gameId, logger })
    return { playerId: player.playerId }
  }
}
