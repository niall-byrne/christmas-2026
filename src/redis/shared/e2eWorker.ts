export const E2E_WORKER_COOKIE = "e2e_worker"
const E2E_REDIS_DATABASE_COUNT = 16

export function parseE2EWorkerIndex(value: string | undefined) {
  if (value === undefined) return undefined
  if (!/^(?:0|[1-9]\d*)$/.test(value)) {
    throw new Error("Invalid E2E worker index")
  }

  const workerIndex = Number(value)
  if (
    !Number.isSafeInteger(workerIndex) ||
    workerIndex >= E2E_REDIS_DATABASE_COUNT
  ) {
    throw new Error("Invalid E2E worker index")
  }

  return workerIndex
}

function e2eRedisDatabase(workerIndex: number) {
  return E2E_REDIS_DATABASE_COUNT - 1 - workerIndex
}

export function e2eRedisUrl(baseUrl: string, workerIndex: number) {
  const url = new URL(baseUrl)
  if (url.protocol !== "redis:" && url.protocol !== "rediss:") {
    throw new Error("REDIS_URL must use the redis or rediss protocol")
  }
  url.pathname = `/${e2eRedisDatabase(workerIndex)}`
  return url.toString()
}

export function e2eRedisChannelName(channel: string, workerIndex: number) {
  return `e2e:worker:${workerIndex}:${channel}`
}
