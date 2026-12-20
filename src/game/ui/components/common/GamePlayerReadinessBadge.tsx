import { gameActionStyles } from "@/game/ui/strings/actionStyles"

export function GamePlayerReadinessBadge({
  ready,
  readyLabel,
  waitingLabel,
}: {
  ready: boolean
  readyLabel: string
  waitingLabel: string
}) {
  return (
    <span
      className={`inline-flex min-h-11 items-center rounded-md border px-3 py-2 text-sm font-bold ${ready ? gameActionStyles.ready : "border-zinc-800 bg-zinc-100 text-zinc-950"}`}
    >
      {ready ? readyLabel : waitingLabel}
    </span>
  )
}
