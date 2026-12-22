"use client"

import { useEffect, useState, type FormEvent } from "react"
import type { LevelOneAnswerResponse } from "@/contracts/game/api/data/levelOne"
import { gameSoundEvents } from "@/game/ui/sound/gameSoundEventGenerator"
import {
  LEVEL_ONE_FEEDBACK_DURATION_MS,
  levelOneCopy,
} from "@/game/ui/strings/levelOne"

export function useLevelOneAnswer(
  gameId: string,
  onAnswer: (answer: string) => Promise<LevelOneAnswerResponse | null>,
  onPrefetch?: () => Promise<unknown>
) {
  const [answer, setAnswer] = useState("")
  const [answerError, setAnswerError] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<string | null>(null)

  useEffect(() => {
    if (!answerError) return
    const timer = setTimeout(
      () => setAnswerError(null),
      LEVEL_ONE_FEEDBACK_DURATION_MS
    )
    return () => clearTimeout(timer)
  }, [answerError])

  useEffect(() => {
    if (!feedback) return
    const timer = setTimeout(
      () => setFeedback(null),
      LEVEL_ONE_FEEDBACK_DURATION_MS
    )
    return () => clearTimeout(timer)
  }, [feedback])

  async function submitAnswer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const submitted = answer.trim()
    if (!submitted) {
      setAnswerError(levelOneCopy.answerRequired)
      return
    }
    setAnswerError(null)
    const result = await onAnswer(submitted)
    if (!result) return
    if (result.correct) {
      gameSoundEvents.success(gameId)
      setAnswer("")
      setFeedback(levelOneCopy.award(result.award))
      await onPrefetch?.()
    } else {
      gameSoundEvents.failure(gameId)
      setAnswerError(levelOneCopy.incorrect)
    }
  }

  return {
    answer,
    setAnswer,
    answerError,
    feedback,
    dismissFeedback: () => setFeedback(null),
    submitAnswer,
  }
}
