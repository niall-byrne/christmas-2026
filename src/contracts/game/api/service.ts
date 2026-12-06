export interface GameApiServiceRequest {
  gameId: string
  request: Request
}

export type GameApiServiceInput =
  | (GameApiServiceRequest & { expectedRevision: number })
  | (GameApiServiceRequest & { expectedRevision?: undefined })

export interface GameApiService<TOutput> {
  execute(input: GameApiServiceInput): Promise<TOutput>
}
