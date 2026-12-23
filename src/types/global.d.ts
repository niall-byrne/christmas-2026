import type { AsyncLocalStorage } from "node:async_hooks"
import type Redis from "ioredis"

declare global {
  var redisClients: Map<string, Redis> | undefined
  var redisRequestContext:
    AsyncLocalStorage<{ e2eWorkerIndex?: number }> | undefined

  namespace NodeJS {
    interface ProcessEnv {
      E2E_WORKER_DATABASES?: "true" | "false"
      HOST?: string
      NEXT_PUBLIC_GAME_CLIENT_LOGGING?: "true" | "false"
    }
  }
}

export {}
