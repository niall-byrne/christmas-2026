import "server-only"
import type { GameApiRedisClient } from "@/game/api/redis/client"
import type { ApiEndpointLogger } from "@/contracts/game/api/logger"
import type { GameApiService } from "@/contracts/game/api"
import type {
  GameUpdateRequest,
  GameUpdateResponse,
} from "@/contracts/game/api/data"
import { GAME_COMPLETE_TTL_SECONDS } from "@/contracts/game/api/data"
import { redisKeys } from "@/game/api/redis/redisKeys"
import { executeGameScript } from "@/game/api/redis/scripts/execute"
import { gameUpdateScript } from "@/game/api/redis/scripts/gameUpdate"
import { GameLevelSchema } from "@/schemas/game/api/data/game"
import { RedisClient } from "@/redis/api/client"
import { GameStatePublishService } from "@/game/api/services/gameStatePublish"

export interface GameUpdateInput extends Pick<
  GameUpdateRequest,
  "name" | "level"
> {
  gameId: string
  logger: Pick<ApiEndpointLogger, "warn">
}

export type GameUpdateOutput = GameUpdateResponse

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
      gameUpdateScript,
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
      level: GameLevelSchema.parse(Number(refreshed.level ?? 0)),
      createdAt: refreshed.created_at ?? new Date().toISOString(),
    }
  }
}
