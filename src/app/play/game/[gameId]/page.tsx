"use client"

import { Suspense } from "react"
import { GameLobbyRoute } from "@/game/ui/components/lobby/GameLobbyRoute"

export default function GameLobbyPage() {
  return (
    <Suspense fallback={<p className="p-4">Loading lobby…</p>}>
      <GameLobbyRoute />
    </Suspense>
  )
}
