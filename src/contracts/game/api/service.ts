export interface GameApiService<TInput, TOutput> {
  execute(input: TInput): Promise<TOutput>
}
