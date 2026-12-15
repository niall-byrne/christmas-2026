"use client"

import { useState } from "react"
import type { LevelOnePassResponse } from "@/contracts/game/api/data/levelOne"

export function useLevelOnePass(
  onPass: () => Promise<LevelOnePassResponse | null>,
  onPrefetch?: () => Promise<unknown>
) {
  const [passOpen, setPassOpen] = useState(false)

  async function confirmPass() {
    const result = await onPass()
    if (result) {
      setPassOpen(false)
      await onPrefetch?.()
    }
  }

  return { passOpen, setPassOpen, confirmPass }
}
