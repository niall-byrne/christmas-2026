import "server-only"
import type { GameApiRedisClient } from "@/game/api/redis/client"
import type {
  TeamScoreUpdateRequest,
  TeamScoreUpdateResponse,
} from "@/contracts/game/api/data"
import type { ApiEndpointLogger } from "@/contracts/game/api/logger"
import type { GameApiService } from "@/contracts/game/api"
import { GameScriptContractErrorCode } from "@/contracts/game/api/data/gameScript"
import { GameScriptContractError } from "@/game/api/redis/scripts/errors/gameScriptContract"
import { redisKeys } from "@/game/api/redis/redisKeys"
import { executeGameScript } from "@/game/api/redis/scripts/execute"
import { GAME_SCRIPT_RESULT } from "@/game/api/redis/scripts/resultCodes"
import { teamScoreUpdateScript } from "@/game/api/redis/scripts/teamScoreUpdate"
import { RedisClient } from "@/redis/api/client"
import { GameStatePublishService } from "@/game/api/services/gameStatePublish"

export interface TeamScoreUpdateInput extends TeamScoreUpdateRequest {
  gameId: string
  teamId: string
  logger: Pick<ApiEndpointLogger, "warn">
}

export type TeamScoreUpdateOutput = TeamScoreUpdateResponse

export class TeamScoreUpdateService implements GameApiService<
  TeamScoreUpdateInput,
  TeamScoreUpdateOutput
> {
  constructor(
    private readonly client: Pick<
      GameApiRedisClient,
      "eval"
    > = RedisClient.getClient(),
    private readonly publishState = new GameStatePublishService()
  ) {}

  async execute({
    gameId,
    teamId,
    delta,
    logger,
  }: TeamScoreUpdateInput): Promise<TeamScoreUpdateOutput> {
    const result = await executeGameScript(
      this.client,
      teamScoreUpdateScript,
      [redisKeys.game(gameId), redisKeys.team(gameId, teamId)],
      [String(delta)]
    )
    const score = result[0] === GAME_SCRIPT_RESULT.NO_OP ? result[1] : result[0]
    if (
      (typeof score !== "number" && typeof score !== "string") ||
      !Number.isSafeInteger(Number(score))
    ) {
      throw new GameScriptContractError(GameScriptContractErrorCode.TEAM_SCORE)
    }

    await this.publishState.execute({ gameId, logger, result })
    return { teamId, score: Number(score) }
  }
}
