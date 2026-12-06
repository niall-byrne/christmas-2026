import type { GameApiService } from "@/contracts/game/api"
import { GameScriptContractErrorCode } from "@/contracts/game/api/data/gameScript"
import { GameScriptContractError } from "@/game/api/redis/scripts/errors/gameScriptContract"
import { GAME_SCRIPT_RESULT } from "@/game/api/redis/scripts/resultCodes"

export interface PlayerStateResultInput {
  result: Array<string | number>
  readyOffset: number
}

export interface PlayerStateResultOutput {
  offset: number
  name: string
  ready: boolean
}

export class PlayerStateResultService implements GameApiService<
  PlayerStateResultInput,
  PlayerStateResultOutput
> {
  async execute({
    result,
    readyOffset,
  }: PlayerStateResultInput): Promise<PlayerStateResultOutput> {
    const offset = result[0] === GAME_SCRIPT_RESULT.NO_OP ? 1 : 0
    const name = result[offset]
    const ready = result[offset + readyOffset]
    if (typeof name !== "string" || (ready !== "0" && ready !== "1")) {
      throw new GameScriptContractError(
        GameScriptContractErrorCode.PLAYER_STATE
      )
    }
    return { offset, name, ready: ready === "1" }
  }
}
