"use client"

export function GameCountdown({
  countdown,
  prefix,
  secondsLabel,
  announcement,
}: {
  countdown: number
  prefix: string
  secondsLabel: string
  announcement: string
}) {
  return (
    <div
      className="mt-4 mb-5 rounded-xl border-2 border-amber-950 bg-amber-100 p-4 text-center text-amber-950"
      role="timer"
      aria-live="polite"
    >
      <p className="text-lg font-black">{prefix}</p>
      <p className="mt-1 text-5xl font-black tabular-nums" aria-hidden="true">
        {countdown}
      </p>
      <p className="text-lg font-bold">{secondsLabel}</p>
      <p className="sr-only" role="status" aria-live="polite">
        {announcement}
      </p>
    </div>
  )
}
