"use client"

import type { FormEvent } from "react"
import { Button } from "@/ui/components/primitives/button"
import { Input } from "@/ui/components/primitives/input"
import { GameModal } from "@/game/ui/components/common/GameModal"
import { LobbyMutationError } from "@/game/ui/components/lobby/components/LobbyMutationError"
import { lobbyCopy, lobbyTeamColors } from "@/game/ui/strings/lobby"

export function LobbyCreateTeamDialog({
  teamName,
  teamColor,
  mutationError,
  inFlight,
  onClose,
  onTeamNameChange,
  onTeamColorChange,
  onSubmit,
}: {
  teamName: string
  teamColor: string
  mutationError: string | null
  inFlight: boolean
  onClose: () => void
  onTeamNameChange: (name: string) => void
  onTeamColorChange: (color: string) => void
  onSubmit: (event: FormEvent) => void
}) {
  return (
    <GameModal title={lobbyCopy.teamCreateTitle} onClose={onClose}>
      <form onSubmit={onSubmit} className="space-y-4">
        <div>
          <label className="block font-bold" htmlFor="team-name">
            {lobbyCopy.teamNameLabel}
          </label>
          <Input
            id="team-name"
            value={teamName}
            onChange={(event) => onTeamNameChange(event.target.value)}
            maxLength={80}
            required
            disabled={inFlight}
          />
        </div>
        <fieldset>
          <legend className="font-bold">{lobbyCopy.teamColorLabel}</legend>
          <div className="mt-2 grid grid-cols-3 gap-2">
            {lobbyTeamColors.map((color) => (
              <label
                key={color.value}
                className="flex min-h-12 items-center gap-2 rounded-lg border p-2"
              >
                <input
                  type="radio"
                  name="team-color"
                  value={color.value}
                  checked={teamColor === color.value}
                  onChange={() => onTeamColorChange(color.value)}
                />
                <span
                  className="size-5 rounded-full border-2 border-zinc-950"
                  style={{ background: color.value }}
                />
                <span>{color.name}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <div className="flex gap-3">
          <Button
            type="submit"
            className="min-h-12 flex-1"
            disabled={inFlight || !teamName.trim()}
          >
            {inFlight ? lobbyCopy.inFlight : lobbyCopy.teamCreateAction}
          </Button>
          <Button
            type="button"
            variant="outline"
            className="min-h-12 border-red-800 bg-red-100 text-red-950 hover:bg-red-200 dark:border-red-200 dark:bg-red-950 dark:text-red-100 dark:hover:bg-red-900"
            onClick={onClose}
          >
            {lobbyCopy.teamCancel}
          </Button>
        </div>
        {mutationError && <LobbyMutationError message={mutationError} />}
      </form>
    </GameModal>
  )
}
