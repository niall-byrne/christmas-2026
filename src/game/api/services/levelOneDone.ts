import "server-only"
import type { GameApiRedisClient } from "@/game/api/redis/client"
import type { AuthorizedPlayerSession } from "@/contracts/game/api/auth"
import type { ApiEndpointLogger } from "@/contracts/game/api/logger"
import type { LevelOneDoneResponse } from "@/contracts/game/api/data"
import { redisKeys } from "@/game/api/redis/redisKeys"
import { executeGameScript } from "@/game/api/redis/scripts/execute"
import { levelOneDoneScript } from "@/game/api/redis/scripts/levelOneDone"
import { RedisClient } from "@/redis/api/client"
import { GameStatePublishService } from "@/game/api/services/gameStatePublish"

export interface LevelOneDoneInput {
  gameId: string
  player: AuthorizedPlayerSession
  logger: Pick<ApiEndpointLogger, "warn">
}

export class LevelOneDoneService {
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

  async execute(input: LevelOneDoneInput): Promise<LevelOneDoneResponse> {
    const result = await executeGameScript(
      this.client,
      levelOneDoneScript,
      [
        redisKeys.game(input.gameId),
        redisKeys.gamePlayer(input.gameId, input.player.playerId),
        redisKeys.players(input.gameId),
        redisKeys.levelOne(input.gameId),
        redisKeys.levelTwo(input.gameId),
        redisKeys.teams(input.gameId),
      ],
      [input.player.playerId]
    )
    await this.publishState.execute({
      gameId: input.gameId,
      logger: input.logger,
      result,
    })
    return { currentLevel: 2 }
  }
}
