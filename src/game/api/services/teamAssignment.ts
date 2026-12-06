import "server-only"
import type { GameApiRedisClient } from "@/game/api/redis/client"
import type { AuthorizedPlayerSession } from "@/contracts/game/api/auth"
import type { GameApiService } from "@/contracts/game/api"
import type { ApiEndpointLogger } from "@/contracts/game/api/logger"
import { redisKeys } from "@/game/api/redis/redisKeys"
import { teamAssignmentScript } from "@/game/api/redis/scripts/teamAssignment"
import { executeGameScript } from "@/game/api/redis/scripts/execute"
import { RedisClient } from "@/redis/api/client"
import { GameStatePublishService } from "@/game/api/services/gameStatePublish"
import { PlayerStateResultService } from "@/game/api/services/playerStateResult"

export interface TeamAssignmentInput {
  gameId: string
  teamId: string
  player: AuthorizedPlayerSession
  logger: Pick<ApiEndpointLogger, "warn">
}

export interface TeamAssignmentOutput {
  playerId: string
  name: string
  teamId: string
  ready: boolean
}

export class TeamAssignmentService implements GameApiService<
  TeamAssignmentInput,
  TeamAssignmentOutput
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
    player,
    logger,
  }: TeamAssignmentInput): Promise<TeamAssignmentOutput> {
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
      ],
      [player.playerId, teamId]
    )
    await this.publishState.execute({ gameId, logger, result })

    const { name, ready } = await new PlayerStateResultService().execute({
      result,
      readyOffset: 1,
    })
    return { playerId: player.playerId, name, teamId, ready }
  }
}
