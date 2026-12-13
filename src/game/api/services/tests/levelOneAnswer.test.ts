// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest"
import type { GameApiRedisClient } from "@/game/api/redis/client"
import type { GameStatePublishInput } from "@/game/api/services/gameStatePublish"
import { LevelOneAnswerService } from "@/game/api/services/levelOneAnswer"
import { executeGameScript } from "@/game/api/redis/scripts/execute"
import { levelOneAnswerScript } from "@/game/api/redis/scripts/levelOneAnswer"
import { redisKeys } from "@/game/api/redis/redisKeys"
import {
  LEVEL_ONE_LYRICS,
  normalizeLevelOneAnswer,
} from "@/game/api/levelOne/levelOneCatalogue"

vi.mock("@/game/api/redis/scripts/execute", () => ({
  executeGameScript: vi.fn(),
}))

describe("LevelOneAnswerService", () => {
  const TEST_FIXTURES = {
    gameId: "game123",
    playerId: "player123",
    logger: { warn: vi.fn() },
    answer: "all is bright",
  }

  let client: Pick<GameApiRedisClient, "eval">

  beforeEach(() => {
    vi.restoreAllMocks()
    client = { eval: vi.fn() }
  })

  describe("when the answer is correct", () => {
    let service: LevelOneAnswerService

    beforeEach(() => {
      vi.mocked(executeGameScript).mockResolvedValue([
        "1",
        "150",
        "650",
        "gold",
      ])
      service = new LevelOneAnswerService(client, {
        execute: vi.fn().mockResolvedValue(undefined),
      })
    })

    describe("when the answer is submitted for grading", () => {
      let response: Awaited<ReturnType<LevelOneAnswerService["execute"]>>

      beforeEach(async () => {
        response = await service.execute({
          gameId: TEST_FIXTURES.gameId,
          player: {
            gameId: TEST_FIXTURES.gameId,
            playerId: TEST_FIXTURES.playerId,
          },
          answer: TEST_FIXTURES.answer,
          logger: TEST_FIXTURES.logger,
        })
      })

      it("returns the committed speed-tier result", () => {
        expect(response).toEqual({
          correct: true,
          award: 150,
          teamScore: 650,
          tier: "gold",
        })
      })

      it("dispatches normalized accepted variants for atomic grading", () => {
        expect(executeGameScript).toHaveBeenCalledWith(
          client,
          levelOneAnswerScript,
          [
            redisKeys.game(TEST_FIXTURES.gameId),
            redisKeys.gamePlayer(TEST_FIXTURES.gameId, TEST_FIXTURES.playerId),
            redisKeys.players(TEST_FIXTURES.gameId),
            redisKeys.teams(TEST_FIXTURES.gameId),
            redisKeys.levelOne(TEST_FIXTURES.gameId),
          ],
          [
            TEST_FIXTURES.playerId,
            "all is bright",
            "allisbright",
            ...LEVEL_ONE_LYRICS.flatMap((lyric) =>
              lyric.answers.flatMap((answer) => {
                const normalized = normalizeLevelOneAnswer(answer)
                return [lyric.id, normalized.spaced, normalized.compact]
              })
            ),
          ]
        )
      })
    })
  })

  describe("when the answer is incorrect", () => {
    let response: Awaited<ReturnType<LevelOneAnswerService["execute"]>>

    beforeEach(async () => {
      vi.mocked(executeGameScript).mockResolvedValue([
        "NO_OP",
        "0",
        "0",
        "500",
        "neutral",
      ])
      response = await new LevelOneAnswerService(client, {
        execute: vi.fn().mockResolvedValue(undefined),
      }).execute({
        gameId: TEST_FIXTURES.gameId,
        player: {
          gameId: TEST_FIXTURES.gameId,
          playerId: TEST_FIXTURES.playerId,
        },
        answer: TEST_FIXTURES.answer,
        logger: TEST_FIXTURES.logger,
      })
    })

    it("returns an unsuccessful result with the unchanged team score", () => {
      expect(response).toEqual({
        correct: false,
        award: 0,
        teamScore: 500,
        tier: null,
      })
    })
  })

  describe("when the answer was already accepted", () => {
    let response: Awaited<ReturnType<LevelOneAnswerService["execute"]>>

    beforeEach(async () => {
      vi.mocked(executeGameScript).mockResolvedValue([
        "0",
        "0",
        "500",
        "neutral",
      ])
      response = await new LevelOneAnswerService(client, {
        execute: vi.fn().mockResolvedValue(undefined),
      }).execute({
        gameId: TEST_FIXTURES.gameId,
        player: {
          gameId: TEST_FIXTURES.gameId,
          playerId: TEST_FIXTURES.playerId,
        },
        answer: TEST_FIXTURES.answer,
        logger: TEST_FIXTURES.logger,
      })
    })

    it("returns the committed score without awarding again", () => {
      expect(response).toEqual({
        correct: false,
        award: 0,
        teamScore: 500,
        tier: null,
      })
    })
  })

  describe("when the round expires", () => {
    let error: unknown
    let publishState: {
      execute: (input: GameStatePublishInput) => Promise<void>
    }

    beforeEach(async () => {
      vi.mocked(executeGameScript).mockResolvedValue(["ROUND_EXPIRED"])
      publishState = {
        execute: vi.fn().mockResolvedValue(undefined) as (
          input: GameStatePublishInput
        ) => Promise<void>,
      }
      error = await new LevelOneAnswerService(client, publishState)
        .execute({
          gameId: TEST_FIXTURES.gameId,
          player: {
            gameId: TEST_FIXTURES.gameId,
            playerId: TEST_FIXTURES.playerId,
          },
          answer: TEST_FIXTURES.answer,
          logger: TEST_FIXTURES.logger,
        })
        .catch((caught) => caught)
    })

    it("returns a structured round-expiry error", () => {
      expect(error).toMatchObject({
        error: "ROUND_EXPIRED",
        statusCode: 410,
      })
    })

    it("publishes the post-expiry snapshot before returning the error", () => {
      expect(publishState.execute).toHaveBeenCalledWith({
        gameId: TEST_FIXTURES.gameId,
        logger: TEST_FIXTURES.logger,
        result: ["ROUND_EXPIRED"],
      })
    })
  })
})
