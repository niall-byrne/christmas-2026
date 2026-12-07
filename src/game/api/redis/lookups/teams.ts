import type { GameApiRedisClient } from "@/game/api/redis/client"
import { redisLookupKey } from "@/game/api/redis/redisLookupKey"

export async function teamNormalizedName(
  client: Pick<GameApiRedisClient, "hget">,
  teamKey: string
): Promise<string> {
  const [storedName, name] = await Promise.all([
    client.hget(teamKey, "normalized_name"),
    client.hget(teamKey, "name"),
  ])
  return storedName ?? redisLookupKey(name ?? "")
}
