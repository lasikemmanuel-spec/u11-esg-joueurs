import { describe, expect, it } from 'vitest'
import { createLiveMatchSession } from '@/lib/live-match-shared'
import { buildTournamentLiveContext } from '@/lib/live-match-tournament-context'
import type { TournamentMatch, TournamentWithMatches } from '@/lib/tournaments-shared'

describe('prepared but never started live match', () => {
  it('keeps the playing time typed by hand', () => {
    const manual = {
      id: 'a', matchNumber: 1, starters: [5], substitutes: [], elapsedSeconds: 600,
      players: [{ number: 5, minutes: 10, seconds: 600, goals: 0, assists: 0 }],
      liveSession: createLiveMatchSession({ date: '2026-12-27', team: 'E1', slotColumn: 0, starters: [5], substitutes: [] }),
    } as unknown as TournamentMatch
    const next = { id: 'b', matchNumber: 2 } as TournamentMatch
    const tournament = { convokedPlayers: [5], playersOnPitch: 5, matches: [manual, next] } as unknown as TournamentWithMatches

    expect(buildTournamentLiveContext(tournament, next).previousPlayerTotals[0].minutes).toBe(10)
  })
})
