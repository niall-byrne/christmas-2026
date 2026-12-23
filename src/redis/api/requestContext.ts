import "server-only"
import { AsyncLocalStorage } from "node:async_hooks"
import {
  E2E_WORKER_COOKIE,
  parseE2EWorkerIndex,
} from "@/redis/shared/e2eWorker"

type RedisRequestContext = {
  e2eWorkerIndex?: number
}

function storage() {
  globalThis.redisRequestContext ??=
    new AsyncLocalStorage<RedisRequestContext>()
  return globalThis.redisRequestContext
}

function readCookie(request: Request, name: string) {
  const cookie = request.headers
    .get("cookie")
    ?.split(";")
    .map((entry) => entry.trim())
    .find((entry) => entry.startsWith(`${name}=`))

  if (!cookie) return undefined
  return decodeURIComponent(cookie.slice(name.length + 1))
}

function resolveRedisRequestContext(request: Request) {
  if (process.env.E2E_WORKER_DATABASES !== "true") return {}

  const workerValue = readCookie(request, E2E_WORKER_COOKIE)
  if (workerValue === undefined) {
    throw new Error(`Missing ${E2E_WORKER_COOKIE} cookie`)
  }

  return { e2eWorkerIndex: parseE2EWorkerIndex(workerValue) }
}

export function getRedisRequestContext() {
  return storage().getStore()
}

export async function runWithRedisRequestContext<T>(
  request: Request,
  operation: () => Promise<T>
) {
  return storage().run(resolveRedisRequestContext(request), operation)
}
