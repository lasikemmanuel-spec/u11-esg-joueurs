import { describe, expect, it } from 'vitest'
import type { Convocation, MatchEntry } from '@/lib/convocations'
import {
  canDeleteMatchDay,
  canScheduleDayCallup,
  dateInputValue,
  draftFromMatchEntry,
  getCalledPlayerNames,
  getCompletedConvocationDates,
  getMatchCardState,
  getMatchDeletionConfirmation,
  getMatchSheetCalledPlayers,
  getVenueMapLinks,
  groupMatchDays,
  hasStartedConvocation,
  matchCardId,
  matchSheetKey,
  normalizeSearchValue,
  type MatchDay,
} from '@/lib/match-calendar'
import { MATCH_RESULT_LABELS } from '@/lib/match-result-options'
import type { MatchSheetEntry } from '@/lib/match-results'
import type { PublicPlayer } from '@/lib/players'

function match(overrides: Partial<MatchSheetEntry> = {}): MatchSheetEntry {
  return {
    team: 'E1',
    slotColumn: 3,
    date: '2026-10-10',
    opponent: 'Lesquin',
    competition: 'Championnat',
    homeAway: 'Domicile',
    kickoffTime: '10:30',
    resultLabel: '',
    goalsFor: null,
    goalsAgainst: null,
    ...overrides,
  }
}

function convocation(number: number, name: string, matches: Array<Partial<MatchEntry>>): Convocation {
  return {
    number,
    name,
    matches: matches.map((item) => ({ date: '2026-10-10', status: 'called', team: 'E1', raw: 'E1', ...item })),
  } as Convocation
}

function player(number: number): PublicPlayer {
  return { number, firstName: `J${number}`, lastName: 'Test', position: 'Milieu', transferStatus: null } as PublicPlayer
}

describe('dates et recherche', () => {
  it('lit les dates ISO et jour/mois/année du tableur', () => {
    expect(dateInputValue('2026-9-6')).toBe('2026-09-06')
    expect(dateInputValue('6/9/2026')).toBe('2026-09-06')
    expect(dateInputValue('06.09.2026')).toBe('2026-09-06')
    expect(dateInputValue('samedi')).toBe('')
  })

  it('ignore accents, casse et espaces dans la recherche', () => {
    expect(normalizeSearchValue('  Hérin ÉLITE ')).toBe('herin elite')
  })

  it('construit les identifiants des cartes et des feuilles de match', () => {
    expect(matchCardId('2026-10-10', { team: 'E2', slotColumn: 7 })).toBe('match-card-2026-10-10-E2-7')
    expect(matchSheetKey('2026-10-10', { team: 'E1', slotColumn: 3 })).toBe('2026-10-10-E1-3')
  })
})

describe('groupMatchDays', () => {
  const entries = [
    match({ date: '2026-10-03', opponent: 'Hérin' }),
    match({ date: '10/10/2026', opponent: 'Lesquin', team: 'E1' }),
    match({ date: '2026-10-10', opponent: 'Anstaing', team: 'E2', slotColumn: 4 }),
    match({ date: '2026-11-07', opponent: 'Hem' }),
    match({ date: 'à définir', opponent: 'Inconnu' }),
  ]

  it('regroupe les matchs du mois par jour, le plus récent d’abord', () => {
    const days = groupMatchDays(entries, '2026-10', '')
    expect(days.map((day) => day.date)).toEqual(['2026-10-10', '2026-10-03'])
    expect(days[0].matches.map((entry) => entry.opponent)).toEqual(['Lesquin', 'Anstaing'])
  })

  it('filtre par adversaire sans tenir compte des accents', () => {
    expect(groupMatchDays(entries, '2026-10', 'herin').map((day) => day.date)).toEqual(['2026-10-03'])
    expect(groupMatchDays(entries, '2026-10', 'zzz')).toEqual([])
  })
})

