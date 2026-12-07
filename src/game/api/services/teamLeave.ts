import "server-only"
import type { GameApiRedisClient } from "@/game/api/redis/client"
import type { AuthorizedPlayerSession } from "@/contracts/game/api/auth"
import type { GameApiService } from "@/contracts/game/api"
import type { ApiEndpointLogger } from "@/contracts/game/api/logger"
import { GameScriptContractErrorCode } from "@/contracts/game/api/data/gameScript"
import { GameScriptContractError } from "@/game/api/redis/scripts/errors/gameScriptContract"
import { redisKeys } from "@/game/api/redis/redisKeys"
import { teamLeaveScript } from "@/game/api/redis/scripts/teamLeave"
import { executeGameScript } from "@/game/api/redis/scripts/execute"
import { RedisClient } from "@/redis/api/client"
import { GameStatePublishService } from "@/game/api/services/gameStatePublish"
import { PlayerStateResultService } from "@/game/api/services/playerStateResult"
import { teamNormalizedName } from "@/game/api/redis/lookups/teams"

export interface TeamLeaveInput {
  gameId: string
  teamId: string
  player: AuthorizedPlayerSession
  logger: Pick<ApiEndpointLogger, "warn">
}

export interface TeamLeaveOutput {
  playerId: string
  name: string
  teamId: string | null
  ready: boolean
}

export class TeamLeaveService implements GameApiService<
  TeamLeaveInput,
  TeamLeaveOutput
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
  }: TeamLeaveInput): Promise<TeamLeaveOutput> {
    const teamKey = redisKeys.team(gameId, teamId)
    const teamName = await teamNormalizedName(this.client, teamKey)

    const result = await executeGameScript(
      this.client,
      teamLeaveScript,
      [
        redisKeys.game(gameId),
        redisKeys.team(gameId, teamId),
        redisKeys.teamPlayers(gameId, teamId),
        redisKeys.gamePlayer(gameId, player.playerId),
        redisKeys.teams(gameId),
        redisKeys.teamNames(gameId),
        redisKeys.teamColors(gameId),
      ],
      [player.playerId, teamId, teamName]
    )
    await this.publishState.execute({ gameId, logger, result })

    const { offset, name, ready } =
      await new PlayerStateResultService().execute({
        result,
        readyOffset: 2,
      })
    const currentTeamId = result[offset + 1]
    if (typeof currentTeamId !== "string") {
      throw new GameScriptContractError(
        GameScriptContractErrorCode.PLAYER_STATE
      )
    }

    return {
      playerId: player.playerId,
      name,
      teamId: currentTeamId || null,
      ready,
    }
  }
}
