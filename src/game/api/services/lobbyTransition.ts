import "server-only"
import type Redis from "ioredis"
import type { AuthorizedPlayerSession } from "@/contracts/game/api/auth"
import type { GameApiService, GameApiServiceInput } from "@/contracts/game/api"
import { ApiErrorCode } from "@/contracts/game/api/data"
import { Authorization } from "@/game/api/auth"
import { AuthorizationError } from "@/game/api/error/auth"
import { ApiRouteError } from "@/game/api/error/endpoint"
import { redisKeys } from "@/game/api/redis/redisKeys"
import { executeGameScript } from "@/game/api/redis/scripts/execute"
import { startLobbyGameScript } from "@/game/api/redis/scripts/startLobbyGame"

export interface LobbyTransitionOutput {
  identity: AuthorizedPlayerSession
  result: Array<string | number>
}

export class LobbyTransitionService implements GameApiService<LobbyTransitionOutput> {
  constructor(private readonly client: Redis) {}

  async execute(input: GameApiServiceInput): Promise<LobbyTransitionOutput> {
    const { gameId, request, expectedRevision } = input
    if (
      expectedRevision === undefined ||
      !Number.isSafeInteger(expectedRevision) ||
      expectedRevision < 1
    ) {
      throw new ApiRouteError(ApiErrorCode.INVALID_EXPECTED_REVISION, 400)
    }
    const identity = await this.authorizePlayer(request, gameId)
    const result = await executeGameScript(
      this.client,
      startLobbyGameScript,
      [
        redisKeys.game(gameId),
        redisKeys.teams(gameId),
        redisKeys.players(gameId),
      ],
      [
        String(expectedRevision),
        redisKeys.teamPrefix(gameId),
        redisKeys.teamPlayersSuffix,
      ]
    )

    return { identity, result }
  }

  private async authorizePlayer(request: Request, gameId: string) {
    let identity
    try {
      identity = Authorization.authorizePlayerRequest(request, gameId)
    } catch (error) {
      if (error instanceof AuthorizationError) {
        throw new ApiRouteError(ApiErrorCode.UNAUTHORIZED, 401)
      }
      throw error
    }

    const [playerExists, playerIsClaimed] = await Promise.all([
      this.client.exists(redisKeys.gamePlayer(gameId, identity.playerId)),
      this.client.sismember(redisKeys.players(gameId), identity.playerId),
    ])
    if (playerExists !== 1 || playerIsClaimed !== 1) {
      throw new ApiRouteError(ApiErrorCode.UNAUTHORIZED, 401)
    }
    return identity
  }
}
