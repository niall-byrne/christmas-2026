"use client"

import { useCallback, useState } from "react"

export function useDisclosure(initiallyOpen = false) {
  const [open, setOpen] = useState(initiallyOpen)

  const show = useCallback(() => setOpen(true), [])
  const hide = useCallback(() => setOpen(false), [])
  const toggle = useCallback(() => setOpen((current) => !current), [])

  return { open, show, hide, toggle }
}
