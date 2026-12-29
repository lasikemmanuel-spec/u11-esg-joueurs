import { describe, expect, it } from 'vitest'
import { buildPlayerTimePayload } from '@/lib/tournament-match-form'
import type { TournamentMatchProgress } from '@/lib/tournaments-shared'

const match = {
  id: 'm1', team: 'E1', date: '2026-12-26', stage: 'Poule', kickoffTime: '10:00', opponent: 'Lesquin', periods: 1, minutesPerPeriod: 10,
  goalsFor: 2, goalsAgainst: 0, shootout: null, starters: [5], substitutes: [], playedPlayers: [5, 7], mode: 'manual',
  players: [{ number: 5, minutes: 10, seconds: 600, goals: 2, assists: 0 }, { number: 7, minutes: 3, seconds: 180, goals: 0, assists: 0 }],
} as unknown as TournamentMatchProgress

describe('correction du temps d’un joueur', () => {
  it('ne change que ce joueur et garde ses buts', () => {
    const payload = buildPlayerTimePayload(match, 5, 450)
    expect(payload.players).toContainEqual({ number: 5, minutes: 8, seconds: 450, goals: 2, assists: 0 })
    expect(payload.players).toContainEqual(match.players[1])
    expect(payload).not.toHaveProperty('starters')
  })

  it('retire des participants un joueur remis à zéro hors composition', () => {
    const payload = buildPlayerTimePayload(match, 7, 0)
    expect(payload.playedPlayers).toEqual([5])
    expect(payload.players).toHaveLength(1)
  })

  it('renvoie la composition pour un match suivi en direct', () => {
    expect(buildPlayerTimePayload({ ...match, mode: 'live' }, 5, 450).starters).toEqual([5])
  })
})
