import { describe, expect, it } from 'vitest'
import {
  addDays,
  buildLiveTarget,
  findCalledPlayers,
  findFirstMatch,
  findPreviousLineup,
  formatMatchScore,
  getAttachableCalendarMatches,
  getTournamentRecord,
  groupMatchesByDay,
  isLineupReady,
  listTournamentDays,
  normalizeDate,
  playerFullName,
  rosterName,
  shortRosterName,
  sortNumbersByFirstName,
  sortTournamentsForDisplay,
  teamLabel,
  todayKey,
  type CalendarMatch,
  type TournamentItem,
} from '@/lib/tournament-display'
import type { TournamentMatchProgress } from '@/lib/tournaments-shared'
import type { PublicPlayer } from '@/lib/players'

function match(overrides: Partial<TournamentMatchProgress> = {}): TournamentMatchProgress {
  return {
    id: 'm-1',
    tournamentId: 't-1',
    matchNumber: 1,
    date: '2026-12-20',
    team: 'E1',
    slotColumn: 0,
    stage: 'Poule',
    kickoffTime: '09:30',
    opponent: 'Templeuve',
    periods: 1,
    minutesPerPeriod: 10,
    resultLabel: 'À jouer',
    goalsFor: null,
    goalsAgainst: null,
    shootout: null,
    starters: [],
    substitutes: [],
    playedPlayers: [],
    elapsedSeconds: 0,
    mode: 'pending',
    isLiveInProgress: false,
    isLiveAwaitingValidation: false,
    players: [],
    ...overrides,
  }
}

function tournament(overrides: Partial<TournamentItem> = {}): TournamentItem {
  return {
    id: 't-1',
    name: 'Tournoi de Noël',
    team: 'E1',
    surface: 'indoor',
    address: '',
    city: 'Genech',
    location: 'Genech',
    meetingTime: '',
    startDate: '2026-12-20',
    endDate: '2026-12-20',
    periods: 1,
    minutesPerPeriod: 10,
    playersOnPitch: 5,
    convokedPlayers: [],
    finalRanking: '',
    createdAt: '2026-12-01T10:00:00.000Z',
    matches: [],
    playerTotals: [],
    ...overrides,
  }
}

function calendarMatch(overrides: Partial<CalendarMatch> = {}): CalendarMatch {
  return {
    date: '2026-12-20',
    team: 'E1',
    slotColumn: 2,
    opponent: 'Cysoing',
    competition: 'Plateau',
    kickoffTime: '10:00',
    ...overrides,
  }
}

describe('dates', () => {
  it('donne la date du jour au format ISO', () => {
    expect(todayKey(new Date(2026, 11, 19, 23, 30))).toBe('2026-12-19')
  })

  it('ajoute des jours, y compris en changeant de mois', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('pas une date', 1)).toBe('pas une date')
  })

  it('lit les dates ISO et françaises', () => {
    expect(normalizeDate('2026-1-5')).toBe('2026-01-05')
    expect(normalizeDate(' 5/1/2026 ')).toBe('2026-01-05')
    expect(normalizeDate('20.12.2026')).toBe('2026-12-20')
    expect(normalizeDate('samedi')).toBe('')
  })

  it('liste les jours du tournoi, 14 au plus', () => {
    expect(listTournamentDays('2026-12-20', '2026-12-21')).toEqual(['2026-12-20', '2026-12-21'])
    expect(listTournamentDays('2026-12-21', '2026-12-20')).toEqual(['2026-12-21'])
    expect(listTournamentDays('2026-12-01', '2026-12-31')).toHaveLength(14)
  })
})

describe('noms', () => {
  const camille = { firstName: 'Camille', lastName: 'Test' }

  it('affiche seulement le prénom des joueurs, ou leur numéro hors effectif', () => {
    expect(playerFullName(camille, 7)).toBe('Camille')
    expect(playerFullName(undefined, 7)).toBe('N° 7')
    expect(rosterName(undefined, 7)).toBe('N°7')
    expect(shortRosterName(camille, 7)).toBe('Camille')
  })

  it('trie les numéros par prénom, puis par numéro', () => {
    const players = new Map<number, PublicPlayer>([
      [4, { number: 4, firstName: 'Zoé', lastName: 'A', position: '', transferStatus: null }],
      [9, { number: 9, firstName: 'Adam', lastName: 'B', position: '', transferStatus: null }],
    ])
    expect(sortNumbersByFirstName([4, 12, 9, 3], players)).toEqual([3, 12, 9, 4])
  })

  it('nomme les équipes', () => {
    expect(teamLabel('E2')).toBe('Équipe 2')
    expect(teamLabel('both')).toBe('Groupe U11 · E1 + E2')
  })
})

describe('liste des tournois', () => {
  it('montre les tournois à venir du plus proche au plus lointain, puis les passés du plus récent', () => {
    const sorted = sortTournamentsForDisplay([
      { id: 'passé ancien', startDate: '2026-10-01', endDate: '2026-10-01' },
      { id: 'lointain', startDate: '2027-03-01', endDate: '2027-03-01' },
      { id: 'en cours', startDate: '2026-12-18', endDate: '2026-12-20' },
      { id: 'passé récent', startDate: '2026-11-01', endDate: '2026-11-02' },
    ], '2026-12-19')

    expect(sorted.map((item) => item.id)).toEqual(['en cours', 'lointain', 'passé récent', 'passé ancien'])
  })

  it('compte le bilan, tirs au but compris', () => {
    expect(getTournamentRecord([
      match({ resultLabel: 'Victoire', goalsFor: 2 }),
      match({ resultLabel: 'Victoire (TAB)', goalsFor: 1 }),
      match({ resultLabel: 'Nul', goalsFor: 0 }),
      match({ resultLabel: 'Défaite (TAB)', goalsFor: 1 }),
      match(),
    ])).toEqual({ wins: 2, draws: 1, losses: 1, hasPlayedMatch: true })
    expect(getTournamentRecord([match()]).hasPlayedMatch).toBe(false)
  })
})

