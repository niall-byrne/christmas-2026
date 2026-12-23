// @vitest-environment node

import { afterEach, describe, expect, it, vi } from "vitest"
import {
  getRedisRequestContext,
  runWithRedisRequestContext,
} from "@/redis/api/requestContext"

describe("Redis request context", () => {
  afterEach(() => {
    globalThis.redisRequestContext = undefined
    vi.unstubAllEnvs()
  })

  function workerRequest(workerIndex: string) {
    return new Request("http://localhost/api", {
      headers: { cookie: `e2e_worker=${workerIndex}` },
    })
  }

  it("uses the ordinary request context when E2E routing is disabled", async () => {
    await runWithRedisRequestContext(workerRequest("99"), async () => {
      expect(getRedisRequestContext()).toEqual({})
    })
  })

  it.each(["0", "1", "14", "15"])(
    "accepts E2E worker %s",
    async (workerIndex) => {
      vi.stubEnv("E2E_WORKER_DATABASES", "true")
      await runWithRedisRequestContext(workerRequest(workerIndex), async () => {
        expect(getRedisRequestContext()).toEqual({
          e2eWorkerIndex: Number(workerIndex),
        })
      })
    }
  )

  it.each(["", "-1", "+1", "1.5", "01", "16"])(
    "rejects invalid worker value %s",
    async (workerIndex) => {
      vi.stubEnv("E2E_WORKER_DATABASES", "true")
      await expect(
        runWithRedisRequestContext(workerRequest(workerIndex), async () => {})
      ).rejects.toThrow("Invalid E2E worker index")
    }
  )

  it("rejects an API request without a worker cookie in E2E mode", async () => {
    vi.stubEnv("E2E_WORKER_DATABASES", "true")
    await expect(
      runWithRedisRequestContext(
        new Request("http://localhost/api"),
        async () => {}
      )
    ).rejects.toThrow("Missing e2e_worker cookie")
  })

  it("isolates concurrent request values", async () => {
    vi.stubEnv("E2E_WORKER_DATABASES", "true")
    const values = await Promise.all(
      [0, 1].map((workerIndex) =>
        runWithRedisRequestContext(
          workerRequest(String(workerIndex)),
          async () => {
            await Promise.resolve()
            return getRedisRequestContext()?.e2eWorkerIndex
          }
        )
      )
    )

    expect(values).toEqual([0, 1])
  })
})
