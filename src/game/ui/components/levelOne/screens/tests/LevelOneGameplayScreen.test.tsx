import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { GameReadResponse } from "@/contracts/game/api/data/game"
import type { LobbyIdentity } from "@/game/ui/state/hooks/lobby/useLobbyController"
import type {
  LevelOneActiveLyric,
  LevelOneAnswerResponse,
  LevelOnePassResponse,
} from "@/contracts/game/api/data/levelOne"
import { LevelOneGameplayScreen } from "@/game/ui/components/levelOne/screens/LevelOneGameplayScreen"
import { gameSoundEvents } from "@/game/ui/sound/gameSoundEventGenerator"

describe("LevelOneGameplayScreen", () => {
  const originalMatchMedia = window.matchMedia
  afterEach(() => {
    cleanup()
    vi.useRealTimers()
    vi.restoreAllMocks()
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      value: originalMatchMedia,
    })
  })

  const TEST_FIXTURES = {
    identity: {
      playerId: "player-1",
      name: "Alex",
      teamId: "team-1",
    } as LobbyIdentity,
  } as const

  function snapshot(
    roundEndsAt: string,
    activeLyric: LevelOneActiveLyric | null = null
  ): GameReadResponse {
    return {
      game: {
        gameId: "game-1",
        name: "Game",
        revision: 1,
        createdAt: "2026-12-12T12:00:00.000Z",
        currentLevel: 1,
        recipients: [],
      },
      teams: [
        { teamId: "team-1", name: "North", color: "#991b1b", score: 150 },
      ],
      players: [
        TEST_FIXTURES.identity,
        { playerId: "player-2", name: "Sam", teamId: "team-1" },
      ],
      lobby: { readinessByPlayerId: {} },
      levels: {
        1: {
          roundStatus: "level_in_progress",
          roundStartedAt: "2026-12-12T12:00:00.000Z",
          roundEndsAt,
          readinessByPlayerId: {
            "player-1": false,
            "player-2": false,
          },
          players: {
            "player-1": {
              activeLyric,
              passedQueue: [],
              answeredLyricIds: ["lyric-1"],
            },
            "player-2": {
              activeLyric: {
                id: "lyric-2",
                title: "Carol",
                prompt: "___ on a midnight clear",
                drawnAt: "2026-12-12T12:00:10.000Z",
              },
              passedQueue: [],
              answeredLyricIds: ["lyric-1", "lyric-2"],
            },
          },
          passedLyricsByTeamId: { "team-1": [] },
          passedAnyByTeamId: { "team-1": false },
          completedAt: null,
          completionBonusAwardedByTeamId: { "team-1": false },
        },
      },
    }
  }

  describe("after the round deadline has passed", () => {
    beforeEach(() => {
      vi.useFakeTimers()
      vi.setSystemTime(new Date("2026-12-12T12:02:01.000Z"))
      render(
        <LevelOneGameplayScreen
          gameId="game-1"
          snapshot={snapshot("2026-12-12T12:02:00.000Z")}
          identity={TEST_FIXTURES.identity}
          serverOffsetMs={0}
          inFlight={false}
          mutationError={null}
          onDraw={vi.fn().mockResolvedValue({ activeLyric: null })}
          onPass={vi.fn().mockResolvedValue(null)}
          onAnswer={vi.fn().mockResolvedValue(null)}
        />
      )
    })

    it("renders round-complete text instead of 0 seconds remaining", () => {
      expect(screen.getByText("Round complete")).toBeTruthy()
    })
  })

  describe("with an active lyric", () => {
    beforeEach(() => {
      vi.useFakeTimers()
      vi.setSystemTime(new Date("2026-12-12T12:00:15.000Z"))
      render(
        <LevelOneGameplayScreen
          gameId="game-1"
          snapshot={snapshot("2026-12-12T12:02:00.000Z", {
            id: "lyric-1",
            title: "Silent Night",
            prompt: "Sleep in heavenly ___",
            drawnAt: "2026-12-12T12:00:10.000Z",
          })}
          identity={TEST_FIXTURES.identity}
          serverOffsetMs={0}
          inFlight={false}
          mutationError={null}
          onDraw={vi.fn().mockResolvedValue({ activeLyric: null })}
          onPass={vi.fn().mockResolvedValue(null)}
          onAnswer={vi.fn().mockResolvedValue(null)}
        />
      )
    })

    it("renders the active lyric prompt", () => {
      expect(screen.getByText("Sleep in heavenly ___")).toBeTruthy()
    })

    it("shows the team score in the player stats header without wrapping", () => {
      const stats = screen.getByLabelText("Player lyric stats")
      expect(stats.textContent).toContain("Team score: 150")
      expect(stats.children[1]?.className).toContain("min-w-28")
      expect(stats.children[1]?.className).toContain("whitespace-nowrap")
    })

    it("renders Answer and Pass actions", () => {
      expect(screen.getByRole("button", { name: "Answer" })).toBeTruthy()
      expect(screen.getByRole("button", { name: "Pass" })).toBeTruthy()
    })

    it("focuses the answer input when a lyric is drawn", () => {
      expect(screen.getByLabelText("Your answer")).toBe(document.activeElement)
    })

    describe("when the viewport is mobile", () => {
      beforeEach(() => {
        cleanup()
        vi.spyOn(window, "scrollTo").mockImplementation(() => undefined)
        Object.defineProperty(window, "matchMedia", {
          configurable: true,
          value: vi.fn((query: string) => ({
            matches: query.includes("max-width: 639px"),
            media: query,
            onchange: null,
            addEventListener: vi.fn(),
            removeEventListener: vi.fn(),
            addListener: vi.fn(),
            removeListener: vi.fn(),
            dispatchEvent: vi.fn(),
          })),
        })

        render(
          <LevelOneGameplayScreen
            gameId="game-1"
            snapshot={snapshot("2026-12-12T12:02:00.000Z", {
              id: "lyric-mobile",
              title: "Silent Night",
              prompt: "All is calm, all is ___",
              drawnAt: "2026-12-12T12:00:10.000Z",
            })}
            identity={TEST_FIXTURES.identity}
            serverOffsetMs={0}
            inFlight={false}
            mutationError={null}
            onDraw={vi.fn().mockResolvedValue({ activeLyric: null })}
            onPass={vi.fn().mockResolvedValue(null)}
            onAnswer={vi.fn().mockResolvedValue(null)}
          />
        )
      })

      it("focuses the lyric instead of the answer input", () => {
        expect(
          screen.getByRole("heading", { name: "All is calm, all is ___" })
        ).toBe(document.activeElement)
        expect(screen.getByLabelText("Your answer")).not.toBe(
          document.activeElement
        )
      })
    })

    it("plays a typing sound when the answer changes", () => {
      const typingSound = vi.spyOn(gameSoundEvents, "typing")
      fireEvent.change(screen.getByLabelText("Your answer"), {
        target: { value: "peace" },
      })
      expect(typingSound).toHaveBeenCalledWith("game-1")
    })

    it("shows the bonus forfeiture warning when the team has not passed", () => {
      fireEvent.click(screen.getByRole("button", { name: "Pass" }))
      expect(
        screen.getByText(/forfeits the team's \+500 zero-pass completion bonus/)
      ).toBeTruthy()
    })

    it("opens pass confirmation without passing immediately", () => {
      fireEvent.click(screen.getByRole("button", { name: "Pass" }))
      expect(
        screen.getByRole("dialog", { name: "Pass this lyric?" })
      ).toBeTruthy()
    })

    it("shows the live numeric speed tier", () => {
      expect(
        screen.getByText(/105 points|100 points|125 points|150 points/)
      ).toBeTruthy()
    })
  })

  describe("when a server update fails", () => {
    beforeEach(() => {
      vi.spyOn(window, "scrollTo").mockImplementation(() => undefined)
      render(
        <LevelOneGameplayScreen
          gameId="game-1"
          snapshot={snapshot("2026-12-12T12:02:00.000Z", {
            id: "lyric-1",
            title: "Silent Night",
            prompt: "Sleep in heavenly ___",
            drawnAt: "2026-12-12T12:00:10.000Z",
          })}
          identity={TEST_FIXTURES.identity}
          serverOffsetMs={0}
          inFlight={false}
          mutationError="Could not update."
          onDraw={vi.fn().mockResolvedValue({ activeLyric: null })}
          onPass={vi.fn().mockResolvedValue(null)}
          onAnswer={vi.fn().mockResolvedValue(null)}
        />
      )
    })

    it("shows the update notice as a modal", () => {
      expect(screen.getByRole("dialog", { name: "Game update" })).toBeTruthy()
    })

    describe("when the notice is touched", () => {
      beforeEach(() => {
        fireEvent.click(
          screen.getByRole("button", { name: "Could not update." })
        )
      })

      it("dismisses the notice", () => {
        expect(screen.queryByRole("dialog", { name: "Game update" })).toBeNull()
      })
    })
  })

  describe("when a correct answer is submitted", () => {
    let onAnswer: (answer: string) => Promise<LevelOneAnswerResponse | null>

    beforeEach(async () => {
      vi.useFakeTimers()
      vi.setSystemTime(new Date("2026-12-12T12:00:15.000Z"))
      vi.spyOn(window, "scrollTo").mockImplementation(() => undefined)
      onAnswer = vi
        .fn<(answer: string) => Promise<LevelOneAnswerResponse | null>>()
        .mockResolvedValue({
          correct: true,
          award: 105,
          teamScore: 255,
          tier: "lime",
        })
      render(
        <LevelOneGameplayScreen
          gameId="game-1"
          snapshot={snapshot("2026-12-12T12:02:00.000Z", {
            id: "lyric-1",
            title: "Silent Night",
            prompt: "Sleep in heavenly ___",
            drawnAt: "2026-12-12T12:00:10.000Z",
          })}
          identity={TEST_FIXTURES.identity}
          serverOffsetMs={0}
          inFlight={false}
          mutationError={null}
          onDraw={vi.fn().mockResolvedValue({ activeLyric: null })}
          onPass={vi.fn().mockResolvedValue(null)}
          onAnswer={onAnswer}
        />
      )
      await act(async () => {
        fireEvent.change(screen.getByLabelText("Your answer"), {
          target: { value: "peace" },
        })
        fireEvent.click(screen.getByRole("button", { name: "Answer" }))
        await Promise.resolve()
      })
    })

    it("submits the answer and shows modal feedback", () => {
      expect(onAnswer).toHaveBeenCalledWith("peace")
      const dialog = screen.getByRole("dialog", { name: "Correct!" })
      expect(dialog.textContent).toContain("105 points")
      expect(window.scrollTo).toHaveBeenCalledWith({
        top: 0,
        behavior: "smooth",
      })
    })

    describe("when the score modal is touched", () => {
      beforeEach(() => {
        fireEvent.click(
          screen.getByRole("button", { name: /105 points awarded/ })
        )
      })

      it("dismisses the modal", () => {
        expect(screen.queryByRole("dialog", { name: "Correct!" })).toBeNull()
      })
    })

    describe("after 750 milliseconds", () => {
      beforeEach(() => {
        act(() => vi.advanceTimersByTime(750))
      })

      it("dismisses the modal", () => {
        expect(screen.queryByRole("dialog", { name: "Correct!" })).toBeNull()
      })
    })

    it("uses a high-contrast answer field", () => {
      const input = screen.getByLabelText("Your answer")
      expect(input.className).toContain("border-2")
      expect(input.className).toContain("bg-background")
    })
  })

  describe("when an incorrect answer is submitted", () => {
    beforeEach(async () => {
      vi.useFakeTimers()
      vi.setSystemTime(new Date("2026-12-12T12:00:15.000Z"))
      render(
        <LevelOneGameplayScreen
          gameId="game-1"
          snapshot={snapshot("2026-12-12T12:02:00.000Z", {
            id: "lyric-1",
            title: "Silent Night",
            prompt: "Sleep in heavenly ___",
            drawnAt: "2026-12-12T12:00:10.000Z",
          })}
          identity={TEST_FIXTURES.identity}
          serverOffsetMs={0}
          inFlight={false}
          mutationError={null}
          onDraw={vi.fn().mockResolvedValue({ activeLyric: null })}
          onPass={vi.fn().mockResolvedValue(null)}
          onAnswer={vi.fn().mockResolvedValue({
            correct: false,
            award: 0,
            teamScore: 150,
            tier: null,
          })}
        />
      )
      await act(async () => {
        fireEvent.change(screen.getByLabelText("Your answer"), {
          target: { value: "wrong" },
        })
        fireEvent.click(screen.getByRole("button", { name: "Answer" }))
        await Promise.resolve()
      })
    })

    it("shows inline wrong-answer feedback and preserves the input", () => {
      expect(screen.getByRole("alert").textContent).toContain("Not quite")
      expect(
        (screen.getByLabelText("Your answer") as HTMLInputElement).value
      ).toBe("wrong")
    })
  })

  describe("when Pass is confirmed", () => {
    let onPass: () => Promise<LevelOnePassResponse | null>

    beforeEach(() => {
      vi.useFakeTimers()
      vi.setSystemTime(new Date("2026-12-12T12:00:15.000Z"))
      onPass = vi
        .fn<() => Promise<LevelOnePassResponse | null>>()
        .mockResolvedValue({
          activeLyric: null,
          queuedForPlayerId: "player-2",
          droppedDuplicate: false,
        })
      render(
        <LevelOneGameplayScreen
          gameId="game-1"
          snapshot={snapshot("2026-12-12T12:02:00.000Z", {
            id: "lyric-1",
            title: "Silent Night",
            prompt: "Sleep in heavenly ___",
            drawnAt: "2026-12-12T12:00:10.000Z",
          })}
          identity={TEST_FIXTURES.identity}
          serverOffsetMs={0}
          inFlight={false}
          mutationError={null}
          onDraw={vi.fn().mockResolvedValue({ activeLyric: null })}
          onPass={onPass}
          onAnswer={vi.fn().mockResolvedValue(null)}
        />
      )
      fireEvent.click(screen.getByRole("button", { name: "Pass" }))
      fireEvent.click(screen.getByRole("button", { name: "Pass lyric" }))
    })

    it("calls the pass mutation after confirmation", () => {
      expect(onPass).toHaveBeenCalledOnce()
    })
  })

  describe("on a compact teammate status layout", () => {
    beforeEach(() => {
      vi.useFakeTimers()
      vi.setSystemTime(new Date("2026-12-12T12:00:30.000Z"))
      render(
        <LevelOneGameplayScreen
          gameId="game-1"
          snapshot={snapshot("2026-12-12T12:02:00.000Z")}
          identity={TEST_FIXTURES.identity}
          serverOffsetMs={0}
          inFlight={false}
          mutationError={null}
          onDraw={vi.fn().mockResolvedValue({ activeLyric: null })}
          onPass={vi.fn().mockResolvedValue(null)}
          onAnswer={vi.fn().mockResolvedValue(null)}
        />
      )
    })

    it("shows player and partner solved counts", () => {
      expect(screen.getByLabelText("Player lyric stats")).toBeTruthy()
      expect(screen.getByText(/You:\s*1/)).toBeTruthy()
      expect(screen.getByText(/Sam:\s*2/)).toBeTruthy()
    })
  })
})
