import "server-only"
import type { ApiEndpointLogger } from "@/contracts/game/api/logger"
import type { AuthorizedPlayerSession } from "@/contracts/game/api/auth"
import type {
  LevelTwoPlanterActionResponse,
  LevelTwoPlanterActionRequest,
} from "@/contracts/game/api/data"
import { ApiErrorCode } from "@/contracts/game/api/data/error"
import { ApiRouteError } from "@/game/api/error/endpoint"
import { redisKeys } from "@/game/api/redis/redisKeys"
import {
  executeGameScript,
  LEVEL_TWO_SCRIPT_ERROR_STATUSES,
} from "@/game/api/redis/scripts/execute"
import { levelTwoPlanterScript } from "@/game/api/redis/scripts/levelTwoPlanter"
import { RedisClient } from "@/redis/api/client"
import type { GameApiRedisClient } from "@/game/api/redis/client"
import { GameStatePublishService } from "@/game/api/services/gameStatePublish"

export interface LevelTwoPlanterInput {
  gameId: string
  player: AuthorizedPlayerSession
  body: LevelTwoPlanterActionRequest
  logger: Pick<ApiEndpointLogger, "warn">
}

export class LevelTwoPlanterService {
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
    input: LevelTwoPlanterInput
  ): Promise<LevelTwoPlanterActionResponse> {
    const positionX =
      "positionX" in input.body ? input.body.positionX : undefined
    const dogPositionX =
      "dogPositionX" in input.body ? input.body.dogPositionX : undefined
    const result = await executeGameScript(
      this.client,
      levelTwoPlanterScript,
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
        positionX === undefined ? "" : String(positionX),
        dogPositionX === undefined ? "" : String(dogPositionX),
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

  private parse(result: Array<string | number>): LevelTwoPlanterActionResponse {
    const tree = JSON.parse(
      String(result[3] ?? "{}")
    ) as LevelTwoPlanterActionResponse["tree"]
    const dog = JSON.parse(
      String(result[4] ?? "{}")
    ) as LevelTwoPlanterActionResponse["dog"]
    const hungOrnaments = JSON.parse(
      String(result[6] ?? "[]")
    ) as LevelTwoPlanterActionResponse["hungOrnaments"]
    const activeDrops = JSON.parse(
      String(result[7] ?? "[]")
    ) as LevelTwoPlanterActionResponse["activeDrops"]
    return {
      action: String(result[0]) as LevelTwoPlanterActionResponse["action"],
      acceptedPositionX: Number(result[1] ?? 0),
      acceptedDogPositionX: Number(result[2] ?? 0),
      tree,
      dog,
      levelTwoPoints: Number(result[5] ?? 0),
      hungOrnaments,
      activeDrops,
      remainingExpensiveOrnaments: Number(result[8] ?? 0),
    }
  }
}
