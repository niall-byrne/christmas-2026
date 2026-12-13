import "server-only"
import type { GameApiRedisClient } from "@/game/api/redis/client"
import type { AuthorizedPlayerSession } from "@/contracts/game/api/auth"
import type { ApiEndpointLogger } from "@/contracts/game/api/logger"
import type { LevelOnePassResponse } from "@/contracts/game/api/data"
import { ApiErrorCode } from "@/contracts/game/api/data"
import { ApiRouteError } from "@/game/api/error/endpoint"
import { redisKeys } from "@/game/api/redis/redisKeys"
import { executeGameScript } from "@/game/api/redis/scripts/execute"
import { levelOnePassScript } from "@/game/api/redis/scripts/levelOnePass"
import { RedisClient } from "@/redis/api/client"
import { GameStatePublishService } from "@/game/api/services/gameStatePublish"

export interface LevelOnePassInput {
  gameId: string
  player: AuthorizedPlayerSession
  logger: Pick<ApiEndpointLogger, "warn">
}

export class LevelOnePassService {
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

  async execute(input: LevelOnePassInput): Promise<LevelOnePassResponse> {
    const result = await executeGameScript(
      this.client,
      levelOnePassScript,
      this.getKeys(input),
      this.getArguments(input)
    )
    await this.publishResult(input, result)
    this.throwIfExpired(result)
    return this.parseResponse(result)
  }

  private getKeys(input: LevelOnePassInput) {
    return [
      redisKeys.game(input.gameId),
      redisKeys.gamePlayer(input.gameId, input.player.playerId),
      redisKeys.players(input.gameId),
      redisKeys.teams(input.gameId),
      redisKeys.levelOne(input.gameId),
    ]
  }

  private getArguments(input: LevelOnePassInput) {
    return [input.player.playerId]
  }

  private async publishResult(
    input: LevelOnePassInput,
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

  private parseResponse(result: Array<string | number>): LevelOnePassResponse {
    return {
      activeLyric: null,
      queuedForPlayerId: result[0] ? String(result[0]) : null,
      droppedDuplicate: result[1] === "1",
    }
  }
}
