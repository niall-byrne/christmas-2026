import "server-only"
import type { GameApiRedisClient } from "@/game/api/redis/client"
import type { AuthorizedPlayerSession } from "@/contracts/game/api/auth"
import type { GameApiService } from "@/contracts/game/api"
import { ApiErrorCode } from "@/contracts/game/api/data"
import { Authorization } from "@/game/api/auth"
import { AuthorizationError } from "@/game/api/error/auth"
import { ApiRouteError } from "@/game/api/error/endpoint"
import { redisKeys } from "@/game/api/redis/redisKeys"
import { RedisClient } from "@/redis/api/client"

export interface PlayerIdentityInput {
  gameId: string
  requestHeaders: Headers
}

export interface PlayerIdentityOutput {
  identity: AuthorizedPlayerSession
  name: string
  teamId: string | null
}

export class PlayerIdentityService implements GameApiService<
  PlayerIdentityInput,
  PlayerIdentityOutput
> {
  constructor(
    private readonly client: Pick<
      GameApiRedisClient,
      "exists" | "sismember" | "hget"
    > = RedisClient.getClient()
  ) {}

  async execute({
    gameId,
    requestHeaders,
  }: PlayerIdentityInput): Promise<PlayerIdentityOutput> {
    if ((await this.client.exists(redisKeys.game(gameId))) !== 1) {
      throw new ApiRouteError(ApiErrorCode.GAME_NOT_FOUND, 404)
    }

    const identity = this.authorizePlayer(requestHeaders, gameId)
    const playerKey = redisKeys.gamePlayer(gameId, identity.playerId)
    const [playerExists, isClaimed, name, teamId] = await Promise.all([
      this.client.exists(playerKey),
      this.client.sismember(redisKeys.players(gameId), identity.playerId),
      this.client.hget(playerKey, "name"),
      this.client.hget(playerKey, "team_id"),
    ])

    if (playerExists !== 1 || isClaimed !== 1) {
      throw this.createRemovedIdentityError(gameId, identity)
    }
    if (!name) {
      throw new ApiRouteError(ApiErrorCode.INTERNAL_SERVER_ERROR, 500)
    }

    return {
      identity,
      name,
      teamId: await this.getCanonicalTeamId(gameId, identity, teamId || null),
    }
  }

  private authorizePlayer(requestHeaders: Headers, gameId: string) {
    try {
      return Authorization.authorizePlayerRequest(
        { headers: requestHeaders },
        gameId
      )
    } catch (error) {
      if (error instanceof AuthorizationError) {
        throw new ApiRouteError(ApiErrorCode.UNAUTHORIZED, 401)
      }
      throw error
    }
  }

  private async getCanonicalTeamId(
    gameId: string,
    identity: AuthorizedPlayerSession,
    teamId: string | null
  ): Promise<string | null> {
    if (!teamId) return null
    const isOnTeam = await this.client.sismember(
      redisKeys.teamPlayers(gameId, teamId),
      identity.playerId
    )
    return isOnTeam === 1 ? teamId : null
  }

  private createRemovedIdentityError(
    gameId: string,
    identity: AuthorizedPlayerSession
  ) {
    const expiredCookie = Authorization.playerResponseHeaderFactory(
      gameId,
      identity.playerId,
      { maxAgeSeconds: 0 }
    )
    return new ApiRouteError(ApiErrorCode.UNAUTHORIZED, 401, undefined, {
      "Set-Cookie": expiredCookie,
    })
  }
}
