"use client"

import { useState } from "react"
import { levelThreeCopy } from "@/game/ui/strings/levelThree"

export const LEVEL_THREE_TABS = [
  levelThreeCopy.tabs.teamScores,
  levelThreeCopy.tabs.cardDelivery,
  levelThreeCopy.tabs.bonusCardDelivery,
] as const

export type LevelThreeTab = (typeof LEVEL_THREE_TABS)[number]

export function useLevelThreeTabs() {
  const [activeTab, setActiveTab] = useState<LevelThreeTab>(LEVEL_THREE_TABS[0])

  return { activeTab, setActiveTab }
}
