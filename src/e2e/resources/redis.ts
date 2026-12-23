import Redis from "ioredis"
import { gameStateChannel } from "@/game/api/redis/gameStateChannel"
import { redisKeys } from "@/game/api/redis/redisKeys"
import {
  e2eRedisChannelName,
  e2eRedisUrl,
  parseE2EWorkerIndex,
} from "@/redis/shared/e2eWorker"

export const E2E_REDIS_URL = "redis://127.0.0.1:6379/15"

export function currentE2EWorkerIndex() {
  const workerIndex = parseE2EWorkerIndex(process.env.TEST_PARALLEL_INDEX)
  if (workerIndex === undefined) {
    throw new Error("TEST_PARALLEL_INDEX is not configured")
  }
  return workerIndex
}

export function createTestRedisClient() {
  return new Redis(e2eRedisUrl(E2E_REDIS_URL, currentE2EWorkerIndex()))
}

function createEventQueue() {
  const messages: unknown[] = []
  const waiters: {
    resolve: (message: unknown) => void
  }[] = []

  return {
    push(message: string) {
      const parsed = JSON.parse(message)
      const waiter = waiters.shift()
      if (waiter) {
        waiter.resolve(parsed)
      } else {
        messages.push(parsed)
      }
    },
    next(timeoutMs: number): Promise<unknown> {
      const message = messages.shift()
      if (message !== undefined) {
        return Promise.resolve(message)
      }

      return new Promise((resolve, reject) => {
        const waiter = {
          resolve: (value: unknown) => {
            clearTimeout(timeout)
            resolve(value)
          },
        }
        const timeout = setTimeout(() => {
          const index = waiters.indexOf(waiter)
          if (index !== -1) waiters.splice(index, 1)
          reject(new Error(`No game state event arrived within ${timeoutMs}ms`))
        }, timeoutMs)
        waiters.push(waiter)
      })
    },
    hasMessages() {
      return messages.length > 0
    },
  }
}

export async function subscribeToGameStateEvents(gameId: string) {
  const subscriber = createTestRedisClient()
  const channel = e2eRedisChannelName(
    gameStateChannel(gameId).name,
    currentE2EWorkerIndex()
  )
  const queue = createEventQueue()
  let closed = false
  const onMessage = (_channel: string, message: string) => queue.push(message)

  subscriber.on("message", onMessage)
  await subscriber.subscribe(channel)

  return {
    nextMessage(timeoutMs = 5_000): Promise<unknown> {
      return queue.next(timeoutMs)
    },
    async hasMessageAfterPing() {
      await subscriber.ping()
      return queue.hasMessages()
    },
    async close() {
      if (closed) return
      closed = true
      subscriber.removeListener("message", onMessage)
      await subscriber.unsubscribe(channel)
      await subscriber.quit()
    },
  }
}

export async function waitForGameStateSubscribers(
  gameId: string,
  minimumSubscribers = 1,
  timeoutMs = 5_000
) {
  const redis = createTestRedisClient()
  const channel = e2eRedisChannelName(
    gameStateChannel(gameId).name,
    currentE2EWorkerIndex()
  )
  const deadline = Date.now() + timeoutMs

  try {
    while (Date.now() < deadline) {
      const [, subscriberCount] = await redis.pubsub("NUMSUB", channel)
      if (Number(subscriberCount) >= minimumSubscribers) return
      await new Promise((resolve) => setTimeout(resolve, 25))
    }

    throw new Error(
      `Expected ${minimumSubscribers} subscriber(s) for ${channel} within ${timeoutMs}ms`
    )
  } finally {
    await redis.quit()
  }
}

export async function flushTestRedis() {
  const redis = createTestRedisClient()
  try {
    await redis.flushdb()
  } finally {
    await redis.quit()
  }
}

export async function deleteGameRecord(gameId: string) {
  const redis = createTestRedisClient()
  try {
    await redis.del(redisKeys.game(gameId))
  } finally {
    await redis.quit()
  }
}

export async function readGameKeyTTLs(gameId: string) {
  const redis = createTestRedisClient()
  try {
    const keys = (await redis.keys(`${redisKeys.game(gameId)}*`)).sort()
    return Promise.all(
      keys.map(async (key) => ({ key, ttl: await redis.ttl(key) }))
    )
  } finally {
    await redis.quit()
  }
}
