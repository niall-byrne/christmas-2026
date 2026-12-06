import "server-only"
import type { AuthorizedPlayerSession } from "@/contracts/game/api/auth"
import type { GameApiService } from "@/contracts/game/api"
import type { PlayerRemovalVoteStatusResponse } from "@/contracts/game/api/data"
import type { GameApiRedisClient } from "@/game/api/redis/client"
import { redisKeys } from "@/game/api/redis/redisKeys"
import { executeGameScript } from "@/game/api/redis/scripts/execute"
import { playerRemovalVoteStatusScript } from "@/game/api/redis/scripts/playerRemovalVote"
import { RedisClient } from "@/redis/api/client"

export interface PlayerRemovalVoteStatusInput {
  gameId: string
  targetPlayerId: string
  caller: AuthorizedPlayerSession
}

export type PlayerRemovalVoteStatusOutput = PlayerRemovalVoteStatusResponse

export class PlayerRemovalVoteStatusService implements GameApiService<
  PlayerRemovalVoteStatusInput,
  PlayerRemovalVoteStatusOutput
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
  }: PlayerRemovalVoteStatusInput): Promise<PlayerRemovalVoteStatusOutput> {
    const result = await executeGameScript(
      this.client,
      playerRemovalVoteStatusScript,
      [
        redisKeys.game(gameId),
        redisKeys.players(gameId),
        redisKeys.gamePlayer(gameId, caller.playerId),
        redisKeys.gamePlayer(gameId, targetPlayerId),
        redisKeys.removePlayerVote(gameId, targetPlayerId),
        redisKeys.removePlayerVoteApprovals(gameId, targetPlayerId),
      ],
      [caller.playerId, targetPlayerId]
    )

    if (result.length !== 2) {
      throw new Error("Redis removal-vote status returned invalid result")
    }
    const [pendingValue, approvedValue] = result
    if (
      (pendingValue !== "0" &&
        pendingValue !== "1" &&
        pendingValue !== 0 &&
        pendingValue !== 1) ||
      (approvedValue !== "0" &&
        approvedValue !== "1" &&
        approvedValue !== 0 &&
        approvedValue !== 1)
    ) {
      throw new Error("Redis removal-vote status returned invalid result")
    }

    const pending = pendingValue === "1" || pendingValue === 1
    const approved = approvedValue === "1" || approvedValue === 1
    if (approved && !pending) {
      throw new Error("Redis removal-vote status returned inconsistent result")
    }

    return { targetPlayerId, pending, approved }
  }
}
