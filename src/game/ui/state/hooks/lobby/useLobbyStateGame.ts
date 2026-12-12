"use client"

import { useState } from "react"

export function useLobbyStateGame(initialPassword: string | null) {
  const [password, setPassword] = useState(initialPassword ?? "")
  const [waitingOpen, setWaitingOpen] = useState(false)
  const [confirmLeaveGame, setConfirmLeaveGame] = useState(false)

  return {
    password,
    setPassword,
    waitingOpen,
    setWaitingOpen,
    confirmLeaveGame,
    setConfirmLeaveGame,
  }
}
