import "server-only"
import type { GameApiRedisClient } from "@/game/api/redis/client"
import type { AuthorizedPlayerSession } from "@/contracts/game/api/auth"
import type { GameApiService } from "@/contracts/game/api"
import { redisKeys } from "@/game/api/redis/redisKeys"
import { cancelRemovePlayerScript } from "@/game/api/redis/scripts/removePlayerVote"
import { executeGameScript } from "@/game/api/redis/scripts/execute"
import { RedisClient } from "@/redis/api/client"

export interface PlayerRemovalCancelInput {
  gameId: string
  targetPlayerId: string
  caller: AuthorizedPlayerSession
}

export interface PlayerRemovalCancelOutput {
  targetPlayerId: string
  pending: boolean
}

export class PlayerRemovalCancelService implements GameApiService<
  PlayerRemovalCancelInput,
  PlayerRemovalCancelOutput
> {
  constructor(
    private readonly client: Pick<
      GameApiRedisClient,
      "eval" | "exists"
    > = RedisClient.getClient()
  ) {}

  async execute({
    gameId,
    targetPlayerId,
    caller,
  }: PlayerRemovalCancelInput): Promise<PlayerRemovalCancelOutput> {
    const voteKey = redisKeys.removePlayerVote(gameId, targetPlayerId)
    await executeGameScript(
      this.client,
      cancelRemovePlayerScript,
      [
        redisKeys.game(gameId),
        voteKey,
        redisKeys.removePlayerVoteApprovals(gameId, targetPlayerId),
      ],
      [caller.playerId]
    )

    return {
      targetPlayerId,
      pending: (await this.client.exists(voteKey)) === 1,
    }
  }
}
