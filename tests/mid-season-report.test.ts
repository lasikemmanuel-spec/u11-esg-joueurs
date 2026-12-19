import { describe, expect, it } from 'vitest'
import type { Convocation, MatchEntry } from '@/lib/convocations'
import type { PublicPlayer } from '@/lib/players'
import type { PlanningEvent } from '@/lib/team-planning-shared'
import type { TrainingAttendanceSession } from '@/lib/training-attendance-shared'
import {
  buildMidSeasonReport,
  describeMatchDayCoverage,
  describeMatchDayNeed,
  formatReportDate,
  formatReportDayMonth,
  formatReportDecimal,
  formatReportIre,
  formatReportPercent,
  getMidSeasonMonths,
  toSeasonIsoDate,
} from '@/lib/mid-season-report'

const player = (number: number): PublicPlayer => ({
  number,
  firstName: `Prénom${number}`,
  lastName: `Nom${number}`,
  position: null,
  transferStatus: null,
})

const convocation = (number: number, matches: Pick<MatchEntry, 'date' | 'status'>[]): Convocation => ({
  number,
  name: `Joueur ${number}`,
  matches: matches.map((match) => ({ ...match, team: 'E1', raw: '' })),
  calledCount: null,
  callUpRate: null,
  presentCount: null,
  presentRate: null,
  absentCount: null,
  absentRate: null,
  notCalledCount: null,
  notCalledRate: null,
  injuredCount: null,
  injuredRate: null,
})

const cohesionEvent = (overrides: Partial<PlanningEvent>): PlanningEvent => ({
  id: '00000000-0000-0000-0000-000000000001',
  date: '2026-10-24',
  endDate: '2026-10-24',
  type: 'cohesion',
  team: 'both',
  title: 'Sortie bowling',
  meetingTime: '',
  startTime: '14:00',
  endTime: '17:00',
  location: 'Bowling de Lesquin',
  notes: '',
  status: 'confirmed',
  ...overrides,
})

const emptyInput = {
  rosterPlayers: [player(1), player(2), player(3), player(4)],
  trainingAttendance: [] as TrainingAttendanceSession[],
  convocations: [] as Convocation[],
  cohesionDays: [],
  cohesionEvents: [] as PlanningEvent[],
  today: '2026-12-19',
}

describe('toSeasonIsoDate', () => {
  it('reads the date formats used in the sheet', () => {
    expect(toSeasonIsoDate('2026-10-05')).toBe('2026-10-05')
    expect(toSeasonIsoDate('5/10/2026')).toBe('2026-10-05')
    expect(toSeasonIsoDate('05.10.26')).toBe('2026-10-05')
  })

  it('guesses the season year when the sheet omits it', () => {
    expect(toSeasonIsoDate('12/10')).toBe('2026-10-12')
    expect(toSeasonIsoDate('15/01')).toBe('2027-01-15')
  })

  it('rejects text and impossible dates', () => {
    expect(toSeasonIsoDate('Date')).toBeNull()
    expect(toSeasonIsoDate('31/11/2026')).toBeNull()
  })
})

describe('getMidSeasonMonths', () => {
  it('lists September to December with French labels', () => {
    expect(getMidSeasonMonths()).toEqual([
      { key: '2026-09', label: 'Septembre' },
      { key: '2026-10', label: 'Octobre' },
      { key: '2026-11', label: 'Novembre' },
      { key: '2026-12', label: 'Décembre' },
    ])
  })
})

describe('buildMidSeasonReport · entraînements', () => {
  const trainingAttendance: TrainingAttendanceSession[] = [
    { date: '2026-09-02', playerStatuses: { 1: 'P', 2: 'P', 3: 'AJ', 4: 'P' } },
    { date: '2026-09-09', playerStatuses: { 1: 'P', 2: 'AI', 3: 'P', 4: 'B' } },
    { date: '2026-09-16', playerStatuses: {}, cancellation: { date: '2026-09-16', reason: 'Pluie' } as never },
    { date: '2026-10-07', playerStatuses: { 1: 'P', 2: 'P', 3: 'AJ', 4: 'E' } },
    { date: '2026-10-14', playerStatuses: {} },
    { date: '2026-08-26', playerStatuses: { 1: 'P', 2: 'P', 3: 'P', 4: 'P' } },
    { date: '2026-12-23', playerStatuses: { 1: 'P', 2: 'P', 3: 'P', 4: 'P' } },
  ]
  const report = buildMidSeasonReport({ ...emptyInput, trainingAttendance })

  it('counts held and cancelled sessions per month within the period', () => {
    const [september, october, november, december] = report.training.months
    expect(september).toMatchObject({ sessions: 2, cancelled: 1, present: 5, counted: 7, rate: 71, averagePresent: 2.5 })
    expect(october).toMatchObject({ sessions: 1, cancelled: 0, present: 2, counted: 3, rate: 67 })
    expect(november).toMatchObject({ sessions: 0, rate: null, averagePresent: null })
    expect(december).toMatchObject({ sessions: 0, rate: null })
  })

  it('sums the period and shares how many absences were notified', () => {
    expect(report.training).toMatchObject({
      sessions: 3,
      cancelled: 1,
      present: 7,
      counted: 10,
      rate: 70,
      averagePresent: 2.3,
      notifiedAbsenceRate: 67,
    })
  })

  it('groups players by attendance level without naming them', () => {
    // Joueur 1 : 3/3, joueur 2 : 2/3, joueur 3 : 1/3, joueur 4 : 1/1.
    expect(report.training.distribution).toEqual({ high: 2, medium: 1, low: 1, noData: 0 })
  })
})

