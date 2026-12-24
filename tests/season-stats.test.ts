import { describe, expect, it } from 'vitest'
import type { MatchSheetEntry } from '@/lib/match-results'
import { getMonthlyAttendance, getTeamResults } from '@/lib/season-stats'

const entry = (date: string, goalsFor: number | null, extra: Partial<MatchSheetEntry> = {}): MatchSheetEntry => ({
  team: 'E1', slotColumn: 2, date, opponent: 'Adversaire FC', competition: 'Championnat', homeAway: 'Domicile',
  kickoffTime: '', resultLabel: '', goalsFor, goalsAgainst: 1, ...extra,
})

describe('getTeamResults', () => {
  it('trie par date et écarte les matchs sans score, annulés ou de l’autre équipe', () => {
    const results = getTeamResults([
      entry('03/10/2026', 0),
      entry('2026-09-12', 3),
      entry('19/09/2026', null),
      entry('26/09/2026', 2, { resultLabel: 'Annulé' }),
      entry('26/09/2026', 2, { team: 'E2' }),
    ], 'E1')
    expect(results.map(({ date, outcome }) => [date, outcome])).toEqual([['2026-09-12', 'win'], ['03/10/2026', 'loss']])
  })
})

describe('getMonthlyAttendance', () => {
  it('ne compte ni les séances futures ni les statuts hors présence', () => {
    const session = (date: string, playerStatuses: Record<number, string>) => ({ date, playerStatuses })
    expect(getMonthlyAttendance([
      session('2026-09-02', { 1: 'P', 2: 'AI' }),
      session('2026-09-09', { 1: 'P', 2: 'B' }),
      session('2026-10-07', { 1: 'P' }),
    ], [1, 2], '2026-09-30')).toEqual([{ month: '2026-09', rate: 67 }])
  })
})
