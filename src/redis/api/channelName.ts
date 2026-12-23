import "server-only"
import { getRedisRequestContext } from "@/redis/api/requestContext"
import { e2eRedisChannelName } from "@/redis/shared/e2eWorker"

export function resolveRedisChannelName(channel: string) {
  const workerIndex = getRedisRequestContext()?.e2eWorkerIndex
  return workerIndex === undefined
    ? channel
    : e2eRedisChannelName(channel, workerIndex)
}
