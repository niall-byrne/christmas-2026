export interface GameApiRedisClient {
  eval(
    script: string,
    numberOfKeys: number,
    ...keysAndArguments: string[]
  ): Promise<unknown>
  exists(key: string): Promise<number>
  hget(key: string, field: string): Promise<string | null>
  hgetall(key: string): Promise<Record<string, string>>
  sismember(key: string, member: string): Promise<number>
  smembers(key: string): Promise<string[]>
  lrange(key: string, start: number, stop: number): Promise<string[]>
}
