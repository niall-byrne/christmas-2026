import "server-only"
import type { ApiEndpointLogger } from "@/contracts/game/api/logger"
import type { GameApiService } from "@/contracts/game/api"
import type { GetGameResponse } from "@/contracts/game/api/data/game"
import { ApiErrorCode } from "@/contracts/game/api/data"
import { ApiRouteError } from "@/game/api/error/endpoint"
import { GameState } from "@/game/api/redis/state"

export interface GameReadInput {
  gameId: string
  logger: Pick<ApiEndpointLogger, "info">
}

export class GameReadService implements GameApiService<
  GameReadInput,
  GetGameResponse
> {
  async execute({ gameId, logger }: GameReadInput): Promise<GetGameResponse> {
    const state = await new GameState(gameId).read()
    if (!state) {
      throw new ApiRouteError(ApiErrorCode.GAME_NOT_FOUND, 404)
    }

    logger.info("Loaded game snapshot", { id: { gameId } })
    return state
  }
}
