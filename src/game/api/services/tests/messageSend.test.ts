import { beforeEach, describe, expect, it, vi } from "vitest"
import { ApiErrorCode, GameEventType } from "@/contracts/game/api/data"
import { ApiRouteError } from "@/game/api/error/endpoint"
import { MessageSendService } from "@/game/api/services/messageSend"

describe("MessageSendService", () => {
  const TEST_FIXTURES = {
    gameId: "game123",
    playerId: "player123",
    text: "Hello",
    sender: {
      name: "Alice",
      teamId: null,
      teamName: null,
      teamColor: null,
    },
  }

  const readSender = vi.fn()
  const publishMessage = vi.fn()
  const logger = { error: vi.fn() }

  beforeEach(() => {
    vi.restoreAllMocks()
    readSender.mockReset()
    publishMessage.mockReset()
    logger.error.mockClear()
    readSender.mockResolvedValue(TEST_FIXTURES.sender)
    publishMessage.mockResolvedValue(undefined)
  })

  describe("when the sender is eligible and the event is published", () => {
    it("returns an accepted response and publishes a complete event", async () => {
      const result = await new MessageSendService(
        { execute: readSender },
        { execute: publishMessage }
      ).execute({
        ...TEST_FIXTURES,
        logger,
      })

      expect(result.ok).toBe(true)
      expect(result.id).toMatch(/^[0-9a-f-]{36}$/)
      expect(Date.parse(result.sentAt)).not.toBeNaN()
      expect(publishMessage).toHaveBeenCalledWith(
        expect.objectContaining({
          gameId: TEST_FIXTURES.gameId,
          event: {
            type: GameEventType.MESSAGE_SENT,
            data: expect.objectContaining({
              id: result.id,
              gameId: TEST_FIXTURES.gameId,
              sender: { id: TEST_FIXTURES.playerId, ...TEST_FIXTURES.sender },
              text: TEST_FIXTURES.text,
              sentAt: result.sentAt,
            }),
          },
        })
      )
    })
  })

  describe("when sender lookup returns an API error", () => {
    it("preserves the original error without logging it as an infrastructure failure", async () => {
      const error = new ApiRouteError(ApiErrorCode.RATE_LIMITED, 429)
      readSender.mockRejectedValue(error)

      await expect(
        new MessageSendService(
          { execute: readSender },
          { execute: publishMessage }
        ).execute({ ...TEST_FIXTURES, logger })
      ).rejects.toBe(error)
      expect(logger.error).not.toHaveBeenCalled()
    })
  })

  describe("when message publication fails", () => {
    it("logs the failure and returns a service-unavailable error", async () => {
      const error = new Error("Redis publish failed")
      publishMessage.mockRejectedValue(error)

      await expect(
        new MessageSendService(
          { execute: readSender },
          { execute: publishMessage }
        ).execute({ ...TEST_FIXTURES, logger })
      ).rejects.toMatchObject({
        error: ApiErrorCode.MESSAGE_SERVICE_UNAVAILABLE,
        statusCode: 503,
      })
      expect(logger.error).toHaveBeenCalledWith("Game message service failed", {
        id: { gameId: TEST_FIXTURES.gameId, playerId: TEST_FIXTURES.playerId },
        error,
      })
    })
  })
})
