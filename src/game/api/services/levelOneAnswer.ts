import "server-only"
import type { GameApiRedisClient } from "@/game/api/redis/client"
import type { AuthorizedPlayerSession } from "@/contracts/game/api/auth"
import type { ApiEndpointLogger } from "@/contracts/game/api/logger"
import type { LevelOneAnswerResponse } from "@/contracts/game/api/data"
import { ApiErrorCode } from "@/contracts/game/api/data"
import { ApiRouteError } from "@/game/api/error/endpoint"
import { redisKeys } from "@/game/api/redis/redisKeys"
import { executeGameScript } from "@/game/api/redis/scripts/execute"
import { levelOneAnswerScript } from "@/game/api/redis/scripts/levelOneAnswer"
import { RedisClient } from "@/redis/api/client"
import { GameStatePublishService } from "@/game/api/services/gameStatePublish"
import {
  LEVEL_ONE_LYRICS,
  normalizeLevelOneAnswer,
} from "@/game/api/levelOne/levelOneCatalogue"

export interface LevelOneAnswerInput {
  gameId: string
  player: AuthorizedPlayerSession
  answer: string
  logger: Pick<ApiEndpointLogger, "warn">
}

export class LevelOneAnswerService {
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

  async execute(input: LevelOneAnswerInput): Promise<LevelOneAnswerResponse> {
    const submitted = normalizeLevelOneAnswer(input.answer)
    this.validateSubmission(submitted)

    const result = await executeGameScript(
      this.client,
      levelOneAnswerScript,
      this.getKeys(input),
      this.getArguments(input, submitted)
    )
    await this.publishResult(input, result)
    this.throwIfExpired(result)

    return this.parseResponse(result)
  }

  private validateSubmission(submitted: { spaced: string; compact: string }) {
    if (!submitted.spaced && !submitted.compact) {
      throw new ApiRouteError(ApiErrorCode.INVALID_REQUEST, 400)
    }
  }

  private getKeys(input: LevelOneAnswerInput) {
    return [
      redisKeys.game(input.gameId),
      redisKeys.gamePlayer(input.gameId, input.player.playerId),
      redisKeys.players(input.gameId),
      redisKeys.teams(input.gameId),
      redisKeys.levelOne(input.gameId),
    ]
  }

  private getArguments(
    input: LevelOneAnswerInput,
    submitted: { spaced: string; compact: string }
  ) {
    const acceptedArgs = LEVEL_ONE_LYRICS.flatMap((lyric) =>
      lyric.answers.flatMap((answer) => {
        const normalized = normalizeLevelOneAnswer(answer)
        return [lyric.id, normalized.spaced, normalized.compact]
      })
    )
    return [
      input.player.playerId,
      submitted.spaced,
      submitted.compact,
      ...acceptedArgs,
    ]
  }

  private async publishResult(
    input: LevelOneAnswerInput,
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

  private parseResponse(
    result: Array<string | number>
  ): LevelOneAnswerResponse {
    const correct = result[0] === "1"
    return {
      correct,
      award: correct ? Number(result[1] ?? 0) : 0,
      teamScore: Number(result[result[0] === "NO_OP" ? 3 : 2] ?? 0),
      tier: correct ? String(result[3] ?? "neutral") : null,
    }
  }
}
