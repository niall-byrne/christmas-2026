import "server-only"
import Redis from "ioredis"
import { getRedisRequestContext } from "@/redis/api/requestContext"
import { e2eRedisUrl } from "@/redis/shared/e2eWorker"

export class RedisClient {
  static readonly DEFAULT_CONNECT_TIMEOUT_MS = 5_000
  static readonly DEFAULT_MAX_RETRIES_PER_REQUEST = 1
  static readonly MAX_RETRY_DELAY_MS = 1_000
  static readonly RETRY_STEP_MS = 100

  protected constructor() {}

  static getClient(): Redis {
    const workerIndex =
      process.env.E2E_WORKER_DATABASES === "true"
        ? getRedisRequestContext()?.e2eWorkerIndex
        : undefined
    const key = workerIndex === undefined ? "default" : `worker:${workerIndex}`
    const clients = (globalThis.redisClients ??= new Map<string, Redis>())
    const existing = clients.get(key)
    if (existing) return existing

    const url = RedisClient.resolveUrl(workerIndex)
    const client = new Redis(url, {
      connectTimeout: RedisClient.DEFAULT_CONNECT_TIMEOUT_MS,
      maxRetriesPerRequest: RedisClient.DEFAULT_MAX_RETRIES_PER_REQUEST,
      enableReadyCheck: true,
      retryStrategy: RedisClient.retryStrategy,
    })

    client.on("error", () => {})
    clients.set(key, client)
    return client
  }

  static async dispose() {
    const clients = globalThis.redisClients
    globalThis.redisClients = undefined
    if (!clients) return

    await Promise.allSettled(
      [...clients.values()].map(async (client) => client.quit())
    )
  }

  protected static resolveUrl(workerIndex?: number): string {
    const url = process.env.REDIS_URL?.trim()
    if (!url) {
      throw new Error(
        "REDIS_URL is not configured. Set REDIS_URL in your environment variables."
      )
    }
    return workerIndex === undefined ? url : e2eRedisUrl(url, workerIndex)
  }

  protected static retryStrategy(times: number): number {
    return Math.min(
      times * RedisClient.RETRY_STEP_MS,
      RedisClient.MAX_RETRY_DELAY_MS
    )
  }
}
