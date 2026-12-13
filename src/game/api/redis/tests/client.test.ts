import { describe, expectTypeOf, it } from "vitest"
import type Redis from "ioredis"
import type { GameApiRedisClient } from "@/game/api/redis/client"

describe("GameApiRedisClient", () => {
  it("supports the commands used by grouped and Level One state reads", () => {
    expectTypeOf<Redis>().toExtend<GameApiRedisClient>()
    expectTypeOf<GameApiRedisClient["smembers"]>().toBeFunction()
    expectTypeOf<GameApiRedisClient["lrange"]>().toBeFunction()
  })
})
