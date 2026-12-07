import { describe, expect, it } from "vitest"
import * as CardSchemas from "@/schemas/game/api/data/card"
import * as CommonSchemas from "@/schemas/game/api/data/common"
import * as GameSchemas from "@/schemas/game/api/data/game"
import * as MessageSchemas from "@/schemas/game/api/data/message"
import * as PlayerSchemas from "@/schemas/game/api/data/player"
import * as TeamSchemas from "@/schemas/game/api/data/team"
import * as GameApiErrorSchemas from "@/schemas/game/api/error"
import * as GameDataSchemas from "@/schemas/game/api"

describe("game API schema barrel export", () => {
  describe("common identifiers and constants", () => {
    it("re-exports the common schemas", () => {
      expect(GameDataSchemas.ID_REGEX).toBe(CommonSchemas.ID_REGEX)
      expect(GameDataSchemas.GameIdSchema).toBe(CommonSchemas.GameIdSchema)
      expect(GameDataSchemas.TeamIdSchema).toBe(CommonSchemas.TeamIdSchema)
      expect(GameDataSchemas.PlayerIdSchema).toBe(CommonSchemas.PlayerIdSchema)
    })
  })

  describe("error handling", () => {
    it("re-exports the error message map", () => {
      expect(GameDataSchemas.ERROR_MESSAGES).toBe(
        GameApiErrorSchemas.ERROR_MESSAGES
      )
    })
  })

  describe("card schemas", () => {
    it("re-exports card-related schemas", () => {
      expect(GameDataSchemas.BonusCardSchema).toBe(CardSchemas.BonusCardSchema)
      expect(GameDataSchemas.CardStateSchema).toBe(CardSchemas.CardStateSchema)
      expect(GameDataSchemas.GameCardsSchema).toBe(CardSchemas.GameCardsSchema)
      expect(GameDataSchemas.GameCardsHashSchema).toBe(
        CardSchemas.GameCardsHashSchema
      )
    })
  })

  describe("game schemas", () => {
    it("re-exports game-level schemas", () => {
      expect(GameDataSchemas.GameNameSchema).toBe(GameSchemas.GameNameSchema)
      expect(GameDataSchemas.GameLevelSchema).toBe(GameSchemas.GameLevelSchema)
      expect(GameDataSchemas.GamePasswordSchema).toBe(
        GameSchemas.GamePasswordSchema
      )
      expect(GameDataSchemas.GameCreateBodySchema).toBe(
        GameSchemas.GameCreateBodySchema
      )
      expect(GameDataSchemas.GameJoinBodySchema).toBe(
        GameSchemas.GameJoinBodySchema
      )
      expect(GameDataSchemas.GameExpectedRevisionSchema).toBe(
        GameSchemas.GameExpectedRevisionSchema
      )
      expect(GameDataSchemas.GameLobbyTransitionBodySchema).toBe(
        GameSchemas.GameLobbyTransitionBodySchema
      )
      expect(GameDataSchemas.GameUpdateGenericBodySchema).toBe(
        GameSchemas.GameUpdateGenericBodySchema
      )
      expect(GameDataSchemas.GameUpdateBodySchema).toBe(
        GameSchemas.GameUpdateBodySchema
      )
      expect(GameDataSchemas.GameParamsSchema).toBe(
        GameSchemas.GameParamsSchema
      )
      expect(GameDataSchemas.GameHashSchema).toBe(GameSchemas.GameHashSchema)
      expect(GameDataSchemas.GameReadResponseSchema).toBe(
        GameSchemas.GameReadResponseSchema
      )
    })
  })

  describe("team schemas", () => {
    it("re-exports team-level schemas", () => {
      expect(GameDataSchemas.TEAM_HEX_COLOR_REGEX).toBe(
        TeamSchemas.TEAM_HEX_COLOR_REGEX
      )
      expect(GameDataSchemas.TeamNameSchema).toBe(TeamSchemas.TeamNameSchema)
      expect(GameDataSchemas.TeamColorSchema).toBe(TeamSchemas.TeamColorSchema)
      expect(GameDataSchemas.TeamScoreDeltaSchema).toBe(
        TeamSchemas.TeamScoreDeltaSchema
      )
      expect(GameDataSchemas.TeamCreateBodySchema).toBe(
        TeamSchemas.TeamCreateBodySchema
      )
      expect(GameDataSchemas.TeamScoreUpdateBodySchema).toBe(
        TeamSchemas.TeamScoreUpdateBodySchema
      )
      expect(GameDataSchemas.TeamStateSchema).toBe(TeamSchemas.TeamStateSchema)
      expect(GameDataSchemas.TeamParamsSchema).toBe(
        TeamSchemas.TeamParamsSchema
      )
      expect(GameDataSchemas.TeamHashSchema).toBe(TeamSchemas.TeamHashSchema)
    })
  })

  describe("player schemas", () => {
    it("re-exports player-level schemas", () => {
      expect(GameDataSchemas.PlayerNameSchema).toBe(
        PlayerSchemas.PlayerNameSchema
      )
      expect(GameDataSchemas.PlayerClaimBodySchema).toBe(
        PlayerSchemas.PlayerClaimBodySchema
      )
      expect(GameDataSchemas.PlayerStateSchema).toBe(
        PlayerSchemas.PlayerStateSchema
      )
      expect(GameDataSchemas.PlayerUnassignedStateSchema).toBe(
        PlayerSchemas.PlayerUnassignedStateSchema
      )
      expect(GameDataSchemas.PlayerParamsSchema).toBe(
        PlayerSchemas.PlayerParamsSchema
      )
      expect(GameDataSchemas.PlayerRemovalVoteParamsSchema).toBe(
        PlayerSchemas.PlayerRemovalVoteParamsSchema
      )
      expect(GameDataSchemas.PlayerHashSchema).toBe(
        PlayerSchemas.PlayerHashSchema
      )
    })
  })

  describe("message schemas", () => {
    it("re-exports message-related schemas", () => {
      expect(GameDataSchemas.MessageTextSchema).toBe(
        MessageSchemas.MessageTextSchema
      )
      expect(GameDataSchemas.MessageSendRequestSchema).toBe(
        MessageSchemas.MessageSendRequestSchema
      )
    })
  })
})
