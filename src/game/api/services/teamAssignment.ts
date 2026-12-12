import "server-only"
import type { GameApiRedisClient } from "@/game/api/redis/client"
import type { AuthorizedPlayerSession } from "@/contracts/game/api/auth"
import type { TeamAssignmentResponse } from "@/contracts/game/api/data"
import type { GameApiService } from "@/contracts/game/api"
import type { ApiEndpointLogger } from "@/contracts/game/api/logger"
import { redisKeys } from "@/game/api/redis/redisKeys"
import { teamAssignmentScript } from "@/game/api/redis/scripts/teamAssignment"
import { executeGameScript } from "@/game/api/redis/scripts/execute"
import { RedisClient } from "@/redis/api/client"
import { GameStatePublishService } from "@/game/api/services/gameStatePublish"
import { PlayerStateResultService } from "@/game/api/services/playerStateResult"
import { teamNormalizedName } from "@/game/api/redis/lookups/teams"

export interface TeamAssignmentInput {
  gameId: string
  teamId: string
  player: AuthorizedPlayerSession
  logger: Pick<ApiEndpointLogger, "warn">
}

export type TeamAssignmentOutput = TeamAssignmentResponse

export class TeamAssignmentService implements GameApiService<
  TeamAssignmentInput,
  TeamAssignmentOutput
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
    player,
    logger,
  }: TeamAssignmentInput): Promise<TeamAssignmentOutput> {
    const playerKey = redisKeys.gamePlayer(gameId, player.playerId)
    const currentTeamId = await this.client.hget(playerKey, "team_id")
    let currentTeamNormalizedName = ""
    if (currentTeamId) {
      currentTeamNormalizedName = await teamNormalizedName(
        this.client,
        redisKeys.team(gameId, currentTeamId)
      )
    }

    const result = await executeGameScript(
      this.client,
      teamAssignmentScript,
      [
        redisKeys.game(gameId),
        redisKeys.team(gameId, teamId),
        redisKeys.teamPlayers(gameId, teamId),
        redisKeys.gamePlayer(gameId, player.playerId),
        redisKeys.players(gameId),
        redisKeys.teams(gameId),
        redisKeys.teamNames(gameId),
        redisKeys.teamColors(gameId),
      ],
      [player.playerId, teamId, currentTeamId ?? "", currentTeamNormalizedName]
    )
    await this.publishState.execute({ gameId, logger, result })

    const { name, ready } = await new PlayerStateResultService().execute({
      result,
      readyOffset: 1,
    })
    return { playerId: player.playerId, name, teamId, ready }
  }
}
