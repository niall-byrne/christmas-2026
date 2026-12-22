"use client"

import { useEffect, useRef } from "react"

export function useLevelOneLyricFocus({
  activeLyricId,
  activeLyricDrawnAt,
  inFlight,
}: {
  activeLyricId: string | null
  activeLyricDrawnAt: string | null
  inFlight: boolean
}) {
  const answerInputRef = useRef<HTMLInputElement>(null)
  const lyricPromptRef = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    if (!activeLyricId || inFlight) return

    const isMobile = window.matchMedia
      ? window.matchMedia("(max-width: 639px), (pointer: coarse)").matches
      : window.innerWidth < 640

    if (isMobile) {
      lyricPromptRef.current?.focus({ preventScroll: true })
      const scrollToTop = () => window.scrollTo({ top: 0, behavior: "smooth" })
      const viewport = window.visualViewport
      scrollToTop()

      const timers = [150, 350].map((delay) =>
        window.setTimeout(scrollToTop, delay)
      )
      viewport?.addEventListener("resize", scrollToTop)

      return () => {
        timers.forEach((timer) => window.clearTimeout(timer))
        viewport?.removeEventListener("resize", scrollToTop)
      }
    } else {
      answerInputRef.current?.focus()
    }
  }, [activeLyricDrawnAt, activeLyricId, inFlight])

  return { answerInputRef, lyricPromptRef }
}
