"use client"

import { useEffect, useState } from "react"
import { LEVEL_TWO_ASSET_MANIFEST } from "@/game/ui/components/levelTwo/levelTwoAssetManifest"

export function useLevelTwoAssetPreload() {
  const [assetStatus, setAssetStatus] = useState<"loading" | "ready" | "error">(
    "loading"
  )

  useEffect(() => {
    let active = true
    let remaining = LEVEL_TWO_ASSET_MANIFEST.assets.length
    let hasFailed = false

    for (const asset of LEVEL_TWO_ASSET_MANIFEST.assets) {
      const image = new Image()
      image.onload = () => {
        remaining -= 1
        if (active && remaining === 0) {
          setAssetStatus(hasFailed ? "error" : "ready")
        }
      }
      image.onerror = () => {
        hasFailed = true
        remaining -= 1
        if (active && remaining === 0) setAssetStatus("error")
      }
      image.src = asset.src
    }

    return () => {
      active = false
    }
  }, [])

  return assetStatus
}