describe('buildMidSeasonReport · matchs', () => {
  const convocationWithTeams = (number: number, matches: Pick<MatchEntry, 'date' | 'status' | 'team'>[]): Convocation => ({
    ...convocation(number, []),
    matches: matches.map((match) => ({ ...match, raw: '' })),
  })

  it('counts present and absent players against the whole squad for each match day', () => {
    const report = buildMidSeasonReport({
      ...emptyInput,
      convocations: [
        convocationWithTeams(1, [{ date: '03/10/2026', status: 'present', team: 'E1' }, { date: '07/11/2026', status: 'present', team: 'E1' }]),
        convocationWithTeams(2, [{ date: '03/10/2026', status: 'calledAbsent', team: 'E2' }, { date: '07/11/2026', status: 'present', team: 'E1' }]),
        convocationWithTeams(3, [{ date: '03/10/2026', status: 'notCalled', team: null }, { date: '07/11/2026', status: 'injured', team: null }]),
        convocationWithTeams(4, [{ date: '03/10/2026', status: 'absent', team: null }, { date: '09/01/2027', status: 'present', team: 'E1' }]),
      ],
    })

    expect(report.matches.days.map(({ date, teams, present, absent }) => ({ date, teams, present, absent }))).toEqual([
      { date: '2026-10-03', teams: ['E1', 'E2'], present: 1, absent: 3 },
      { date: '2026-11-07', teams: ['E1'], present: 2, absent: 2 },
    ])
    expect(report.matches).toMatchObject({ matchDays: 2, averagePresent: 1.5, averageAbsent: 2.5, playersWhoPlayed: 2 })
  })

  it('needs 11 players per team in championship, 12 in friendly games, none in tournaments', () => {
    const players = Array.from({ length: 27 }, (_, index) => player(index + 1))
    const day = (date: string, presentPlayers: number, team: 'E1' | 'E2' | 'E1+E2') => players.map((_, index) => ({
      date,
      status: index < presentPlayers ? 'present' as const : 'notCalled' as const,
      team: index < presentPlayers ? team : null,
    }))
    const report = buildMidSeasonReport({
      ...emptyInput,
      rosterPlayers: players,
      convocations: players.map((item, index) => convocationWithTeams(item.number, [
        day('03/10/2026', 20, index % 2 === 0 ? 'E1' : 'E2')[index],
        day('10/10/2026', 23, index % 2 === 0 ? 'E1' : 'E2')[index],
        day('17/10/2026', 14, 'E1+E2')[index],
      ])),
      matchTypes: {
        E1: [
          { date: '03/10/2026', type: 'Championnat District' },
          { date: '10/10/2026', type: 'Match amical' },
          { date: '17/10/2026', type: 'Tournoi de Seclin' },
        ],
        E2: [
          { date: '03/10/2026', type: 'Championnat' },
          { date: '10/10/2026', type: 'Championnat' },
        ],
      },
    })

    expect(report.matches.days).toEqual([
      { date: '2026-10-03', teams: ['E1', 'E2'], competitions: ['Championnat'], present: 20, absent: 7, needed: 22, neededPerTeam: [11, 11], missing: 2 },
      { date: '2026-10-10', teams: ['E1', 'E2'], competitions: ['Amical', 'Championnat'], present: 23, absent: 4, needed: 23, neededPerTeam: [12, 11], missing: 0 },
      { date: '2026-10-17', teams: ['E1', 'E2'], competitions: ['Tournoi'], present: 14, absent: 13, needed: null, neededPerTeam: [], missing: null },
    ])
    expect(report.matches).toMatchObject({ daysWithNeed: 2, completeDays: 1 })
    expect(report.matches.bestDay?.date).toBe('2026-10-10')
    expect(report.matches.days.map(describeMatchDayNeed)).toEqual([
      'Besoin : 22 joueurs (2 équipes × 11)',
      'Besoin : 23 joueurs (12 + 11)',
      'Tournoi : pas d’effectif fixe',
    ])
    expect(report.matches.days.map(describeMatchDayCoverage)).toEqual(['Il manquait 2 joueurs', 'Effectif complet', ''])
  })

  it('counts players left as « Convoqué » as present and « Convoqué absent » as absent', () => {
    // Cas réel du 12 décembre : 18 convoqués venus, 2 convoqués absents, la ligne « Nb présents » disait 20.
    const players = Array.from({ length: 28 }, (_, index) => player(index + 1))
    const statuses: Pick<MatchEntry, 'status' | 'team'>[] = [
      ...Array.from({ length: 10 }, () => ({ status: 'called' as const, team: 'E1' })),
      ...Array.from({ length: 8 }, () => ({ status: 'called' as const, team: 'E2' })),
      { status: 'calledAbsent', team: 'E1' },
      { status: 'calledAbsent', team: 'E2' },
      ...Array.from({ length: 4 }, () => ({ status: 'absent' as const, team: null })),
      { status: 'notCalled', team: null },
      { status: 'notCalled', team: null },
      { status: 'exempt', team: null },
      { status: 'noLicense', team: null },
    ]
    const report = buildMidSeasonReport({
      ...emptyInput,
      rosterPlayers: players,
      convocations: players.map((item, index) => convocationWithTeams(item.number, [{ date: '12/12/2026', ...statuses[index] }])),
      matchTypes: { E1: [{ date: '12/12/2026', type: 'Championnat' }], E2: [{ date: '12/12/2026', type: 'Championnat' }] },
    })

    expect(report.matches.days[0]).toMatchObject({ present: 18, absent: 10, needed: 22, missing: 4 })
    expect(report.matches.playersWhoPlayed).toBe(18)
  })
})

