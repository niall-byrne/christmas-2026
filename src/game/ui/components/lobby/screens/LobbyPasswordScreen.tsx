"use client"

import type { FormEvent } from "react"
import { Button } from "@/ui/components/primitives/button"
import { Input } from "@/ui/components/primitives/input"
import { GameScreenShell } from "@/game/ui/components/common/GameScreenShell"
import { lobbyCopy } from "@/game/ui/strings/lobby"

export function LobbyPasswordScreen({
  password,
  passwordError,
  inFlight,
  onPasswordChange,
  onSubmit,
}: {
  password: string
  passwordError: string | null
  inFlight: boolean
  onPasswordChange: (password: string) => void
  onSubmit: (event: FormEvent) => void
}) {
  return (
    <GameScreenShell title={lobbyCopy.title}>
      <section className="mx-auto max-w-md rounded-xl border-2 p-5">
        <h2 className="text-xl font-bold">{lobbyCopy.passwordTitle}</h2>
        <form className="mt-4 space-y-4" onSubmit={onSubmit}>
          <label className="block font-bold" htmlFor="room-gameState.password">
            {lobbyCopy.passwordLabel}
          </label>
          <Input
            id="room-gameState.password"
            type="password"
            value={password}
            onChange={(event) => onPasswordChange(event.target.value)}
            required
            disabled={inFlight}
          />
          <Button
            type="submit"
            className="min-h-12 w-full"
            disabled={inFlight || !password.trim()}
          >
            {inFlight ? lobbyCopy.inFlight : lobbyCopy.join}
          </Button>
          {passwordError && (
            <p
              role="alert"
              className="font-bold text-red-800 dark:text-red-200"
            >
              {passwordError}
            </p>
          )}
        </form>
      </section>
    </GameScreenShell>
  )
}
