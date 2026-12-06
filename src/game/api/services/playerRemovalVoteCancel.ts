import "server-only"
import type { GameApiRedisClient } from "@/game/api/redis/client"
import type { AuthorizedPlayerSession } from "@/contracts/game/api/auth"
import type { GameApiService } from "@/contracts/game/api"
import type { CancelRemovalVoteResponse } from "@/contracts/game/api/data"
import { redisKeys } from "@/game/api/redis/redisKeys"
import { cancelRemovePlayerScript } from "@/game/api/redis/scripts/playerRemovalVote"
import { executeGameScript } from "@/game/api/redis/scripts/execute"
import { RedisClient } from "@/redis/api/client"

export interface PlayerRemovalVoteCancelInput {
  gameId: string
  targetPlayerId: string
  caller: AuthorizedPlayerSession
}

export type PlayerRemovalVoteCancelOutput = CancelRemovalVoteResponse

export class PlayerRemovalVoteCancelService implements GameApiService<
  PlayerRemovalVoteCancelInput,
  PlayerRemovalVoteCancelOutput
> {
  constructor(
    private readonly client: Pick<
      GameApiRedisClient,
      "eval"
    > = RedisClient.getClient()
  ) {}

  async execute({
    gameId,
    targetPlayerId,
    caller,
  }: PlayerRemovalVoteCancelInput): Promise<PlayerRemovalVoteCancelOutput> {
    const result = await executeGameScript(
      this.client,
      cancelRemovePlayerScript,
      [
        redisKeys.game(gameId),
        redisKeys.removePlayerVote(gameId, targetPlayerId),
        redisKeys.removePlayerVoteApprovals(gameId, targetPlayerId),
      ],
      [caller.playerId, targetPlayerId]
    )

    if (result.length !== 2) {
      throw new Error("Redis removal-vote cancellation returned invalid result")
    }
    const pendingResult = result[1]
    if (
      pendingResult !== "0" &&
      pendingResult !== "1" &&
      pendingResult !== 0 &&
      pendingResult !== 1
    ) {
      throw new Error("Redis removal-vote cancellation returned invalid status")
    }

    return {
      targetPlayerId,
      pending: pendingResult === "1" || pendingResult === 1,
      approved: false,
    }
  }
}