describe('convocations', () => {
  it('ne marque une date complète que si chaque joueur a une convocation saisie', () => {
    const players = [player(1), player(2)]
    const complete = [
      convocation(1, 'Alice', [{ date: '10/10/2026', raw: 'E1' }]),
      convocation(2, 'Bob', [{ raw: 'Non convoqué', status: 'notCalled' }]),
    ]
    const partial = [complete[0], convocation(2, 'Bob', [{ raw: ' ' }])]
    expect([...getCompletedConvocationDates(['2026-10-10'], complete, players)]).toEqual(['2026-10-10'])
    expect(getCompletedConvocationDates(['2026-10-10'], partial, players).size).toBe(0)
    expect(getCompletedConvocationDates(['2026-10-10'], complete, []).size).toBe(0)
  })

  it('repère une convocation commencée quel que soit le format de date', () => {
    expect(hasStartedConvocation(['10/10/2026'], '2026-10-10')).toBe(true)
    expect(hasStartedConvocation(['2026-10-17'], '2026-10-10')).toBe(false)
  })

  it('liste les convoqués de l’équipe du match ou des deux équipes', () => {
    const convocations = [
      convocation(1, 'Alice', [{ team: 'E1', status: 'present' }]),
      convocation(2, 'Bob', [{ team: 'E1+E2', status: 'calledAbsent' }]),
      convocation(3, 'Chloé', [{ team: 'E2', status: 'called' }]),
      convocation(4, 'David', [{ team: 'E1', status: 'notCalled' }]),
    ]
    expect(getCalledPlayerNames(convocations, '2026-10-10', 'E1')).toEqual(['Alice', 'Bob'])
  })

  it('trie les convoqués de la feuille d’un match annulé et signale les absents', () => {
    const convocations = [
      convocation(1, 'Zoé', [{ team: 'E1', status: 'called' }]),
      convocation(2, 'Bob', [{ team: null, status: 'calledAbsent' }]),
      convocation(3, 'Chloé', [{ team: 'E2', status: 'called' }]),
      convocation(4, 'Émile', [{ team: 'E1+E2', status: 'present' }]),
    ]
    expect(getMatchSheetCalledPlayers(convocations, match({ resultLabel: MATCH_RESULT_LABELS.cancelled }))).toEqual([
      { name: 'Bob', absent: true },
      { name: 'Émile', absent: false },
      { name: 'Zoé', absent: false },
    ])
  })
})

describe('journées', () => {
  const saturday: MatchDay = { date: '2026-10-10', matches: [match()] }

  it('propose les convocations le samedi s’il reste un vrai match', () => {
    expect(canScheduleDayCallup(saturday, true)).toBe(true)
    expect(canScheduleDayCallup(saturday, false)).toBe(false)
    expect(canScheduleDayCallup({ date: '2026-10-11', matches: [match()] }, true)).toBe(false)
    expect(canScheduleDayCallup({
      date: '2026-10-10',
      matches: [match({ resultLabel: MATCH_RESULT_LABELS.cancelled }), match({ resultLabel: MATCH_RESULT_LABELS.training })],
    }, true)).toBe(false)
  })

  it('ne permet de supprimer qu’une journée à venir, vide et sans convocation', () => {
    const base = { day: saturday, canManage: true, opponentSearch: '', convocationStarted: false, callupOpen: false, today: '2026-10-01' }
    expect(canDeleteMatchDay(base)).toBe(true)
    expect(canDeleteMatchDay({ ...base, canManage: false })).toBe(false)
    expect(canDeleteMatchDay({ ...base, opponentSearch: 'les' })).toBe(false)
    expect(canDeleteMatchDay({ ...base, convocationStarted: true })).toBe(false)
    expect(canDeleteMatchDay({ ...base, callupOpen: true })).toBe(false)
    expect(canDeleteMatchDay({ ...base, today: '2026-10-11' })).toBe(false)
    expect(canDeleteMatchDay({ ...base, day: { ...saturday, matches: [match({ goalsFor: 2 })] } })).toBe(false)
  })

  it('demande confirmation avec l’adversaire ou le nombre de matchs', () => {
    expect(getMatchDeletionConfirmation('2026-10-10', match(), 1)).toContain('le match contre Lesquin du 10/10/2026')
    expect(getMatchDeletionConfirmation('2026-10-10', match({ opponent: '' }), 1)).toContain('contre cet adversaire')
    expect(getMatchDeletionConfirmation('2026-10-10', undefined, 3)).toContain('les 3 matchs du 10/10/2026')
  })
})

