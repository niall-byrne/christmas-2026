"use client"

import { useParams, useSearchParams } from "next/navigation"
import { LobbyExperience } from "@/game/ui/components/lobby/LobbyExperience"

export function GameLobbyRoute() {
  const params = useParams<{ gameId: string }>()
  const searchParams = useSearchParams()
  const gameId = Array.isArray(params.gameId) ? params.gameId[0] : params.gameId
  const password = searchParams.get("password")

  if (!gameId) return null
  return <LobbyExperience gameId={gameId} initialPassword={password} />
}
