import { describe, expect, it } from 'vitest'
import type { PublicPlayer } from '@/lib/players'
import type { TrainingAttendanceSession } from '@/lib/training-attendance-shared'
import { getAdjacentTrainingDates, getTrainingDays, getTrainingHistory } from '@/lib/training-history'

const players = [
  { number: 1, firstName: 'Zoé', lastName: 'Martin' },
  { number: 11, firstName: 'Alex', lastName: 'Démo' },
] as PublicPlayer[]

const sessions = [
  { date: '2026-11-03', playerStatuses: { 1: 'P', 11: 'AI' } },
  { date: '2026-12-01', playerStatuses: { 1: 'B', 11: 'P' } },
  { date: '2026-12-04', playerStatuses: { 1: 'P', 11: 'P' }, cancellation: { date: '2026-12-04', reason: 'Météo', cancelledBy: 'x' } },
  { date: '2026-12-08', playerStatuses: { 1: '', 11: '' } },
] as unknown as TrainingAttendanceSession[]

const planned = [
  { type: 'training', status: 'cancelled', date: '2026-12-11' },
  { type: 'training', status: 'confirmed', date: '2026-12-15' },
] as const

const all = { groups: ['present', 'absent', 'injured', 'exempt', 'cancelled'] as const, query: '', month: '' }
const history = (filters: object) => getTrainingHistory(sessions, players, getTrainingDays(sessions, planned), { ...all, groups: [...all.groups], ...filters })

describe('getTrainingDays', () => {
  const days = getTrainingDays(sessions, [
    { type: 'training', status: 'confirmed', date: '2026-12-01' },
    { type: 'training', status: 'confirmed', date: '2027-01-05' },
    { type: 'training', status: 'cancelled', date: '2027-01-08' },
    { type: 'match', status: 'confirmed', date: '2027-01-09' },
  ])

  it('réunit le classeur et le planning', () => {
    expect(Object.fromEntries(days)).toEqual({
      '2026-11-03': 'recorded',
      '2026-12-01': 'recorded',
      '2026-12-04': 'cancelled',
      '2026-12-08': 'todo',
      '2027-01-05': 'todo',
      '2027-01-08': 'cancelled',
    })
  })

  it('trouve les séances voisines', () => {
    expect(getAdjacentTrainingDates(days, '2026-12-10')).toEqual({ previous: '2026-12-08', next: '2027-01-05' })
    expect(getAdjacentTrainingDates(days, '2026-11-03').previous).toBeNull()
  })
})

describe('getTrainingHistory', () => {
  it('va de la plus récente à la plus ancienne, annulées comprises, sans séance vide', () => {
    expect(history({}).sessions.map((session) => [session.date, session.cancelledReason])).toEqual([
      ['2026-12-11', 'Annulée au planning'],
      ['2026-12-04', 'Météo'],
      ['2026-12-01', undefined],
      ['2026-11-03', undefined],
    ])
  })

  it('ne garde que les statuts choisis mais compte tous les autres', () => {
    const result = history({ groups: ['absent'] })
    expect(result.sessions.map((session) => session.date)).toEqual(['2026-11-03'])
    expect(result.sessions[0].players.map(({ player }) => player.number)).toEqual([11])
    expect(result.totals).toEqual({ present: 2, absent: 1, injured: 1, exempt: 0, cancelled: 2 })
  })

  it('filtre par joueur et par mois', () => {
    const result = history({ groups: ['injured'], query: 'zoe', month: '2026-12' })
    expect(result.sessions).toHaveLength(1)
    expect(result.totals).toEqual({ present: 0, absent: 0, injured: 1, exempt: 0, cancelled: 2 })
  })
})
