import "server-only"
import type { GameApiRedisClient } from "@/game/api/redis/client"
import type { AuthorizedPlayerSession } from "@/contracts/game/api/auth"
import type { ApiEndpointLogger } from "@/contracts/game/api/logger"
import type { LevelOneNextResponse } from "@/contracts/game/api/data"
import { ApiErrorCode } from "@/contracts/game/api/data"
import { ApiRouteError } from "@/game/api/error/endpoint"
import { redisKeys } from "@/game/api/redis/redisKeys"
import { executeGameScript } from "@/game/api/redis/scripts/execute"
import { levelOneNextScript } from "@/game/api/redis/scripts/levelOneNext"
import { RedisClient } from "@/redis/api/client"
import { GameStatePublishService } from "@/game/api/services/gameStatePublish"
import { LEVEL_ONE_LYRICS } from "@/game/api/levelOne/levelOneCatalogue"
import { GAME_SCRIPT_RESULT } from "@/game/api/redis/scripts/resultCodes"

export interface LevelOneNextInput {
  gameId: string
  player: AuthorizedPlayerSession
  logger: Pick<ApiEndpointLogger, "warn">
}

export class LevelOneNextService {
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

  async execute(input: LevelOneNextInput): Promise<LevelOneNextResponse> {
    const result = await executeGameScript(
      this.client,
      levelOneNextScript,
      this.getKeys(input),
      this.getArguments(input)
    )
    await this.publishResult(input, result)
    this.throwIfExpired(result)
    return this.parseResponse(result)
  }

  private getKeys(input: LevelOneNextInput) {
    return [
      redisKeys.game(input.gameId),
      redisKeys.gamePlayer(input.gameId, input.player.playerId),
      redisKeys.players(input.gameId),
      redisKeys.teams(input.gameId),
      redisKeys.levelOne(input.gameId),
    ]
  }

  private getArguments(input: LevelOneNextInput) {
    const catalogueArgs = LEVEL_ONE_LYRICS.flatMap((lyric) => [
      lyric.id,
      lyric.title,
      lyric.prompt,
    ])
    return [input.player.playerId, ...catalogueArgs]
  }

  private async publishResult(
    input: LevelOneNextInput,
    result: Array<string | number>
  ) {
    await this.publishState.execute({
      gameId: input.gameId,
      logger: input.logger,
      result,
    })
  }

  private throwIfExpired(result: Array<string | number>) {
    if (result[0] === "ROUND_EXPIRED") {
      throw new ApiRouteError(ApiErrorCode.ROUND_EXPIRED, 410)
    }
  }

  private parseResponse(result: Array<string | number>): LevelOneNextResponse {
    const values =
      result[0] === GAME_SCRIPT_RESULT.NO_OP ? result.slice(1) : result
    return {
      activeLyric: {
        id: String(values[0]),
        title: String(values[1]),
        prompt: String(values[2]),
        drawnAt: String(values[3]),
      },
    }
  }
}