describe('matchs', () => {
  it('propose les matchs du calendrier de la bonne équipe, dans les dates, pas encore rattachés', () => {
    const attachable = getAttachableCalendarMatches(
      tournament({ matches: [match({ slotColumn: 2 })] }),
      [
        calendarMatch({ slotColumn: 2 }),
        calendarMatch({ slotColumn: 6 }),
        calendarMatch({ slotColumn: 10, team: 'E2' }),
        calendarMatch({ slotColumn: 14, date: '2026-12-21' }),
      ],
    )
    expect(attachable.map((item) => item.slotColumn)).toEqual([6])
  })

  it('propose les deux équipes pour un tournoi E1 + E2', () => {
    const attachable = getAttachableCalendarMatches(tournament({ team: 'both' }), [
      calendarMatch({ team: 'E1' }),
      calendarMatch({ team: 'E2' }),
    ])
    expect(attachable).toHaveLength(2)
  })

  it('trouve le premier match par date puis par numéro', () => {
    expect(findFirstMatch([
      match({ id: 'b', date: '2026-12-21', matchNumber: 1 }),
      match({ id: 'c', date: '2026-12-20', matchNumber: 2 }),
      match({ id: 'a', date: '2026-12-20', matchNumber: 1 }),
    ])?.id).toBe('a')
    expect(findFirstMatch([])).toBeUndefined()
  })

  it('reprend la dernière composition saisie avant le match', () => {
    const matches = [
      match({ id: 'm-1', starters: [4, 7], substitutes: [9] }),
      match({ id: 'm-2' }),
      match({ id: 'm-3' }),
    ]
    expect(findPreviousLineup(matches, 'm-3')).toEqual({ starters: [4, 7], substitutes: [9] })
    expect(findPreviousLineup(matches, 'm-1')).toBeNull()
    expect(findPreviousLineup(matches, null)).not.toBeNull()
  })

  it('affiche le score, les tirs au but et l’état du direct', () => {
    expect(formatMatchScore(match({ goalsFor: 1, goalsAgainst: 1, shootout: { goalsFor: 3, goalsAgainst: 2 } }))).toBe('1 – 1 (TAB 3–2)')
    expect(formatMatchScore(match({ isLiveInProgress: true }))).toBe('En direct')
    expect(formatMatchScore(match())).toBe('À jouer')
  })

  it('prépare l’ouverture du direct avec la composition choisie', () => {
    const target = buildLiveTarget(tournament(), match({ starters: [1], substitutes: [2] }), [4, 7], [9])
    expect(target).toMatchObject({
      tournamentId: 't-1',
      matchId: 'm-1',
      tournamentName: 'Tournoi de Noël',
      playersOnPitch: 5,
      starters: [4, 7],
      substitutes: [9],
    })
    expect(buildLiveTarget(tournament(), match({ starters: [1], substitutes: [2] }))).toMatchObject({ starters: [1], substitutes: [2] })
  })
})

describe('étapes du tournoi', () => {
  it('regroupe les matchs par jour, y compris les jours vides et les matchs hors dates', () => {
    const days = groupMatchesByDay({ startDate: '2026-12-19', endDate: '2026-12-20' }, [
      match({ id: 'a', date: '2026-12-20' }),
      match({ id: 'b', date: '2026-12-22' }),
    ])
    expect(days.map((day) => [day.date, day.inTournament, day.matches.map((item) => item.id)])).toEqual([
      ['2026-12-19', true, []],
      ['2026-12-20', true, ['a']],
      ['2026-12-22', false, ['b']],
    ])
  })

  it('demande de revoir la compo si elle est vide ou si un convoqué manque', () => {
    expect(isLineupReady({ starters: [], substitutes: [] }, [])).toBe(false)
    expect(isLineupReady({ starters: [4], substitutes: [7] }, [4, 7])).toBe(true)
    expect(isLineupReady({ starters: [4], substitutes: [7] }, [4, 7, 9])).toBe(false)
  })
})

describe('import des convocations', () => {
  const convocations = [
    { number: 4, matches: [{ date: '20/12/2026', raw: '', status: 'called' as const, team: 'E1' }] },
    { number: 7, matches: [{ date: '20/12/2026', raw: '', status: 'present' as const, team: null }] },
    { number: 9, matches: [{ date: '20/12/2026', raw: '', status: 'called' as const, team: 'E2' }] },
    { number: 10, matches: [{ date: '20/12/2026', raw: '', status: 'absent' as const, team: null }] },
    { number: 11, matches: [{ date: '27/12/2026', raw: '', status: 'called' as const, team: 'E1' }] },
  ]

  it('garde les joueurs convoqués ou présents de l’équipe pendant le tournoi', () => {
    expect(findCalledPlayers(convocations, { startDate: '2026-12-20', endDate: '2026-12-20', team: 'E1' })).toEqual([4, 7])
  })

  it('garde les deux équipes pour un tournoi E1 + E2', () => {
    expect(findCalledPlayers(convocations, { startDate: '2026-12-20', endDate: '2026-12-20', team: 'both' })).toEqual([4, 7, 9])
  })
})
