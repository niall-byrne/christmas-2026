// @vitest-environment node

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { Authorization } from "@/game/api/auth"
import { RedisClient } from "@/redis/api/client"
import {
  LevelTwoRoleSet,
  LevelTwoRoleUnset,
} from "@/game/api/endpoints/levelTwo/role"
import {
  LevelTwoReadySet,
  LevelTwoReadyUnset,
} from "@/game/api/endpoints/levelTwo/ready"
import { LevelTwoDone } from "@/game/api/endpoints/levelTwo/done"
import { LevelTwoPlanter } from "@/game/api/endpoints/levelTwo/planter"
import { LevelTwoDecorator } from "@/game/api/endpoints/levelTwo/decorator"

const serviceMocks = vi.hoisted(() => ({
  role: vi.fn(),
  ready: vi.fn(),
  done: vi.fn(),
  planter: vi.fn(),
  decorator: vi.fn(),
}))

vi.mock("@/game/api/services/levelTwoRole", () => ({
  LevelTwoRoleService: class {
    execute = serviceMocks.role
  },
}))
vi.mock("@/game/api/services/levelTwoReady", () => ({
  LevelTwoReadyService: class {
    execute = serviceMocks.ready
  },
}))
vi.mock("@/game/api/services/levelTwoDone", () => ({
  LevelTwoDoneService: class {
    execute = serviceMocks.done
  },
}))
vi.mock("@/game/api/services/levelTwoPlanter", () => ({
  LevelTwoPlanterService: class {
    execute = serviceMocks.planter
  },
}))
vi.mock("@/game/api/services/levelTwoDecorator", () => ({
  LevelTwoDecoratorService: class {
    execute = serviceMocks.decorator
  },
}))

describe("Level Two endpoints", () => {
  const gameId = "a1b2c3d4e5f6g7h8i9j0k1l2"
  const playerId = "b2c3d4e5f6g7h8i9j0k1l2a1"

  beforeEach(() => {
    vi.restoreAllMocks()
    vi.stubEnv("AUTH_SECRET", "test-auth-secret")
    for (const mock of Object.values(serviceMocks)) {
      mock.mockReset()
      mock.mockResolvedValue({ ok: true })
    }
    vi.spyOn(RedisClient, "getClient").mockReturnValue({
      exists: vi.fn().mockResolvedValue(1),
      sismember: vi.fn().mockResolvedValue(1),
    } as unknown as ReturnType<typeof RedisClient.getClient>)
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllEnvs()
  })

  function cookiePair(header: string): string {
    return header.split(";")[0].trim()
  }

  function request(method: string, path: string, body?: object) {
    const anonymousCookie = Authorization.responseHeaderFactory(gameId, {
      secret: "test-auth-secret",
    })
    const playerCookie = Authorization.playerResponseHeaderFactory(
      gameId,
      playerId,
      { secret: "test-auth-secret" }
    )

    return new Request(`http://localhost${path}`, {
      method,
      headers: {
        cookie: `${cookiePair(anonymousCookie)}; ${cookiePair(playerCookie)}`,
        "Content-Type": "application/json",
      },
      body: body ? JSON.stringify(body) : undefined,
    })
  }

  describe("when setting a Level Two role", () => {
    let response: Response

    beforeEach(async () => {
      response = await LevelTwoRoleSet(
        request("POST", `/api/v1/games/${gameId}/level-two/role`, {
          role: "planter",
        }),
        { params: { gameId } }
      )
    })

    it("returns the role lifecycle result", async () => {
      expect(response.status).toBe(200)
      await expect(response.json()).resolves.toEqual({ ok: true })
      expect(serviceMocks.role).toHaveBeenCalledWith(
        expect.objectContaining({ gameId, role: "planter", selected: true })
      )
    })
  })

  describe("when unsetting a Level Two role", () => {
    let response: Response

    beforeEach(async () => {
      response = await LevelTwoRoleUnset(
        request("DELETE", `/api/v1/games/${gameId}/level-two/role`),
        { params: { gameId } }
      )
    })

    it("returns the role lifecycle result", () => {
      expect(response.status).toBe(200)
      expect(serviceMocks.role).toHaveBeenCalledWith(
        expect.objectContaining({ gameId, selected: false })
      )
    })
  })

  describe("when setting readiness", () => {
    let response: Response

    beforeEach(async () => {
      response = await LevelTwoReadySet(
        request("POST", `/api/v1/games/${gameId}/level-two/ready`),
        { params: { gameId } }
      )
    })

    it("dispatches the ready action", () => {
      expect(response.status).toBe(200)
      expect(serviceMocks.ready).toHaveBeenCalledWith(
        expect.objectContaining({ gameId, ready: true })
      )
    })
  })

  describe("when unsetting readiness", () => {
    let response: Response

    beforeEach(async () => {
      response = await LevelTwoReadyUnset(
        request("DELETE", `/api/v1/games/${gameId}/level-two/ready`),
        { params: { gameId } }
      )
    })

    it("dispatches the waiting action", () => {
      expect(response.status).toBe(200)
      expect(serviceMocks.ready).toHaveBeenCalledWith(
        expect.objectContaining({ gameId, ready: false })
      )
    })
  })

  describe("when completing Level Two", () => {
    let response: Response

    beforeEach(async () => {
      response = await LevelTwoDone(
        request("POST", `/api/v1/games/${gameId}/level-two/done`),
        { params: { gameId } }
      )
    })

    it("dispatches completion", () => {
      expect(response.status).toBe(200)
      expect(serviceMocks.done).toHaveBeenCalledWith(
        expect.objectContaining({ gameId })
      )
    })
  })

  describe("when dispatching a planter action", () => {
    let response: Response

    beforeEach(async () => {
      response = await LevelTwoPlanter(
        request("POST", `/api/v1/games/${gameId}/level-two/planter`, {
          action: "move_left",
        }),
        { params: { gameId } }
      )
    })

    it("passes the complete action body", () => {
      expect(response.status).toBe(200)
      expect(serviceMocks.planter).toHaveBeenCalledWith(
        expect.objectContaining({ gameId, body: { action: "move_left" } })
      )
    })
  })

  describe("when dispatching a decorator action", () => {
    let response: Response

    beforeEach(async () => {
      response = await LevelTwoDecorator(
        request("POST", `/api/v1/games/${gameId}/level-two/decorator`, {
          action: "drop",
          kind: "standard",
          targetX: 12,
        }),
        { params: { gameId } }
      )
    })

    it("passes the complete ornament drop body", () => {
      expect(response.status).toBe(200)
      expect(serviceMocks.decorator).toHaveBeenCalledWith(
        expect.objectContaining({
          gameId,
          body: { action: "drop", kind: "standard", targetX: 12 },
        })
      )
    })
  })
})
