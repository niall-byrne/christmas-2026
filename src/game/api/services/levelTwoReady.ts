import "server-only"
import type { ApiEndpointLogger } from "@/contracts/game/api/logger"
import type { AuthorizedPlayerSession } from "@/contracts/game/api/auth"
import type { LevelTwoReadyResponse } from "@/contracts/game/api/data"
import { ApiErrorCode } from "@/contracts/game/api/data/error"
import { ApiRouteError } from "@/game/api/error/endpoint"
import { redisKeys } from "@/game/api/redis/redisKeys"
import {
  executeGameScript,
  LEVEL_TWO_SCRIPT_ERROR_STATUSES,
} from "@/game/api/redis/scripts/execute"
import { levelTwoSetReadyScript } from "@/game/api/redis/scripts/levelTwoSetReady"
import { RedisClient } from "@/redis/api/client"
import type { GameApiRedisClient } from "@/game/api/redis/client"
import { GameStatePublishService } from "@/game/api/services/gameStatePublish"

export interface LevelTwoReadyInput {
  gameId: string
  player: AuthorizedPlayerSession
  ready: boolean
  logger: Pick<ApiEndpointLogger, "warn">
}

export class LevelTwoReadyService {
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

  async execute(input: LevelTwoReadyInput): Promise<LevelTwoReadyResponse> {
    const result = await executeGameScript(
      this.client,
      levelTwoSetReadyScript,
      [
        redisKeys.game(input.gameId),
        redisKeys.gamePlayer(input.gameId, input.player.playerId),
        redisKeys.players(input.gameId),
        redisKeys.teams(input.gameId),
        redisKeys.levelTwo(input.gameId),
        redisKeys.levelTwoReady(input.gameId),
      ],
      [input.player.playerId, input.ready ? "1" : "0"],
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
    if (result[0] === ApiErrorCode.ROUND_INACTIVE) {
      throw new ApiRouteError(ApiErrorCode.ROUND_INACTIVE, 410)
    }
    return this.parse(input.player.playerId, result)
  }

  private parse(
    playerId: string,
    result: Array<string | number>
  ): LevelTwoReadyResponse {
    const offset = result[0] === "NO_OP" ? 1 : 0
    const readiness = this.parseReadiness(String(result[offset + 4] ?? "[]"))
    const teamsById = this.parseTeams(String(result[offset + 5] ?? "{}"))
    return {
      roundStatus: String(
        result[offset] ?? "level_instructions"
      ) as LevelTwoReadyResponse["roundStatus"],
      roundStartedAt: result[offset + 1] ? String(result[offset + 1]) : null,
      roundEndsAt: result[offset + 2] ? String(result[offset + 2]) : null,
      readinessByPlayerId: readiness,
      teamsById,
      ready: readiness[playerId] ?? false,
    }
  }

  private parseReadiness(raw: string): Record<string, boolean> {
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return {}
    const readiness: Record<string, boolean> = {}
    for (const entry of parsed) {
      if (typeof entry !== "string") continue
      const [playerId, value] = entry.split("=")
      if (playerId) readiness[playerId] = value === "1"
    }
    return readiness
  }

  private parseTeams(raw: string): LevelTwoReadyResponse["teamsById"] {
    const parsed = JSON.parse(raw) as unknown
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed))
      return {}
    return parsed as LevelTwoReadyResponse["teamsById"]
  }
}
