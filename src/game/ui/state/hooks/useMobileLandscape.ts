"use client"

import { useEffect, useState } from "react"

const MOBILE_LANDSCAPE_QUERY =
  "(orientation: landscape) and (max-width: 1024px) and (max-height: 600px) and (pointer: coarse)"

export function useMobileLandscape() {
  const [isLandscape, setLandscape] = useState(false)

  useEffect(() => {
    if (!window.matchMedia) return

    const mediaQuery = window.matchMedia(MOBILE_LANDSCAPE_QUERY)
    const update = () => setLandscape(mediaQuery.matches)
    update()
    mediaQuery.addEventListener("change", update)
    return () => mediaQuery.removeEventListener("change", update)
  }, [])

  return isLandscape
}
