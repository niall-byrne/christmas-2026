import "server-only"
import type { ApiEndpointInput } from "@/contracts/game/api"
import type { ApiEndpointLogger } from "@/contracts/game/api/logger"
import { ApiEndpointBase } from "@/game/api/endpoints/bases/apiEndpointBase"
import {
  GameParamsSchema,
  GameUpdateBodySchema,
} from "@/schemas/game/api/data/game"
import { Authorization } from "@/game/api/auth"
import { GameLobbyTransitionService } from "@/game/api/services/gameLobbyTransition"
import { GameReadService } from "@/game/api/services/gameRead"
import { GameUpdateService } from "@/game/api/services/gameUpdate"
import { z } from "zod"

class GameReadEndpoint extends ApiEndpointBase<typeof GameParamsSchema> {
  protected override paramsSchema = GameParamsSchema

  protected async execute({
    params,
    logger,
  }: ApiEndpointInput<z.output<typeof GameParamsSchema>, unknown>) {
    const state = await new GameReadService().execute({
      gameId: params.gameId,
      logger,
    })

    return {
      status: 200,
      data: state,
    }
  }
}

class GameUpdateEndpoint extends ApiEndpointBase<
  typeof GameParamsSchema,
  typeof GameUpdateBodySchema
> {
  protected override paramsSchema = GameParamsSchema
  protected override bodySchema = GameUpdateBodySchema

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
    body: z.output<typeof GameUpdateBodySchema>,
    request: Request,
    logger: ApiEndpointLogger
  ) {
    const service = new GameLobbyTransitionService()
    const {
      identity,
      game: { name, level, createdAt },
    } = await service.execute({
      gameId: params.gameId,
      expectedRevision: body.expectedRevision,
      requestHeaders: request.headers,
      logger,
    })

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
    body: z.output<typeof GameUpdateBodySchema>,
    logger: ApiEndpointLogger
  ) {
    const { gameId, name, level, createdAt } =
      await new GameUpdateService().execute({
        gameId: params.gameId,
        name: body.name,
        level: body.level,
        logger,
      })

    return {
      status: 200,
      data: { gameId, name, level, createdAt },
    }
  }

  protected async execute({
    params,
    body,
    request,
    logger,
  }: ApiEndpointInput<
    z.output<typeof GameParamsSchema>,
    z.output<typeof GameUpdateBodySchema>
  >) {
    if (body.level === 1) {
      return this.executeLobbyStart(params, body, request, logger)
    }

    return this.executeGenericUpdate(params, body, logger)
  }
}

export const GET = new GameReadEndpoint().handle
export const PATCH = new GameUpdateEndpoint().handle
