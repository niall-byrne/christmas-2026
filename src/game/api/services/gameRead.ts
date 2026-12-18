import "server-only"
import type { ApiEndpointLogger } from "@/contracts/game/api/logger"
import type { GameApiService } from "@/contracts/game/api"
import type { GameReadResponse } from "@/contracts/game/api/data/game"
import { ApiErrorCode } from "@/contracts/game/api/data"
import { ApiRouteError } from "@/game/api/error/endpoint"
import { GameState } from "@/game/api/redis/state"
import { GameStatePublishService } from "@/game/api/services/gameStatePublish"

export interface GameReadInput {
  gameId: string
  logger: Pick<ApiEndpointLogger, "info" | "warn">
}

export class GameReadService implements GameApiService<
  GameReadInput,
  GameReadResponse
> {
  async execute({ gameId, logger }: GameReadInput): Promise<GameReadResponse> {
    const result = await new GameState(gameId).readWithMetadata()
    if (!result) {
      throw new ApiRouteError(ApiErrorCode.GAME_NOT_FOUND, 404)
    }

    if (result.countdownStarted) {
      logger.info("Level countdown completed during snapshot read", {
        id: { gameId },
      })
    }
    if (result.roundExpired || result.countdownStarted) {
      logger.info("Game round expired during snapshot read", {
        id: { gameId },
      })
      await new GameStatePublishService().execute({
        gameId,
        logger,
        snapshot: result.snapshot,
      })
    }
    logger.info("Loaded game snapshot", { id: { gameId } })
    return result.snapshot
  }
}
