import "server-only"
import type { ApiEndpointLogger } from "@/contracts/game/api/logger"
import type { AuthorizedPlayerSession } from "@/contracts/game/api/auth"
import type { LevelTwoDoneResponse } from "@/contracts/game/api/data"
import { ApiErrorCode } from "@/contracts/game/api/data/error"
import { ApiRouteError } from "@/game/api/error/endpoint"
import { redisKeys } from "@/game/api/redis/redisKeys"
import {
  executeGameScript,
  LEVEL_TWO_SCRIPT_ERROR_STATUSES,
} from "@/game/api/redis/scripts/execute"
import { levelTwoDoneScript } from "@/game/api/redis/scripts/levelTwoDone"
import { RedisClient } from "@/redis/api/client"
import type { GameApiRedisClient } from "@/game/api/redis/client"
import { GameStatePublishService } from "@/game/api/services/gameStatePublish"

export interface LevelTwoDoneInput {
  gameId: string
  player: AuthorizedPlayerSession
  logger: Pick<ApiEndpointLogger, "warn">
}

export class LevelTwoDoneService {
  constructor(
    private readonly client: Pick<
      GameApiRedisClient,
      "eval"
    > = RedisClient.getClient(),
    private readonly publishState: Pick<
      GameStatePublishService,
      "execute"
    > = new GameStatePublishService()
  ) {}

  async execute(input: LevelTwoDoneInput): Promise<LevelTwoDoneResponse> {
    const result = await executeGameScript(
      this.client,
      levelTwoDoneScript,
      [
        redisKeys.game(input.gameId),
        redisKeys.gamePlayer(input.gameId, input.player.playerId),
        redisKeys.players(input.gameId),
        redisKeys.levelTwo(input.gameId),
        redisKeys.teams(input.gameId),
      ],
      [input.player.playerId],
      LEVEL_TWO_SCRIPT_ERROR_STATUSES
    )
    await this.publishState.execute({
      gameId: input.gameId,
      logger: input.logger,
      result,
    })
    if (result[0] === "ROUND_EXPIRED") {
      throw new ApiRouteError(ApiErrorCode.ROUND_EXPIRED, 410)
    }
    if (result[0] === "ROUND_INACTIVE") {
      throw new ApiRouteError(ApiErrorCode.ROUND_INACTIVE, 410)
    }
    return { currentLevel: result[0] === "2" ? 2 : 3 }
  }
}
