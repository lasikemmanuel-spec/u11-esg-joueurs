import { describe, expect, it } from 'vitest'
import {
  applyTournamentMatchUpdate,
  isMatchReference,
  isValidConvocationList,
  isValidKickoffTime,
  normalizeDate,
  parseMatchFields,
  parseMatchResult,
  parseMatchUpdate,
  parsePlayerMatchStats,
  parseShootout,
  parseTournamentDetails,
  TournamentInputError,
  type TournamentMatchUpdate,
} from '@/lib/tournament-request'
import type { LiveMatchSession } from '@/lib/live-match-shared'
import type { TournamentMatch } from '@/lib/tournaments-shared'

const ROSTER = new Set([4, 7, 10, 11, 12, 13])
const TOURNAMENT = { startDate: '2026-12-20', endDate: '2026-12-21', playersOnPitch: 5 as const }

function match(overrides: Partial<TournamentMatch> = {}): TournamentMatch {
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
    goalsFor: null,
    goalsAgainst: null,
    shootout: null,
    starters: [4, 7],
    substitutes: [10],
    playedPlayers: [],
    players: [],
    elapsedSeconds: 0,
    mode: 'pending',
    liveSession: null,
    ...overrides,
  }
}

function live(overrides: Partial<LiveMatchSession> = {}): LiveMatchSession {
  return {
    date: '2026-12-20',
    team: 'E1',
    slotColumn: 0,
    phase: 'ready',
    elapsedSeconds: 0,
    runningSince: null,
    starters: [4, 7],
    substitutes: [10],
    events: [],
    completed: false,
    ...overrides,
  }
}

function update(overrides: Partial<TournamentMatchUpdate> = {}): TournamentMatchUpdate {
  return {
    date: '2026-12-20',
    stage: '',
    kickoffTime: '10:00',
    opponent: 'Hem',
    periods: 1,
    minutesPerPeriod: 12,
    goalsFor: 2,
    goalsAgainst: 1,
    shootout: null,
    players: [{ number: 4, minutes: 12, goals: 2, assists: 0 }],
    playedPlayers: [4, 11],
    lineup: { starters: [4, 11], substitutes: [12] },
    editStats: false,
    ...overrides,
  }
}

describe('champs simples', () => {
  it('normalise les dates ISO et françaises', () => {
    expect(normalizeDate(' 2026-1-5 ')).toBe('2026-01-05')
    expect(normalizeDate('5/1/2026')).toBe('2026-01-05')
    expect(normalizeDate('demain')).toBe('')
  })

  it('accepte une heure vide ou HH:MM valide', () => {
    expect(isValidKickoffTime('')).toBe(true)
    expect(isValidKickoffTime(' 09:05 ')).toBe(true)
    expect(isValidKickoffTime('24:00')).toBe(false)
    expect(isValidKickoffTime(930)).toBe(false)
  })

  it('reconnaît un match du calendrier par sa colonne de tableur', () => {
    expect(isMatchReference({ date: '20/12/2026', team: 'E2', slotColumn: 6 })).toBe(true)
    expect(isMatchReference({ date: '2026-12-20', team: 'E1', slotColumn: 5 })).toBe(false)
    expect(isMatchReference({ date: '2026-12-20', team: 'E3', slotColumn: 2 })).toBe(false)
  })

  it('n’accepte une liste de convoqués que sans doublon ni inconnu', () => {
    expect(isValidConvocationList([4, 7], ROSTER)).toBe(true)
    expect(isValidConvocationList([4, 4], ROSTER)).toBe(false)
    expect(isValidConvocationList([99], ROSTER)).toBe(false)
    expect(isValidConvocationList('4,7', ROSTER)).toBe(false)
  })
})

describe('parseTournamentDetails', () => {
  const body = {
    name: ' Tournoi de Noël ',
    surface: 'indoor',
    team: 'E1',
    address: ' Salle Coubertin ',
    city: 'Genech',
    meetingTime: '08:30',
    startDate: '2026-12-20',
    endDate: '2026-12-20',
    periods: 1,
    minutesPerPeriod: 10,
  }

  it('nettoie les champs et compose le lieu', () => {
    expect(parseTournamentDetails(body)).toMatchObject({
      name: 'Tournoi de Noël',
      address: 'Salle Coubertin',
      city: 'Genech',
      location: 'Salle Coubertin, Genech',
      finalRanking: '',
    })
  })

  it('reprend l’ancien champ « location » comme ville', () => {
    expect(parseTournamentDetails({ ...body, city: undefined, address: '', location: ' Lille ' })).toMatchObject({ city: 'Lille', location: 'Lille' })
  })

  it('refuse des dates inversées, une équipe ou une surface inconnue', () => {
    expect(parseTournamentDetails({ ...body, endDate: '2026-12-19' })).toBeNull()
    expect(parseTournamentDetails({ ...body, team: 'E3' })).toBeNull()
    expect(parseTournamentDetails({ ...body, surface: 'herbe' })).toBeNull()
    expect(parseTournamentDetails({ ...body, minutesPerPeriod: 0 })).toBeNull()
  })
})

