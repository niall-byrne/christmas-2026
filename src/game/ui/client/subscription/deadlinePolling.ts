import type { GameReadResponse } from "@/contracts/game/api/data/game"
import { gameClientLogger } from "@/game/ui/client/logger"

const INITIAL_RETRY_MS = 1_000
const MAX_RETRY_MS = 10_000
const MAX_TIMER_MS = 2_147_483_647

type DeadlinePollingOptions = {
  gameId: string
  fetchSnapshot: () => Promise<void>
}

export class DeadlinePolling {
  private deadline: string | undefined
  private timer: ReturnType<typeof setTimeout> | undefined
  private generation = 0
  private retryMs = INITIAL_RETRY_MS

  constructor(private readonly options: DeadlinePollingOptions) {}

  update(snapshot: GameReadResponse | null) {
    const level = snapshot?.levels[1]
    const deadline =
      snapshot?.game.currentLevel === 1 &&
      (level?.roundStatus === "level_in_progress" ||
        level?.roundStatus === "level_countdown")
        ? (level.roundEndsAt ?? undefined)
        : undefined

    if (deadline === this.deadline) return
    this.stop()
    if (!deadline) return

    this.deadline = deadline
    this.schedule(
      Math.max(0, Date.parse(deadline) - Date.now()),
      this.generation
    )
  }

  stop() {
    this.generation += 1
    this.deadline = undefined
    this.retryMs = INITIAL_RETRY_MS
    if (this.timer !== undefined) clearTimeout(this.timer)
    this.timer = undefined
  }

  private schedule(delayMs: number, generation: number) {
    this.timer = setTimeout(
      () => {
        this.timer = undefined
        void this.poll(generation)
      },
      Math.min(delayMs, MAX_TIMER_MS)
    )
  }

  private async poll(generation: number) {
    if (generation !== this.generation || !this.deadline) return
    const remaining = Date.parse(this.deadline) - Date.now()
    if (remaining > 0) {
      this.schedule(remaining, generation)
      return
    }

    try {
      await this.options.fetchSnapshot()
    } catch (error) {
      gameClientLogger.warn("Deadline snapshot request failed", {
        component: "DeadlinePolling",
        gameId: this.options.gameId,
        error: error instanceof Error ? error.message : String(error),
      })
    }

    if (generation !== this.generation || !this.deadline) return
    this.schedule(this.retryMs, generation)
    this.retryMs = Math.min(this.retryMs * 2, MAX_RETRY_MS)
  }
}
