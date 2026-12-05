// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest"
import { MessageRateLimitScriptError } from "@/game/api/redis/scripts/errors/messageRateLimit"
import { messageRateLimitScript } from "@/game/api/redis/scripts/messageRateLimit"

describe("messageRateLimitScript", () => {
  const TEST_FIXTURES = {
    teamNotFoundError: MessageRateLimitScriptError.PLAYER_TEAM_NOT_FOUND,
    missingTtlError: MessageRateLimitScriptError.RATE_LIMIT_TTL_MISSING,
  } as const

  let script: string

  beforeEach(() => {
    script = messageRateLimitScript
  })

  it("uses the named team-not-found error", () => {
    expect(script).toContain(
      `redis.error_reply("${TEST_FIXTURES.teamNotFoundError}")`
    )
  })

  it("uses the named missing-rate-limit-TTL error", () => {
    expect(script).toContain(
      `redis.error_reply("${TEST_FIXTURES.missingTtlError}")`
    )
  })
})
