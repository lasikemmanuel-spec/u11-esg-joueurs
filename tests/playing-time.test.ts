import { describe, expect, it } from 'vitest'
import type { MatchSheetEntry } from '@/lib/match-results'
import { buildSeasonPlayingTime, withMatchSheetMinutes } from '@/lib/playing-time'

function entry(minutes: Record<number, number>, extra: Partial<MatchSheetEntry> = {}): MatchSheetEntry {
  return {
    team: 'E1',
    slotColumn: 2,
    date: '12/09/2026',
    opponent: 'Adversaire FC',
    competition: 'Championnat',
    homeAway: 'Domicile',
    kickoffTime: '',
    resultLabel: 'Victoire',
    goalsFor: 1,
    goalsAgainst: 0,
    playerMinutes: Object.entries(minutes).map(([number, value]) => ({ number: Number(number), minutes: value })),
    ...extra,
  }
}

describe('buildSeasonPlayingTime', () => {
  it('fait la moyenne par match, les moins servis en premier', () => {
    const { countedMatches, players } = buildSeasonPlayingTime([
      entry({ 1: 50, 2: 30, 3: 10 }),
      entry({ 1: 40, 2: 20 }, { team: 'E2' }),
    ])

    expect(countedMatches).toBe(2)
    expect(players.map((player) => player.number)).toEqual([3, 2, 1])
    expect(players[0]).toMatchObject({ matches: 1, minutes: 10, average: 10, status: 'under' })
    expect(players[1]).toMatchObject({ matches: 2, minutes: 50, average: 25, status: 'ok' })
    expect(players[2]).toMatchObject({ matches: 2, minutes: 90, average: 45, status: 'ok' })
  })

  it('compte un remplaçant resté à zéro dans la moyenne', () => {
    const { players } = buildSeasonPlayingTime([entry({ 1: 50, 2: 48 }), entry({ 1: 50, 2: 0 })])
    expect(players[0]).toMatchObject({ number: 2, average: 24, status: 'under' })
  })

  it('ignore les matchs sans minutes, annulés et les entraînements', () => {
    const result = buildSeasonPlayingTime([
      entry({}),
      entry({ 1: 0 }),
      entry({ 1: 50 }, { resultLabel: 'Annulé' }),
      entry({ 1: 50 }, { competition: 'Entraînement' }),
    ])
    expect(result).toEqual({ countedMatches: 0, players: [] })
  })
})

describe('withMatchSheetMinutes', () => {
  const stats = (number: number) => ({
    number, name: 'Joueur', trainingRate: null, matchesCalled: 13, callUpRate: null,
    starts: 7, subs: 5, minutes: 290, goals: 0, assists: 0, ire: null,
  })

  it('remplace les minutes du classeur par celles des feuilles de match', () => {
    const players = withMatchSheetMinutes([stats(1), stats(2)], [entry({ 1: 40 }), entry({ 1: 35 })])
    expect(players[0]).toMatchObject({ minutes: 75, matchesWithMinutes: 2 })
    expect(players[1]).toEqual(stats(2))
  })
})
