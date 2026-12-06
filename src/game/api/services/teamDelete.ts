import "server-only"
import type { GameApiRedisClient } from "@/game/api/redis/client"
import type { ApiEndpointLogger } from "@/contracts/game/api/logger"
import type { GameApiService } from "@/contracts/game/api"
import { deleteTeamScript } from "@/game/api/redis/scripts/deleteTeam"
import { executeGameScript } from "@/game/api/redis/scripts/execute"
import { redisKeys } from "@/game/api/redis/redisKeys"
import { redisLookupKey } from "@/game/api/redis/redisLookupKey"
import { RedisClient } from "@/redis/api/client"
import { GameStatePublishService } from "@/game/api/services/gameStatePublish"

export interface TeamDeleteInput {
  gameId: string
  teamId: string
  logger: Pick<ApiEndpointLogger, "warn">
}

export interface TeamDeleteOutput {
  teamId: string
  message: "Team deleted"
}

export class TeamDeleteService implements GameApiService<
  TeamDeleteInput,
  TeamDeleteOutput
> {
  constructor(
    private readonly client: Pick<
      GameApiRedisClient,
      "eval" | "hget"
    > = RedisClient.getClient(),
    private readonly publishState = new GameStatePublishService()
  ) {}

  async execute({
    gameId,
    teamId,
    logger,
  }: TeamDeleteInput): Promise<TeamDeleteOutput> {
    const teamKey = redisKeys.team(gameId, teamId)
    const [teamName, teamColor] = await Promise.all([
      this.client.hget(teamKey, "name"),
      this.client.hget(teamKey, "color"),
    ])
    await executeGameScript(
      this.client,
      deleteTeamScript,
      [
        redisKeys.game(gameId),
        redisKeys.teams(gameId),
        redisKeys.teamNames(gameId),
        redisKeys.teamColors(gameId),
        teamKey,
        redisKeys.teamPlayers(gameId, teamId),
        redisKeys.playerNames(gameId),
      ],
      [redisLookupKey(teamName ?? ""), (teamColor ?? "").toLowerCase(), teamId]
    )

    await this.publishState.execute({ gameId, logger })
    return { teamId, message: "Team deleted" }
  }
}
