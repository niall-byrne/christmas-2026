import "server-only"
import type { GameApiRedisClient } from "@/game/api/redis/client"
import type { ApiEndpointLogger } from "@/contracts/game/api/logger"
import type { GameApiService } from "@/contracts/game/api"
import { GameScriptContractErrorCode } from "@/contracts/game/api/data/gameScript"
import { GameScriptContractError } from "@/game/api/redis/scripts/errors/gameScriptContract"
import { gameIds } from "@/game/api/services/ids"
import { createTeamScript } from "@/game/api/redis/scripts/createTeam"
import { executeGameScript } from "@/game/api/redis/scripts/execute"
import { redisKeys } from "@/game/api/redis/redisKeys"
import { redisLookupKey } from "@/game/api/redis/redisLookupKey"
import { RedisClient } from "@/redis/api/client"
import { GameStatePublishService } from "@/game/api/services/gameStatePublish"

export interface TeamCreateInput {
  gameId: string
  name: string
  color: string
  logger: Pick<ApiEndpointLogger, "warn">
}

export interface TeamCreateOutput {
  teamId: string
  name: string
  color: string
  score: 0
}

export class TeamCreateService implements GameApiService<
  TeamCreateInput,
  TeamCreateOutput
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
    name,
    color,
    logger,
  }: TeamCreateInput): Promise<TeamCreateOutput> {
    const normalizedName = redisLookupKey(name)
    const normalizedColor = color.toLowerCase()
    const teamId = gameIds.createEntityId()
    const result = await executeGameScript(
      this.client,
      createTeamScript,
      [
        redisKeys.game(gameId),
        redisKeys.teams(gameId),
        redisKeys.teamNames(gameId),
        redisKeys.teamColors(gameId),
        redisKeys.team(gameId, teamId),
      ],
      [normalizedName, normalizedColor, teamId, name, normalizedColor, "0"]
    )
    if (result[0] !== teamId) {
      throw new GameScriptContractError(
        GameScriptContractErrorCode.CREATE_TEAM_ID
      )
    }

    await this.publishState.execute({ gameId, logger })
    return { teamId, name, color: normalizedColor, score: 0 }
  }
}
