"use client"

import * as React from "react"

const STORAGE_KEY = "game-sound-enabled"

function getSnapshot() {
  if (typeof window === "undefined") return false
  return localStorage.getItem(STORAGE_KEY) === "true"
}

function getServerSnapshot() {
  return false
}

function subscribe(callback: () => void) {
  window.addEventListener("storage", callback)
  window.addEventListener("local-storage", callback)
  return () => {
    window.removeEventListener("storage", callback)
    window.removeEventListener("local-storage", callback)
  }
}

export function useGameSound() {
  const isSoundEnabled = React.useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot
  )

  const setSoundEnabled = (enabled: boolean) => {
    localStorage.setItem(STORAGE_KEY, String(enabled))
    window.dispatchEvent(new Event("local-storage"))
  }

  return { isSoundEnabled, setSoundEnabled }
}
