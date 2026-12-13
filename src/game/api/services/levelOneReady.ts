import "server-only"
import type { GameApiRedisClient } from "@/game/api/redis/client"
import type { AuthorizedPlayerSession } from "@/contracts/game/api/auth"
import type { ApiEndpointLogger } from "@/contracts/game/api/logger"
import type {
  LevelOneReadyResponse,
  LevelOneRoundStatus,
} from "@/contracts/game/api/data"
import { redisKeys } from "@/game/api/redis/redisKeys"
import { executeGameScript } from "@/game/api/redis/scripts/execute"
import { levelOneReadyScript } from "@/game/api/redis/scripts/levelOneReady"
import { RedisClient } from "@/redis/api/client"
import { GameStatePublishService } from "@/game/api/services/gameStatePublish"
import { LEVEL_ONE_LYRIC_IDS } from "@/game/api/levelOne/levelOneCatalogue"

export interface LevelOneReadyInput {
  gameId: string
  player: AuthorizedPlayerSession
  ready: boolean
  logger: Pick<ApiEndpointLogger, "warn">
}

export class LevelOneReadyService {
  constructor(
    private readonly client: Pick<
      GameApiRedisClient,
      "eval"
    > = RedisClient.getClient(),
    private readonly publishState: Pick<
      GameStatePublishService,
      "execute"
    > = new GameStatePublishService(),
    private readonly now: () => number = Date.now
  ) {}

  async execute(input: LevelOneReadyInput): Promise<LevelOneReadyResponse> {
    const result = await executeGameScript(
      this.client,
      levelOneReadyScript,
      this.getKeys(input),
      this.getArguments(input)
    )
    await this.publishState.execute({
      gameId: input.gameId,
      logger: input.logger,
      result,
    })
    return this.parseResponse(input, result)
  }

  private getKeys(input: LevelOneReadyInput) {
    return [
      redisKeys.game(input.gameId),
      redisKeys.gamePlayer(input.gameId, input.player.playerId),
      redisKeys.players(input.gameId),
      redisKeys.teams(input.gameId),
      redisKeys.levelOne(input.gameId),
      redisKeys.levelOneReady(input.gameId),
    ]
  }

  private getArguments(input: LevelOneReadyInput) {
    const seed =
      this.now() ^
      Number(
        input.player.playerId
          .split("")
          .reduce((sum, char) => sum + char.charCodeAt(0), 0)
      )
    return [input.ready ? "1" : "0", String(seed), ...LEVEL_ONE_LYRIC_IDS]
  }

  private parseResponse(
    input: LevelOneReadyInput,
    result: Array<string | number>
  ): LevelOneReadyResponse {
    const status: LevelOneRoundStatus =
      result[1] === "level_in_progress"
        ? "level_in_progress"
        : "level_instructions"
    if (
      status === "level_in_progress" &&
      (typeof result[2] !== "string" || typeof result[3] !== "string")
    ) {
      throw new Error("Redis game script returned invalid round timestamps")
    }
    return {
      roundStatus: status,
      ready: input.ready,
      roundStartedAt: status === "level_in_progress" ? String(result[2]) : null,
      roundEndsAt: status === "level_in_progress" ? String(result[3]) : null,
    }
  }
}
