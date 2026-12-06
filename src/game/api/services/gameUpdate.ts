import "server-only"
import type { GameApiRedisClient } from "@/game/api/redis/client"
import type { ApiEndpointLogger } from "@/contracts/game/api/logger"
import type { GameApiService } from "@/contracts/game/api"
import { GAME_COMPLETE_TTL_SECONDS } from "@/contracts/game/api/data"
import { redisKeys } from "@/game/api/redis/redisKeys"
import { executeGameScript } from "@/game/api/redis/scripts/execute"
import { updateGameScript } from "@/game/api/redis/scripts/updateGame"
import { RedisClient } from "@/redis/api/client"
import { GameStatePublishService } from "@/game/api/services/gameStatePublish"

export interface GameUpdateInput {
  gameId: string
  name?: string
  level?: number
  logger: Pick<ApiEndpointLogger, "warn">
}

export interface GameUpdateOutput {
  gameId: string
  name: string
  level: number
  createdAt: string
}

export class GameUpdateService implements GameApiService<
  GameUpdateInput,
  GameUpdateOutput
> {
  constructor(
    private readonly client: Pick<
      GameApiRedisClient,
      "eval" | "hgetall"
    > = RedisClient.getClient(),
    private readonly publishState = new GameStatePublishService()
  ) {}

  async execute({
    gameId,
    name,
    level,
    logger,
  }: GameUpdateInput): Promise<GameUpdateOutput> {
    const result = await executeGameScript(
      this.client,
      updateGameScript,
      redisKeys.gameExpirationKeys(gameId),
      [
        name ?? "",
        level === undefined ? "" : String(level),
        String(GAME_COMPLETE_TTL_SECONDS),
        redisKeys.teamPrefix(gameId),
        redisKeys.teamPlayersSuffix,
      ]
    )

    await this.publishState.execute({ gameId, logger, result })

    const refreshed = await this.client.hgetall(redisKeys.game(gameId))
    return {
      gameId,
      name: refreshed.name ?? "",
      level: Number(refreshed.level ?? 0),
      createdAt: refreshed.created_at ?? new Date().toISOString(),
    }
  }
}
