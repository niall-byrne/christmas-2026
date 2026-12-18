import "server-only"
import type { ApiEndpointLogger } from "@/contracts/game/api/logger"
import type { AuthorizedPlayerSession } from "@/contracts/game/api/auth"
import type {
  LevelTwoDecoratorActionRequest,
  LevelTwoDecoratorActionResponse,
} from "@/contracts/game/api/data"
import { ApiErrorCode } from "@/contracts/game/api/data/error"
import { ApiRouteError } from "@/game/api/error/endpoint"
import { redisKeys } from "@/game/api/redis/redisKeys"
import {
  executeGameScript,
  LEVEL_TWO_SCRIPT_ERROR_STATUSES,
} from "@/game/api/redis/scripts/execute"
import { levelTwoDecoratorScript } from "@/game/api/redis/scripts/levelTwoDecorator"
import { RedisClient } from "@/redis/api/client"
import type { GameApiRedisClient } from "@/game/api/redis/client"
import { GameStatePublishService } from "@/game/api/services/gameStatePublish"

export interface LevelTwoDecoratorInput {
  gameId: string
  player: AuthorizedPlayerSession
  body: LevelTwoDecoratorActionRequest
  logger: Pick<ApiEndpointLogger, "warn">
}

export class LevelTwoDecoratorService {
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

  async execute(
    input: LevelTwoDecoratorInput
  ): Promise<LevelTwoDecoratorActionResponse> {
    const kind = input.body.action === "drop" ? input.body.kind : ""
    const targetOrDropId =
      input.body.action === "drop"
        ? input.body.targetX === undefined
          ? ""
          : String(input.body.targetX)
        : input.body.dropId
    const landedAtX =
      input.body.action === "land" ? input.body.landedAtX : undefined
    const result = await executeGameScript(
      this.client,
      levelTwoDecoratorScript,
      [
        redisKeys.game(input.gameId),
        redisKeys.gamePlayer(input.gameId, input.player.playerId),
        redisKeys.players(input.gameId),
        redisKeys.teams(input.gameId),
        redisKeys.levelTwo(input.gameId),
      ],
      [
        input.player.playerId,
        input.body.action,
        kind,
        targetOrDropId,
        landedAtX === undefined ? "" : String(landedAtX),
      ],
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
    return this.parse(result)
  }

  private parse(
    result: Array<string | number>
  ): LevelTwoDecoratorActionResponse {
    const action = String(
      result[0]
    ) as LevelTwoDecoratorActionResponse["action"]
    const activeDrops = JSON.parse(
      String(result[1] ?? "[]")
    ) as LevelTwoDecoratorActionResponse["activeDrops"]
    if (action === "land") {
      return {
        action,
        activeDrops,
        landed: result[2] === "1",
        award: Number(result[3] ?? 0),
        levelTwoPoints: Number(result[4] ?? 0),
        teamScore: Number(result[5] ?? 0),
      }
    }
    return {
      action,
      activeDrops,
      levelTwoPoints: Number(result[2] ?? 0),
      teamScore: Number(result[3] ?? 0),
    }
  }
}
