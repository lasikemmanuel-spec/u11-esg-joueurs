import { describe, expect, it } from 'vitest'
import {
  addDays,
  canRecordTrainingAttendance,
  describeCalendarDay,
  formatEventDateRange,
  formatPlanningPeriod,
  getEventAttendance,
  getEventEndDate,
  getEventsOnDate,
  isSecretSantaEvent,
  orderMonthsFromCurrent,
  sortEvents,
  toDateKey,
  toggleEventTypes,
} from '@/lib/team-planning-display'
import type { PlanningCardEvent } from '@/lib/team-planning-match-events'

function event(overrides: Partial<PlanningCardEvent> = {}): PlanningCardEvent {
  return {
    id: 'e-1',
    date: '2026-12-19',
    endDate: '2026-12-19',
    type: 'training',
    team: 'both',
    title: 'Entraînement',
    meetingTime: '',
    startTime: '10:00',
    endTime: '11:30',
    location: 'Stade de Genech',
    notes: '',
    status: 'confirmed',
    ...overrides,
  }
}

describe('dates du planning', () => {
  it('formate une date locale en AAAA-MM-JJ', () => {
    expect(toDateKey(new Date(2026, 0, 5, 23, 30))).toBe('2026-01-05')
  })

  it('ajoute des jours en changeant de mois et d’année', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02')
    expect(addDays('2027-03-01', -1)).toBe('2027-02-28')
  })

  it('termine le lendemain un événement qui finit avant de commencer', () => {
    expect(getEventEndDate('2026-12-19', 'meeting', '20:00', '00:30')).toBe('2026-12-20')
    expect(getEventEndDate('2026-12-19', 'meeting', '20:00', '22:00')).toBe('2026-12-19')
  })

  it('garde la date de début pour un tournoi ou des horaires incomplets', () => {
    expect(getEventEndDate('2026-12-19', 'tournament', '20:00', '08:00')).toBe('2026-12-19')
    expect(getEventEndDate('2026-12-19', 'training', '', '08:00')).toBe('2026-12-19')
    expect(getEventEndDate('', 'training', '20:00', '08:00')).toBe('')
  })

  it('décrit la période affichée selon la vue', () => {
    expect(formatPlanningPeriod('week', '2026-12-14', '2026-12-20')).toBe('14 déc. – 20 déc. 2026')
    expect(formatPlanningPeriod('month', '2026-12-01', '2026-12-31')).toBe('décembre 2026')
    expect(formatPlanningPeriod('year', '2026-09-01', '2027-06-30')).toBe('2026–2027')
  })

  it('ajoute l’année de fin seulement quand elle change', () => {
    expect(formatEventDateRange('2026-12-19', '2026-12-20')).toBe('Du 19 déc. au 20 déc.')
    expect(formatEventDateRange('2026-12-31', '2027-01-01')).toBe('Du 31 déc. au 1 janv. 2027')
  })
})

describe('événements d’un jour', () => {
  it('montre un tournoi sur plusieurs jours à chacune de ses dates', () => {
    const tournament = event({ type: 'tournament', date: '2026-12-19', endDate: '2026-12-20' })

    expect(getEventsOnDate([tournament], '2026-12-19')).toEqual([tournament])
    expect(getEventsOnDate([tournament], '2026-12-20')).toEqual([tournament])
    expect(getEventsOnDate([tournament], '2026-12-21')).toEqual([])
  })

  it('ne montre une soirée qui finit après minuit que le jour où elle commence', () => {
    const party = event({ type: 'cohesion', date: '2026-12-19', endDate: '2026-12-20', startTime: '20:00', endTime: '00:30' })

    expect(getEventsOnDate([party], '2026-12-19')).toEqual([party])
    expect(getEventsOnDate([party], '2026-12-20')).toEqual([])
  })

  it('décrit un jour pour les lecteurs d’écran', () => {
    expect(describeCalendarDay('2026-12-19', [])).toEqual({
      ariaLabel: 'samedi 19 décembre, aucun événement',
      title: 'samedi 19 décembre',
    })
    expect(describeCalendarDay('2026-12-19', [{ title: 'Match' }, { title: 'Goûter' }])).toEqual({
      ariaLabel: 'samedi 19 décembre, 2 événements : Match, Goûter',
      title: 'Match, Goûter',
    })
  })
})

describe('liste et filtres', () => {
  it('trie par date puis par heure de début', () => {
    const late = event({ id: 'tard', startTime: '18:00' })
    const early = event({ id: 'tot', startTime: '09:00' })
    const before = event({ id: 'veille', date: '2026-12-18', startTime: '20:00' })

    expect(sortEvents([late, early, before]).map((item) => item.id)).toEqual(['veille', 'tot', 'tard'])
  })

  it('reconnaît le Secret Santa dans le titre ou les consignes', () => {
    expect(isSecretSantaEvent({ title: 'Goûter de Noël', notes: 'Secret  Santa : 5 € max' })).toBe(true)
    expect(isSecretSantaEvent({ title: 'Goûter de Noël', notes: '' })).toBe(false)
  })

  it('masque un groupe de types quand tous sont affichés, sinon les affiche tous', () => {
    expect(toggleEventTypes(['training', 'meeting', 'cohesion'], ['meeting', 'cohesion'])).toEqual(['training'])
    expect(toggleEventTypes(['training', 'meeting'], ['meeting', 'cohesion'])).toEqual(['training', 'meeting', 'cohesion'])
  })

  it('commence la saison au mois en cours', () => {
    const months = ['2026-09-01', '2026-10-01', '2026-11-01', '2026-12-01', '2027-01-01']

    expect(orderMonthsFromCurrent(months, '2026-12-17')).toEqual([
      '2026-12-01', '2027-01-01', '2026-09-01', '2026-10-01', '2026-11-01',
    ])
    expect(orderMonthsFromCurrent(months, '2027-08-01')).toEqual(months)
  })
})

describe('présences aux entraînements', () => {
  it('n’ouvre la feuille de présence que pour un entraînement maintenu de la saison', () => {
    expect(canRecordTrainingAttendance(event())).toBe(true)
    expect(canRecordTrainingAttendance(event({ status: 'cancelled' }))).toBe(false)
    expect(canRecordTrainingAttendance(event({ type: 'meeting' }))).toBe(false)
    expect(canRecordTrainingAttendance(event({ date: '2026-08-31' }))).toBe(false)
    expect(canRecordTrainingAttendance(event({ date: '2027-07-01' }))).toBe(false)
  })

  it('retrouve les présences de la séance du jour pour un entraînement seulement', () => {
    const players = [7, 10].map((number) => ({
      number, firstName: 'Joueur', lastName: String(number), position: null, transferStatus: null,
    })) as Parameters<typeof getEventAttendance>[2]
    const sessions = [
      { date: '2026-12-12', playerStatuses: { 7: 'AI', 10: 'AI' } },
      { date: '2026-12-19', playerStatuses: { 7: 'P', 10: 'AJ' } },
    ]

    expect(getEventAttendance(event(), sessions, players)).toMatchObject({ present: 1 })
    expect(getEventAttendance(event({ type: 'match' }), sessions, players)).toBeNull()
    expect(getEventAttendance(event({ date: '2026-12-26' }), sessions, players)).toBeNull()
  })
})
