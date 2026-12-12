"use client"

import { Button } from "@/ui/components/primitives/button"
import { lobbyCopy } from "@/game/ui/strings/lobby"

export function LobbyClaimOptions({
  names,
  onClaim,
  error,
  inFlight,
}: {
  names: string[]
  onClaim: (name: string) => void
  error: string | null
  inFlight: boolean
}) {
  return (
    <section className="mx-auto max-w-xl rounded-xl border-2 p-5">
      <h2 className="text-xl font-bold">{lobbyCopy.claimTitle}</h2>
      <p className="mt-2">{lobbyCopy.claimDescription}</p>
      {names.length === 0 ? (
        <p className="mt-4 font-bold">{lobbyCopy.claimEmpty}</p>
      ) : (
        <div className="mt-4 grid gap-2">
          {names.map((name) => (
            <Button
              key={name}
              variant="outline"
              className="min-h-12 justify-start text-left"
              disabled={inFlight}
              onClick={() => onClaim(name)}
            >
              {lobbyCopy.claimAction}: {name}
            </Button>
          ))}
        </div>
      )}
      <div aria-live="polite">
        {error && (
          <p
            role="alert"
            className="mt-3 font-bold text-red-800 dark:text-red-200"
          >
            {error}
          </p>
        )}
      </div>
    </section>
  )
}
