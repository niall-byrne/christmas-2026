import "server-only"
import type { ApiEndpointInput } from "@/contracts/game/api"
import type { ApiEndpointLogger } from "@/contracts/game/api/logger"
import {
  ApiErrorCode,
  GAME_COMPLETE_TTL_SECONDS,
} from "@/contracts/game/api/data"
import { ApiRouteError } from "@/game/api/error/endpoint"
import { ApiEndpointBase } from "@/game/api/endpoints/bases/apiEndpointBase"
import { GameMutationEndpointBase } from "@/game/api/endpoints/bases/gameMutationEndpointBase"
import { GameState } from "@/game/api/redis/state"
import { redisKeys } from "@/game/api/redis/redisKeys"
import { executeGameScript } from "@/game/api/redis/scripts/execute"
import { updateGameScript } from "@/game/api/redis/scripts/updateGame"
import { RedisClient } from "@/redis/api/client"
import { GameParamsSchema, UpdateGameBodySchema } from "@/schemas/game/api/game"
import { Authorization } from "@/game/api/auth"
import { LobbyTransitionService } from "@/game/api/services/lobbyTransition"
import { z } from "zod"

class ReadGameEndpoint extends ApiEndpointBase<typeof GameParamsSchema> {
  protected override paramsSchema = GameParamsSchema

  protected async execute({
    params,
    logger,
  }: ApiEndpointInput<z.output<typeof GameParamsSchema>, unknown>) {
    const state = await new GameState(params.gameId).read()
    if (!state) {
      throw new ApiRouteError(ApiErrorCode.GAME_NOT_FOUND, 404)
    }

    logger.info("Loaded game snapshot", {
      id: { gameId: params.gameId },
    })

    return {
      status: 200,
      data: state,
    }
  }
}

class UpdateGameEndpoint extends GameMutationEndpointBase<
  typeof GameParamsSchema,
  typeof UpdateGameBodySchema
> {
  protected override paramsSchema = GameParamsSchema
  protected override bodySchema = UpdateGameBodySchema

  protected override async requiresPlayerAuthForRequest(
    request: Request
  ): Promise<boolean> {
    try {
      const body = await request.clone().json()
      return (
        typeof body === "object" &&
        body !== null &&
        "level" in body &&
        body.level === 1
      )
    } catch {
      return false
    }
  }

  protected async executeLobbyStart(
    params: z.output<typeof GameParamsSchema>,
    body: z.output<typeof UpdateGameBodySchema>,
    request: Request,
    logger: ApiEndpointLogger
  ) {
    const client = RedisClient.getClient()
    const gameKey = redisKeys.game(params.gameId)
    if (!("expectedRevision" in body)) {
      throw new ApiRouteError(ApiErrorCode.INVALID_EXPECTED_REVISION, 400)
    }
    const service = new LobbyTransitionService(client)
    const { identity, result } = await service.execute({
      gameId: params.gameId,
      request,
      expectedRevision: body.expectedRevision,
    })

    await this.publishMutationState(params.gameId, logger, result)

    const refreshed = await client.hgetall(gameKey)
    const createdAt = refreshed.created_at ?? new Date().toISOString()
    const name = refreshed.name ?? ""
    const level = Number(refreshed.level ?? 0)

    return {
      status: 200,
      data: { gameId: params.gameId, name, level, createdAt },
      headers: {
        "Set-Cookie": Authorization.playerResponseHeaderFactory(
          params.gameId,
          identity.playerId
        ),
      },
    }
  }

  protected async executeGenericUpdate(
    params: z.output<typeof GameParamsSchema>,
    body: z.output<typeof UpdateGameBodySchema>,
    logger: ApiEndpointLogger
  ) {
    const client = RedisClient.getClient()
    const gameKey = redisKeys.game(params.gameId)
    const result = await executeGameScript(
      client,
      updateGameScript,
      redisKeys.gameExpirationKeys(params.gameId),
      [
        body.name ?? "",
        body.level === undefined ? "" : String(body.level),
        String(GAME_COMPLETE_TTL_SECONDS),
        redisKeys.teamPrefix(params.gameId),
        redisKeys.teamPlayersSuffix,
      ]
    )

    await this.publishMutationState(params.gameId, logger, result)

    const refreshed = await client.hgetall(gameKey)
    const createdAt = refreshed.created_at ?? new Date().toISOString()
    const name = refreshed.name ?? ""
    const level = Number(refreshed.level ?? 0)

    return {
      status: 200,
      data: { gameId: params.gameId, name, level, createdAt },
    }
  }

  protected async execute({
    params,
    body,
    request,
    logger,
  }: ApiEndpointInput<
    z.output<typeof GameParamsSchema>,
    z.output<typeof UpdateGameBodySchema>
  >) {
    if (body.level === 1) {
      return this.executeLobbyStart(params, body, request, logger)
    }

    return this.executeGenericUpdate(params, body, logger)
  }
}

export const GET = new ReadGameEndpoint().handle
export const PATCH = new UpdateGameEndpoint().handle