describe('buildMidSeasonReport · cohésion', () => {
  it('merges planning details with the present count from the sheet', () => {
    const report = buildMidSeasonReport({
      ...emptyInput,
      cohesionDays: [
        { date: '24/10/2026', presentCount: 3 },
        { date: '14/11/2026', title: 'Laser game', presentCount: 4 },
        { date: '05/12/2026', presentCount: 0 },
        { date: '20/12/2026', presentCount: 5 },
      ],
      cohesionEvents: [
        cohesionEvent({}),
        cohesionEvent({ id: '00000000-0000-0000-0000-000000000002', date: '2026-12-20', endDate: '2026-12-20', title: 'Goûter de Noël', location: 'Club-house' }),
        cohesionEvent({ id: '00000000-0000-0000-0000-000000000003', date: '2026-11-28', endDate: '2026-11-28', status: 'cancelled' }),
        cohesionEvent({ id: '00000000-0000-0000-0000-000000000004', date: '2026-11-21', endDate: '2026-11-21', team: 'educators' }),
      ],
    })

    expect(report.cohesion.moments).toEqual([
      { date: '2026-10-24', title: 'Sortie bowling', location: 'Bowling de Lesquin', presentCount: 3, registeredCount: null, rate: 75, upcoming: false },
      { date: '2026-11-14', title: 'Laser game', location: '', presentCount: 4, registeredCount: null, rate: 100, upcoming: false },
      { date: '2026-12-20', title: 'Goûter de Noël', location: 'Club-house', presentCount: null, registeredCount: 5, rate: null, upcoming: true },
    ])
    expect(report.cohesion).toMatchObject({ held: 2, totalParticipations: 7, averagePresent: 3.5, averageRate: 88 })
  })
})

describe('buildMidSeasonReport · IRE', () => {
  const stats = (number: number, ire: number | null, matchesCalled: number | null = 5) => ({
    number, name: '', trainingRate: null, matchesCalled, callUpRate: null, starts: null, subs: null,
    minutes: null, goals: null, assists: null, ire,
  })

  it('groups players by convocation balance and averages the measured IRE', () => {
    const report = buildMidSeasonReport({
      ...emptyInput,
      playerStats: [stats(1, 1), stats(2, 0.9), stats(3, 1.1), stats(4, 0.75), stats(5, 1.3), stats(6, null), stats(7, 1.2, 0)],
    })

    expect(report.ire).toEqual({ fair: 3, under: 1, over: 1, none: 2, average: 1.01 })
  })

  it('has no average without measured players', () => {
    expect(buildMidSeasonReport(emptyInput).ire).toEqual({ fair: 0, under: 0, over: 0, none: 0, average: null })
  })
})

describe('formats du bilan', () => {
  it('writes French numbers and dates', () => {
    expect(formatReportPercent(71)).toBe('71 %')
    expect(formatReportPercent(null)).toBe('—')
    expect(formatReportDecimal(2.3)).toBe('2,3')
    expect(formatReportDecimal(12)).toBe('12')
    expect(formatReportIre(1.054)).toBe('1,05')
    expect(formatReportIre(null)).toBe('—')
    expect(formatReportDayMonth('2026-09-05')).toBe('5/09')
    expect(formatReportDate('2026-10-24')).toBe('24 octobre 2026')
    expect(formatReportDate('2026-10-24', true)).toBe('samedi 24 octobre 2026')
  })
})

describe('buildMidSeasonReport · période', () => {
  it('stops the data at today while the period is still running', () => {
    expect(buildMidSeasonReport(emptyInput).dataUntil).toBe('2026-12-19')
    expect(buildMidSeasonReport({ ...emptyInput, today: '2027-02-01' }).dataUntil).toBe('2026-12-31')
  })
})