describe('getMatchCardState', () => {
  const base = { date: '2026-10-10', today: '2026-10-01', canManage: true, convocationStarted: false }

  it('affiche « À jouer », la météo et les actions pour un match à venir', () => {
    const state = getMatchCardState({ ...base, entry: match({ homeAway: 'Extérieur' }) })
    expect(state).toMatchObject({
      isPlayed: false,
      scoreLabel: 'À jouer',
      showWeather: true,
      canEdit: true,
      canDelete: true,
      homeAwayIcon: '✈️',
      scoreClassName: 'bg-[#172554] text-white',
    })
  })

  it('bloque la suppression d’un match à venir dès que les convocations ont commencé', () => {
    expect(getMatchCardState({ ...base, convocationStarted: true, entry: match() }).canDelete).toBe(false)
  })

  it('colore le score selon le résultat d’un match joué', () => {
    const today = '2026-10-20'
    expect(getMatchCardState({ ...base, today, entry: match({ goalsFor: 3, goalsAgainst: 1 }) })).toMatchObject({
      isPlayed: true,
      scoreLabel: '3 – 1',
      result: MATCH_RESULT_LABELS.win,
      scoreClassName: 'bg-emerald-500 text-white',
      showWeather: false,
      canEdit: true,
      canDelete: true,
    })
    expect(getMatchCardState({ ...base, today, entry: match({ goalsFor: 0, goalsAgainst: 2 }) }).scoreClassName).toBe('bg-red-500 text-white')
    expect(getMatchCardState({ ...base, today, entry: match({ goalsFor: 1, goalsAgainst: 1 }) }).scoreClassName).toBe('bg-amber-400 text-blue-950')
  })

  it('reconnaît un match annulé, un entraînement et une victoire par forfait', () => {
    const cancelled = getMatchCardState({ ...base, entry: match({ resultLabel: MATCH_RESULT_LABELS.cancelled, goalsFor: 0, goalsAgainst: 0 }) })
    expect(cancelled).toMatchObject({ isCancelled: true, isPlayed: false, scoreLabel: MATCH_RESULT_LABELS.cancelled, showWeather: false, scoreClassName: 'bg-muted text-muted-foreground' })
    const training = getMatchCardState({ ...base, entry: match({ resultLabel: MATCH_RESULT_LABELS.training, team: 'E2' }) })
    expect(training).toMatchObject({ isTraining: true, scoreLabel: MATCH_RESULT_LABELS.training, isE1: false })
    const forfeit = getMatchCardState({ ...base, entry: match({ resultLabel: MATCH_RESULT_LABELS.forfeitWin, goalsFor: 3, goalsAgainst: 0 }) })
    expect(forfeit).toMatchObject({ isForfeitWin: true, isPlayed: true, scoreClassName: 'bg-emerald-500 text-white' })
  })

  it('ne permet pas de modifier un match passé sans résultat, ni rien sans droits', () => {
    const past = getMatchCardState({ ...base, today: '2026-10-20', entry: match() })
    expect(past).toMatchObject({ canEdit: false, canDelete: true, showWeather: false })
    const reader = getMatchCardState({ ...base, canManage: false, entry: match() })
    expect(reader).toMatchObject({ canEdit: false, canDelete: false })
  })
})

describe('formulaire et adresse', () => {
  it('prépare le brouillon d’un match existant avec les valeurs par défaut', () => {
    expect(draftFromMatchEntry(match({ date: '10/10/2026', competition: '', homeAway: '', goalsFor: 2, goalsAgainst: 2 }))).toEqual({
      team: 'E1',
      date: '2026-10-10',
      opponent: 'Lesquin',
      competition: 'Championnat',
      homeAway: 'Domicile',
      kickoffTime: '10:30',
      meetingTime: '',
      venueAddress: '',
      resultLabel: MATCH_RESULT_LABELS.draw,
      goalsFor: '2',
      goalsAgainst: '2',
    })
  })

  it('construit les liens Google Maps, Waze et Plans', () => {
    expect(getVenueMapLinks('Stade de Genech, 59242')).toEqual({
      google: 'https://maps.google.com/?q=Stade+de+Genech%2C+59242',
      waze: 'https://waze.com/ul?q=Stade+de+Genech%2C+59242',
      apple: 'https://maps.apple.com/?q=Stade+de+Genech%2C+59242',
    })
  })
})
