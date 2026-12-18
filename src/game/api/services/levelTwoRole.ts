import "server-only"
import type { ApiEndpointLogger } from "@/contracts/game/api/logger"
import type { AuthorizedPlayerSession } from "@/contracts/game/api/auth"
import type {
  LevelTwoLifecycleResponse,
  LevelTwoRole,
} from "@/contracts/game/api/data"
import { ApiErrorCode } from "@/contracts/game/api/data/error"
import { ApiRouteError } from "@/game/api/error/endpoint"
import { redisKeys } from "@/game/api/redis/redisKeys"
import {
  executeGameScript,
  LEVEL_TWO_SCRIPT_ERROR_STATUSES,
} from "@/game/api/redis/scripts/execute"
import { levelTwoSelectRoleScript } from "@/game/api/redis/scripts/levelTwoSelectRole"
import { RedisClient } from "@/redis/api/client"
import type { GameApiRedisClient } from "@/game/api/redis/client"
import { GameStatePublishService } from "@/game/api/services/gameStatePublish"

export interface LevelTwoRoleInput {
  gameId: string
  player: AuthorizedPlayerSession
  role?: LevelTwoRole
  selected: boolean
  logger: Pick<ApiEndpointLogger, "warn">
}

export class LevelTwoRoleService {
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

  async execute(input: LevelTwoRoleInput): Promise<LevelTwoLifecycleResponse> {
    const result = await executeGameScript(
      this.client,
      levelTwoSelectRoleScript,
      [
        redisKeys.game(input.gameId),
        redisKeys.gamePlayer(input.gameId, input.player.playerId),
        redisKeys.players(input.gameId),
        redisKeys.teams(input.gameId),
        redisKeys.levelTwo(input.gameId),
      ],
      [
        input.player.playerId,
        input.selected ? "post" : "delete",
        input.role ?? "",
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
    if (result[0] === "ROUND_INACTIVE") {
      throw new ApiRouteError(ApiErrorCode.ROUND_INACTIVE, 410)
    }
    return this.parse(result)
  }

  private parse(result: Array<string | number>): LevelTwoLifecycleResponse {
    const offset = result[0] === "NO_OP" ? 1 : 0
    const readiness = this.parseReadiness(String(result[offset + 4] ?? "[]"))
    const teamsById = this.parseTeams(String(result[offset + 5] ?? "{}"))
    return {
      roundStatus: String(
        result[offset] ?? "level_instructions"
      ) as LevelTwoLifecycleResponse["roundStatus"],
      roundStartedAt: result[offset + 1] ? String(result[offset + 1]) : null,
      roundEndsAt: result[offset + 2] ? String(result[offset + 2]) : null,
      readinessByPlayerId: readiness,
      teamsById,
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

  private parseTeams(raw: string): LevelTwoLifecycleResponse["teamsById"] {
    const parsed = JSON.parse(raw) as unknown
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed))
      return {}
    const teams = parsed as Record<string, unknown>
    for (const team of Object.values(teams)) {
      if (!team || typeof team !== "object") continue
      const record = team as Record<string, unknown>
      for (const field of [
        "planterPlayerId",
        "decoratorPlayerId",
        "lastDropAt",
      ] as const) {
        if (record[field] === "" || record[field] === null) record[field] = null
      }
      const tree = record.tree as Record<string, unknown> | undefined
      if (tree) {
        for (const field of [
          "plantReadyAt",
          "stationarySince",
          "tackledUntil",
          "lastMovedAt",
          "lastUpdatedAt",
        ] as const) {
          if (tree[field] === "" || tree[field] === null) tree[field] = null
        }
      }
      const dog = record.dog as Record<string, unknown> | undefined
      if (dog) {
        for (const field of ["spawnedAt", "lastUpdatedAt"] as const) {
          if (dog[field] === "" || dog[field] === null) dog[field] = null
        }
      }
    }
    return teams as LevelTwoLifecycleResponse["teamsById"]
  }
}
