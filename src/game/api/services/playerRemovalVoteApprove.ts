import "server-only"
import type { GameApiRedisClient } from "@/game/api/redis/client"
import type { AuthorizedPlayerSession } from "@/contracts/game/api/auth"
import type { ApiEndpointLogger } from "@/contracts/game/api/logger"
import type { GameApiService } from "@/contracts/game/api"
import type { PlayerRemovalVoteApproveResponse } from "@/contracts/game/api/data"
import { redisKeys } from "@/game/api/redis/redisKeys"
import { playerRemovalVoteApproveScript } from "@/game/api/redis/scripts/playerRemovalVote"
import { executeGameScript } from "@/game/api/redis/scripts/execute"
import { GAME_SCRIPT_RESULT } from "@/game/api/redis/scripts/resultCodes"
import { RedisClient } from "@/redis/api/client"
import { GameStatePublishService } from "@/game/api/services/gameStatePublish"

export interface PlayerRemovalVoteApproveInput {
  gameId: string
  targetPlayerId: string
  caller: AuthorizedPlayerSession
  logger: Pick<ApiEndpointLogger, "warn">
}

export type PlayerRemovalVoteApproveOutput = PlayerRemovalVoteApproveResponse

export class PlayerRemovalVoteApproveService implements GameApiService<
  PlayerRemovalVoteApproveInput,
  PlayerRemovalVoteApproveOutput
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
    targetPlayerId,
    caller,
    logger,
  }: PlayerRemovalVoteApproveInput): Promise<PlayerRemovalVoteApproveOutput> {
    const result = await executeGameScript(
      this.client,
      playerRemovalVoteApproveScript,
      [
        redisKeys.game(gameId),
        redisKeys.players(gameId),
        redisKeys.playerNames(gameId),
        redisKeys.gamePlayer(gameId, targetPlayerId),
        redisKeys.removePlayerVote(gameId, targetPlayerId),
        redisKeys.removePlayerVoteApprovals(gameId, targetPlayerId),
      ],
      [caller.playerId, targetPlayerId]
    )

    const completed = result[0] !== GAME_SCRIPT_RESULT.NO_OP
    const offset = completed ? 0 : 1
    const approvals = Number(result[offset] ?? 0)
    const requiredApprovals = Number(result[offset + 1] ?? 0)
    const removed = completed && result[offset + 2] === "1"
    if (completed) {
      await this.publishState.execute({ gameId, logger, result })
    }

    return {
      targetPlayerId,
      approvals,
      requiredApprovals,
      pending: !removed,
      removed,
      approved: !removed,
    }
  }
}