describe('saisie d’un match', () => {
  it('lit les informations du match avec la phase par défaut', () => {
    expect(parseMatchFields({ date: '20/12/2026', opponent: ' Hem ', periods: 2, minutesPerPeriod: 15 }, 'Poule')).toEqual({
      date: '2026-12-20', stage: 'Poule', kickoffTime: '', opponent: 'Hem', periods: 2, minutesPerPeriod: 15,
    })
    expect(parseMatchFields({ date: '20/12/2026', opponent: '', periods: 2, minutesPerPeriod: 15 }, 'Poule')).toBeNull()
  })

  const base = { date: '2026-12-20', opponent: 'Hem', periods: 1, minutesPerPeriod: 10 }

  it('exige les deux scores ou aucun', () => {
    expect(() => parseMatchResult({ ...base, goalsFor: 2 })).toThrow('Saisis les deux scores')
    expect(() => parseMatchResult({ ...base, goalsFor: 2, goalsAgainst: -1 })).toThrow('nombres entiers positifs')
    expect(parseMatchResult({ ...base, goalsFor: '', goalsAgainst: null })).toMatchObject({ goalsFor: null, goalsAgainst: null })
  })

  it('n’accepte les tirs au but qu’après un match nul', () => {
    expect(() => parseMatchResult({ ...base, goalsFor: 2, goalsAgainst: 1, shootout: { goalsFor: 3, goalsAgainst: 2 } })).toThrow('match nul')
    expect(parseMatchResult({ ...base, goalsFor: 1, goalsAgainst: 1, shootout: { goalsFor: 3, goalsAgainst: 2 } }).shootout).toEqual({ goalsFor: 3, goalsAgainst: 2 })
    expect(() => parseShootout({ goalsFor: 31, goalsAgainst: 0 })).toThrow(TournamentInputError)
  })

  it('ignore les joueurs sans donnée et refuse les doublons ou inconnus', () => {
    expect(parsePlayerMatchStats([{ number: 4, goals: 1 }, { number: 7 }], ROSTER)).toEqual([{ number: 4, minutes: 0, goals: 1, assists: 0 }])
    expect(() => parsePlayerMatchStats([{ number: 4 }, { number: 4 }], ROSTER)).toThrow('Vérifie les buts')
    expect(() => parsePlayerMatchStats([{ number: 99, goals: 1 }], ROSTER)).toThrow('Vérifie les buts')
    expect(() => parsePlayerMatchStats('4', ROSTER)).toThrow('invalides')
  })

  it('vérifie la composition et la somme des buts', () => {
    const result = parseMatchResult({ ...base, goalsFor: 1, goalsAgainst: 0 })
    expect(() => parseMatchUpdate({ starters: [4], substitutes: [4] }, result, ROSTER)).toThrow('à la fois titulaire et remplaçant')
    expect(() => parseMatchUpdate({ starters: [], substitutes: [4] }, result, ROSTER)).toThrow('titulaires avant les remplaçants')
    expect(() => parseMatchUpdate({ players: [{ number: 4, goals: 2 }] }, result, ROSTER)).toThrow('dépasse le score ESG (1)')
    expect(parseMatchUpdate({ playedPlayers: [4, 99] }, result, ROSTER)).toMatchObject({ lineup: null, playedPlayers: [4], editStats: false })
  })
})

describe('applyTournamentMatchUpdate', () => {
  it('enregistre la saisie d’un match sans direct', () => {
    expect(applyTournamentMatchUpdate(match(), TOURNAMENT, update())).toMatchObject({
      stage: 'Poule',
      opponent: 'Hem',
      goalsFor: 2,
      starters: [4, 11],
      substitutes: [12],
      playedPlayers: [4, 11],
      mode: 'manual',
    })
    expect(applyTournamentMatchUpdate(match(), TOURNAMENT, update({ goalsFor: null, goalsAgainst: null, lineup: null }))).toMatchObject({
      mode: 'pending',
      starters: [4, 7],
    })
  })

  it('refuse une date hors du tournoi et trop de titulaires', () => {
    expect(() => applyTournamentMatchUpdate(match(), TOURNAMENT, update({ date: '2026-12-22' }))).toThrow('dates du tournoi')
    expect(() => applyTournamentMatchUpdate(match(), TOURNAMENT, update({ lineup: { starters: [4, 7, 10, 11, 12, 13], substitutes: [] } })))
      .toThrow('au maximum 5 titulaires')
  })

  it('fait suivre la composition à un direct préparé mais pas lancé', () => {
    const updated = applyTournamentMatchUpdate(match({ liveSession: live() }), TOURNAMENT, update())
    expect(updated.liveSession).toMatchObject({ phase: 'ready', starters: [4, 11], substitutes: [12] })
  })

  it('refuse une composition pendant un direct lancé, mais accepte le reste', () => {
    const running = match({ liveSession: live({ phase: 'firstHalf' }) })
    let error: unknown
    try {
      applyTournamentMatchUpdate(running, TOURNAMENT, update())
    } catch (caught) {
      error = caught
    }
    expect(error).toBeInstanceOf(TournamentInputError)
    expect((error as TournamentInputError).status).toBe(409)
    expect(applyTournamentMatchUpdate(running, TOURNAMENT, update({ lineup: null }))).toMatchObject({ opponent: 'Hem', starters: [4, 7] })
  })

  it('garde les statistiques d’un direct terminé, sauf correction manuelle', () => {
    const recorded = match({
      mode: 'live',
      players: [{ number: 7, minutes: 10, goals: 1, assists: 0 }],
      liveSession: live({ phase: 'finished', completed: true }),
    })
    const kept = applyTournamentMatchUpdate(recorded, TOURNAMENT, update({ lineup: { starters: [4, 7, 10, 11, 12, 13], substitutes: [] } }))
    expect(kept).toMatchObject({ mode: 'live', players: recorded.players, starters: [4, 7], goalsFor: 2 })
    expect(kept.liveSession).not.toBeNull()

    const corrected = applyTournamentMatchUpdate(recorded, TOURNAMENT, update({ editStats: true }))
    expect(corrected).toMatchObject({ mode: 'manual', players: update().players, starters: [4, 11], liveSession: null })
  })
})
