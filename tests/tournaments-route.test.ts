import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/educator-auth', () => ({
  getEducatorSession: vi.fn(),
  hasEducatorAccess: (educator: { role: string }) => educator.role === 'educator' || educator.role === 'admin',
  isSameOriginRequest: vi.fn(),
}))
vi.mock('@/lib/match-lineups', () => ({ getMatchLineups: vi.fn() }))
vi.mock('@/lib/match-results', () => ({ getMatchResults: vi.fn() }))
vi.mock('@/lib/live-match-store', () => ({ getSavedLiveMatches: vi.fn() }))
vi.mock('@/lib/players', () => ({ getRoster: vi.fn() }))
vi.mock('@/lib/team-planning', () => ({
  getTeamPlanningEvents: vi.fn(),
  saveTeamPlanningEvent: vi.fn(),
}))
vi.mock('@/lib/tournaments-store', () => ({
  addTournamentMatch: vi.fn(),
  addTournamentMatches: vi.fn(),
  createTournament: vi.fn(),
  deleteTournament: vi.fn(),
  deleteTournamentMatch: vi.fn(),
  getTournaments: vi.fn(),
  updateTournament: vi.fn(),
  updateTournamentMatch: vi.fn(),
}))

import { getEducatorSession, isSameOriginRequest } from '@/lib/educator-auth'
import { getMatchLineups } from '@/lib/match-lineups'
import { getMatchResults, type TeamMatchResults } from '@/lib/match-results'
import { getSavedLiveMatches } from '@/lib/live-match-store'
import { getRoster } from '@/lib/players'
import { getTeamPlanningEvents, saveTeamPlanningEvent } from '@/lib/team-planning'
import type { PlanningEvent } from '@/lib/team-planning-shared'
import {
  addTournamentMatch,
  addTournamentMatches,
  createTournament,
  deleteTournament,
  deleteTournamentMatch,
  getTournaments,
  updateTournament,
  updateTournamentMatch,
} from '@/lib/tournaments-store'
import type { Tournament, TournamentMatch, TournamentWithMatches } from '@/lib/tournaments-shared'
import { GET, POST } from '@/app/api/educators/tournaments/route'

const TOURNAMENT_ID = '11111111-1111-4111-8111-111111111111'
const EVENT_ID = '22222222-2222-4222-8222-222222222222'

function tournament(overrides: Partial<TournamentWithMatches> = {}): TournamentWithMatches {
  return {
    id: TOURNAMENT_ID,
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
    ...overrides,
  }
}

function match(overrides: Partial<TournamentMatch> = {}): TournamentMatch {
  return {
    id: 'm-1',
    tournamentId: TOURNAMENT_ID,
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
    starters: [],
    substitutes: [],
    playedPlayers: [],
    players: [],
    elapsedSeconds: 0,
    mode: 'pending',
    liveSession: null,
    ...overrides,
  }
}

function planningEvent(overrides: Partial<PlanningEvent> = {}): PlanningEvent {
  return {
    id: EVENT_ID,
    date: '2026-12-20',
    endDate: '2026-12-20',
    type: 'tournament',
    tournamentFormat: 'futsal',
    team: 'E1',
    title: 'Tournoi de Noël',
    meetingTime: '08:30',
    startTime: '09:00',
    endTime: '17:00',
    location: 'Genech',
    notes: '',
    status: 'confirmed',
    ...overrides,
  }
}

function emptyResults(entries: TeamMatchResults['entries'] = []): TeamMatchResults {
  return { E1: [], E2: [], matchTypes: { E1: [], E2: [] }, entries }
}

function calendarEntry(overrides: Partial<TeamMatchResults['entries'][number]> = {}): TeamMatchResults['entries'][number] {
  return {
    date: '20/12/2026',
    team: 'E1',
    slotColumn: 2,
    opponent: 'Cysoing',
    competition: 'Plateau',
    homeAway: 'Extérieur',
    kickoffTime: '10:00',
    resultLabel: '',
    goalsFor: null,
    goalsAgainst: null,
    ...overrides,
  }
}

function post(body: unknown) {
  return POST(new Request('https://example.test/api/educators/tournaments', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }))
}

const validTournamentBody = {
  name: 'Tournoi de Noël',
  surface: 'indoor',
  team: 'E1',
  address: '12 rue du Stade',
  city: 'Genech',
  meetingTime: '08:45',
  startDate: '2026-12-20',
  endDate: '2026-12-20',
  periods: 1,
  minutesPerPeriod: 12,
  convokedPlayers: [4, 7, 99],
}

const validMatchBody = {
  tournamentId: TOURNAMENT_ID,
  matchId: 'm-1',
  date: '2026-12-20',
  stage: 'Poule',
  kickoffTime: '09:30',
  opponent: 'Templeuve',
  periods: 1,
  minutesPerPeriod: 10,
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(getEducatorSession).mockResolvedValue({ username: 'coach', displayName: 'Coach', role: 'educator' })
  vi.mocked(isSameOriginRequest).mockReturnValue(true)
  vi.mocked(getRoster).mockResolvedValue({
    club: 'ES Genech',
    title: 'Liste des joueurs',
    fetchedAt: '',
    players: [4, 7, 10, 11, 12, 14].map((number) => ({ number })),
  } as Awaited<ReturnType<typeof getRoster>>)
  vi.mocked(getTournaments).mockResolvedValue([tournament()])
  vi.mocked(getMatchResults).mockResolvedValue(emptyResults())
  vi.mocked(getSavedLiveMatches).mockResolvedValue([])
  vi.mocked(getTeamPlanningEvents).mockResolvedValue([])
  vi.mocked(getMatchLineups).mockResolvedValue([])
  vi.mocked(createTournament).mockResolvedValue(undefined)
  vi.mocked(saveTeamPlanningEvent).mockResolvedValue(undefined as never)
})

describe('accès à l’API des tournois', () => {
  it('demande une connexion éducateur', async () => {
    vi.mocked(getEducatorSession).mockResolvedValue(null)

    const response = await GET(new Request('https://example.test/api/educators/tournaments'))

    expect(response.status).toBe(401)
    expect(getTournaments).not.toHaveBeenCalled()
  })

  it('refuse un compte qui n’est pas éducateur', async () => {
    vi.mocked(getEducatorSession).mockResolvedValue({ username: 'parent', displayName: 'Parent', role: 'parent' } as never)

    const response = await GET(new Request('https://example.test/api/educators/tournaments'))

    expect(response.status).toBe(403)
  })

  it('refuse une écriture venant d’un autre site', async () => {
    vi.mocked(isSameOriginRequest).mockReturnValue(false)

    const response = await post({ action: 'create', ...validTournamentBody })

    expect(response.status).toBe(403)
    expect(createTournament).not.toHaveBeenCalled()
  })

  it('refuse une action inconnue', async () => {
    const response = await post({ action: 'pirater' })

    expect(response.status).toBe(400)
  })

  it('traduit la saturation de Google Sheets en 429', async () => {
    vi.mocked(getTournaments).mockRejectedValue(new Error('Google Sheets (429)'))

    const response = await GET(new Request('https://example.test/api/educators/tournaments'))

    expect(response.status).toBe(429)
    expect(await response.json()).toEqual({ error: expect.stringContaining('saturé') })
  })
})

describe('GET tableau des tournois', () => {
  it('calcule les résultats et le temps de jeu cible des joueurs', async () => {
    vi.mocked(getTournaments).mockResolvedValue([tournament({
      convokedPlayers: [4, 7, 10, 11, 12, 14],
      matches: [
        match({
          id: 'm-1',
          goalsFor: 1,
          goalsAgainst: 1,
          shootout: { goalsFor: 3, goalsAgainst: 1 },
          elapsedSeconds: 600,
          starters: [4, 7, 10, 11, 12],
          substitutes: [14],
          players: [{ number: 7, minutes: 10, goals: 1, assists: 0 }],
          mode: 'manual',
        }),
        match({
          id: 'm-2',
          matchNumber: 2,
          liveSession: {
            date: '2026-12-20',
            team: 'E1',
            slotColumn: 0,
            phase: 'firstHalf',
            elapsedSeconds: 300,
            runningSince: null,
            starters: [4, 7, 10, 11, 12],
            substitutes: [],
            events: [],
            completed: false,
          },
          mode: 'live',
        }),
      ],
    })])

    const response = await GET(new Request('https://example.test/api/educators/tournaments'))
    const body = await response.json()

    expect(response.status).toBe(200)
    const [view] = body.tournaments
    expect(view.matches.map((item: { resultLabel: string }) => item.resultLabel)).toEqual(['Victoire (TAB)', 'En direct'])
    expect(view.matches[1]).toMatchObject({ isLiveInProgress: true, isLiveAwaitingValidation: false })
    const totals = Object.fromEntries(view.playerTotals.map((total: { number: number }) => [total.number, total]))
    // Match 1 : 10 min × 5 joueurs ÷ 6 joueurs ; match 2 : 5 min × 5 joueurs ÷ 5 joueurs.
    expect(totals[4].targetMinutes).toBeCloseTo(10 * 5 / 6 + 5)
    expect(totals[14].targetMinutes).toBeCloseTo(10 * 5 / 6)
    expect(totals[7]).toMatchObject({ goals: 1, minutes: 15 })
    expect(view.playerTotals[0].number).toBe(7)
  })

  it('reprend les horaires de l’agenda et masque un tournoi déjà importé', async () => {
    vi.mocked(getTeamPlanningEvents).mockResolvedValue([
      planningEvent(),
      planningEvent({ id: 'autre', title: 'Tournoi de printemps', date: '2027-04-10', endDate: '2027-04-10' }),
    ])

    const body = await (await GET(new Request('https://example.test/api/educators/tournaments'))).json()

    expect(body.tournaments[0]).toMatchObject({ meetingTime: '08:30', startTime: '09:00', endTime: '17:00', agendaEventId: EVENT_ID })
    expect(body.agendaTournaments.map((event: { id: string }) => event.id)).toEqual(['autre'])
  })

  it('propose seulement les matchs du calendrier ni annulés ni déjà liés', async () => {
    vi.mocked(getTournaments).mockResolvedValue([tournament({
      matches: [match({ id: 'legacy', slotColumn: 2 })],
    })])
    vi.mocked(getMatchResults).mockResolvedValue(emptyResults([
      calendarEntry({ slotColumn: 2 }),
      calendarEntry({ slotColumn: 6, opponent: 'Annulé FC', resultLabel: 'Annulé' }),
      calendarEntry({ slotColumn: 10, opponent: 'Bouvines' }),
    ]))

    const body = await (await GET(new Request('https://example.test/api/educators/tournaments'))).json()

    expect(body.availableMatches).toEqual([expect.objectContaining({ date: '2026-12-20', slotColumn: 10, opponent: 'Bouvines' })])
    expect(body.tournaments[0].matches[0]).toMatchObject({ opponent: 'Cysoing', kickoffTime: '10:00' })
    expect(getMatchLineups).toHaveBeenCalled()
  })
})

describe('POST create', () => {
  it('crée un tournoi en ne gardant que les joueurs de l’effectif', async () => {
    const response = await post({ action: 'create', ...validTournamentBody })

    expect(response.status).toBe(201)
    expect(createTournament).toHaveBeenCalledWith(expect.objectContaining({
      name: 'Tournoi de Noël',
      location: '12 rue du Stade, Genech',
      playersOnPitch: 5,
      convokedPlayers: [4, 7],
      meetingTime: '08:45',
    }))
  })

  it('met 8 joueurs sur le terrain en extérieur', async () => {
    await post({ action: 'create', ...validTournamentBody, surface: 'outdoor' })

    expect(createTournament).toHaveBeenCalledWith(expect.objectContaining({ playersOnPitch: 8 }))
  })

  it.each([
    ['sans nom', { name: '  ' }],
    ['qui finit avant de commencer', { endDate: '2026-12-19' }],
    ['avec une surface inconnue', { surface: 'herbe' }],
    ['avec 4 périodes', { periods: 4 }],
    ['avec des périodes de 0 minute', { minutesPerPeriod: 0 }],
    ['avec une heure de rendez-vous invalide', { meetingTime: '25:00' }],
    ['avec une date au format français', { startDate: '20/12/2026' }],
  ])('refuse un tournoi %s', async (_label, override) => {
    const response = await post({ action: 'create', ...validTournamentBody, ...override })

    expect(response.status).toBe(400)
    expect(createTournament).not.toHaveBeenCalled()
  })
})

describe('POST update', () => {
  beforeEach(() => {
    vi.mocked(updateTournament).mockImplementation(async (_id, updater) => updater(tournament()))
  })

  it('modifie le tournoi et l’heure du premier match puis synchronise l’agenda', async () => {
    vi.mocked(updateTournamentMatch).mockImplementation(async (_id, _matchId, updater) => updater(match(), tournament()))
    vi.mocked(getTeamPlanningEvents).mockResolvedValue([planningEvent({ startTime: '09:00', endTime: '10:00' })])

    const response = await post({
      action: 'update',
      tournamentId: TOURNAMENT_ID,
      ...validTournamentBody,
      firstMatchId: 'm-1',
      firstMatchTime: '10:15',
      agendaEventId: EVENT_ID,
    })

    expect(response.status).toBe(200)
    expect(await vi.mocked(updateTournamentMatch).mock.results[0].value).toMatchObject({ kickoffTime: '10:15' })
    expect(saveTeamPlanningEvent).toHaveBeenCalledWith(
      expect.objectContaining({ id: EVENT_ID, startTime: '10:15', endTime: '11:15', meetingTime: '08:45' }),
      'update',
    )
  })

  it('refuse de changer l’heure d’un match déjà commencé', async () => {
    vi.mocked(updateTournamentMatch).mockImplementation(async (_id, _matchId, updater) =>
      updater(match({ mode: 'live' }), tournament()))

    const response = await post({
      action: 'update',
      tournamentId: TOURNAMENT_ID,
      ...validTournamentBody,
      firstMatchId: 'm-1',
      firstMatchTime: '10:15',
    })

    expect(response.status).toBe(409)
    expect(await response.json()).toEqual({ error: 'L’heure ne peut plus être modifiée après le début du match.' })
    expect(saveTeamPlanningEvent).not.toHaveBeenCalled()
  })
})

describe('POST updateConvocations', () => {
  it('accepte un joueur ajouté hors effectif', async () => {
    const guests = [{ number: 900001, name: 'Noa' }]
    const response = await post({ action: 'updateConvocations', tournamentId: TOURNAMENT_ID, convokedPlayers: [4, 900001], guests })

    expect(response.status).toBe(200)
    expect((await response.json()).tournament).toMatchObject({ convokedPlayers: [4, 900001], guests })
  })

  it('enregistre la sélection des joueurs', async () => {
    vi.mocked(updateTournament).mockImplementation(async (_id, updater) => updater(tournament()))

    const response = await post({ action: 'updateConvocations', tournamentId: TOURNAMENT_ID, convokedPlayers: [10, 4] })

    expect(response.status).toBe(200)
    expect((await response.json()).tournament.convokedPlayers).toEqual([10, 4])
  })

  it.each([
    ['un joueur hors effectif', [4, 99]],
    ['un joueur en double', [4, 4]],
    ['un numéro en texte', ['4']],
  ])('refuse %s', async (_label, convokedPlayers) => {
    const response = await post({ action: 'updateConvocations', tournamentId: TOURNAMENT_ID, convokedPlayers })

    expect(response.status).toBe(400)
    expect(updateTournament).not.toHaveBeenCalled()
  })
})

describe('POST delete', () => {
  it('refuse un identifiant mal formé', async () => {
    const response = await post({ action: 'delete', tournamentId: 'abc' })

    expect(response.status).toBe(400)
    expect(deleteTournament).not.toHaveBeenCalled()
  })

  it('répond 404 pour un tournoi inconnu', async () => {
    vi.mocked(deleteTournament).mockResolvedValue(false)

    expect((await post({ action: 'delete', tournamentId: TOURNAMENT_ID })).status).toBe(404)
  })

  it('supprime le tournoi', async () => {
    vi.mocked(deleteTournament).mockResolvedValue(true)

    expect((await post({ action: 'delete', tournamentId: TOURNAMENT_ID })).status).toBe(200)
    expect(deleteTournament).toHaveBeenCalledWith(TOURNAMENT_ID)
  })
})

describe('POST addMatch', () => {
  const body = {
    action: 'addMatch',
    tournamentId: TOURNAMENT_ID,
    date: '20/12/2026',
    kickoffTime: '09:30',
    opponent: 'Templeuve',
    periods: 1,
    minutesPerPeriod: 10,
  }

  it('ajoute le match avec la date au format ISO et synchronise l’agenda pour le premier match', async () => {
    const created = match({ id: 'nouveau', kickoffTime: '09:30' })
    vi.mocked(addTournamentMatch).mockResolvedValue(created)
    vi.mocked(getTournaments)
      .mockResolvedValueOnce([tournament()])
      .mockResolvedValueOnce([tournament({ matches: [created] })])
    vi.mocked(getTeamPlanningEvents).mockResolvedValue([planningEvent()])

    const response = await post(body)

    expect(response.status).toBe(201)
    expect(addTournamentMatch).toHaveBeenCalledWith(expect.objectContaining({ date: '2026-12-20', team: 'E1', stage: 'Poule' }))
    expect(saveTeamPlanningEvent).toHaveBeenCalledWith(expect.objectContaining({ startTime: '09:30' }), 'update')
  })

  it('ne touche pas à l’agenda quand le match n’est pas le premier', async () => {
    const created = match({ id: 'nouveau', matchNumber: 2, kickoffTime: '14:00' })
    vi.mocked(addTournamentMatch).mockResolvedValue(created)
    vi.mocked(getTournaments)
      .mockResolvedValueOnce([tournament()])
      .mockResolvedValueOnce([tournament({ matches: [match(), created] })])

    await post({ ...body, kickoffTime: '14:00' })

    expect(saveTeamPlanningEvent).not.toHaveBeenCalled()
  })

  it('refuse un match en dehors des dates du tournoi', async () => {
    const response = await post({ ...body, date: '2026-12-21' })

    expect(response.status).toBe(400)
    expect(addTournamentMatch).not.toHaveBeenCalled()
  })

  it('demande l’équipe pour un tournoi E1+E2', async () => {
    vi.mocked(getTournaments).mockResolvedValue([tournament({ team: 'both' })])

    expect((await post(body)).status).toBe(400)
    expect((await post({ ...body, team: 'E2' })).status).toBe(201)
  })

  it('refuse un match sans adversaire', async () => {
    expect((await post({ ...body, opponent: ' ' })).status).toBe(400)
  })

  it('répond 404 pour un tournoi inconnu', async () => {
    vi.mocked(getTournaments).mockResolvedValue([])

    expect((await post(body)).status).toBe(404)
  })
})

describe('POST updateMatch', () => {
  function respondWith(current: TournamentMatch) {
    vi.mocked(updateTournamentMatch).mockImplementation(async (_id, _matchId, updater) => updater(current, tournament()))
  }

  it('enregistre un score saisi à la main', async () => {
    respondWith(match())

    const response = await post({
      action: 'updateMatch',
      ...validMatchBody,
      goalsFor: 2,
      goalsAgainst: 0,
      playedPlayers: [4, 7, 99],
      players: [{ number: 7, goals: 2, minutes: 10 }, { number: 4 }],
    })

    expect(response.status).toBe(200)
    expect((await response.json()).match).toMatchObject({
      goalsFor: 2,
      goalsAgainst: 0,
      mode: 'manual',
      playedPlayers: [4, 7],
      players: [{ number: 7, minutes: 10, goals: 2, assists: 0 }],
    })
  })

  it('repasse le match à jouer quand le score est effacé', async () => {
    respondWith(match({ goalsFor: 1, goalsAgainst: 0, mode: 'manual' }))

    const response = await post({ action: 'updateMatch', ...validMatchBody, goalsFor: '', goalsAgainst: '' })

    expect((await response.json()).match).toMatchObject({ goalsFor: null, goalsAgainst: null, mode: 'pending' })
  })

  it.each([
    ['un seul score', { goalsFor: 1 }, 'les deux scores'],
    ['un score négatif', { goalsFor: -1, goalsAgainst: 0 }, 'entiers positifs'],
    ['des tirs au but sans match nul', { goalsFor: 2, goalsAgainst: 1, shootout: { goalsFor: 3, goalsAgainst: 2 } }, 'match nul'],
    ['plus de buts joueurs que le score', { goalsFor: 1, goalsAgainst: 0, players: [{ number: 7, goals: 2 }] }, 'dépasse le score'],
  ])('refuse %s', async (_label, override, message) => {
    const response = await post({ action: 'updateMatch', ...validMatchBody, ...override })

    expect(response.status).toBe(400)
    expect((await response.json()).error).toContain(message)
    expect(updateTournamentMatch).not.toHaveBeenCalled()
  })

  it.each([
    ['un joueur hors effectif', [{ number: 99, goals: 1 }]],
    ['un joueur en double', [{ number: 7 }, { number: 7 }]],
    ['des minutes impossibles', [{ number: 7, minutes: 500 }]],
  ])('refuse des statistiques avec %s', async (_label, players) => {
    const response = await post({ action: 'updateMatch', ...validMatchBody, players })

    expect(response.status).toBe(400)
    expect((await response.json()).error).toBe('Vérifie les buts, passes et minutes des joueurs.')
    expect(updateTournamentMatch).not.toHaveBeenCalled()
  })

  it('accepte les tirs au but après un match nul', async () => {
    respondWith(match())

    const response = await post({
      action: 'updateMatch', ...validMatchBody, goalsFor: 1, goalsAgainst: 1, shootout: { goalsFor: 4, goalsAgainst: 3 },
    })

    expect((await response.json()).match.shootout).toEqual({ goalsFor: 4, goalsAgainst: 3 })
  })

  it('refuse une date en dehors du tournoi', async () => {
    respondWith(match())

    const response = await post({ action: 'updateMatch', ...validMatchBody, date: '2026-12-25' })

    expect(response.status).toBe(400)
    expect((await response.json()).error).toContain('dates du tournoi')
  })

  it.each([
    ['un score de tirs au but invalide', { shootout: { goalsFor: -1, goalsAgainst: 2 } }],
    ['des tirs au but qui ne sont pas un objet', { shootout: '3-2' }],
    ['des statistiques qui ne sont pas une liste', { players: { number: 7 } }],
    ['une statistique qui n’est pas un objet', { players: [7] }],
  ])('répond 400 pour %s', async (_label, override) => {
    const response = await post({ action: 'updateMatch', ...validMatchBody, goalsFor: 1, goalsAgainst: 1, ...override })

    expect(response.status).toBe(400)
    expect(updateTournamentMatch).not.toHaveBeenCalled()
  })

  it('garde le code 500 pour une vraie panne', async () => {
    vi.mocked(updateTournamentMatch).mockRejectedValue(new Error('Réseau indisponible'))

    const response = await post({ action: 'updateMatch', ...validMatchBody })

    expect(response.status).toBe(500)
  })

  describe('composition', () => {
    const readySession = {
      date: '2026-12-20',
      team: 'E1' as const,
      slotColumn: 0,
      phase: 'ready' as const,
      elapsedSeconds: 0,
      runningSince: null,
      starters: [4, 7, 10, 11, 12],
      substitutes: [13],
      events: [],
      completed: false,
    }

    it('enregistre titulaires et remplaçants et les reporte sur un direct pas encore lancé', async () => {
      respondWith(match({ liveSession: readySession, starters: [4, 7, 10, 11, 12], substitutes: [13] }))

      const response = await post({
        action: 'updateMatch', ...validMatchBody, goalsFor: 1, goalsAgainst: 0,
        playedPlayers: [4, 7, 10], starters: [4, 7], substitutes: [10, 99],
      })

      expect(response.status).toBe(200)
      expect((await response.json()).match).toMatchObject({
        starters: [4, 7],
        substitutes: [10],
        liveSession: { phase: 'ready', starters: [4, 7], substitutes: [10] },
      })
    })

    it.each(['firstHalf', 'finished'] as const)('refuse de changer la composition d’un direct lancé (%s)', async (phase) => {
      respondWith(match({ liveSession: { ...readySession, phase }, starters: [4, 7, 10, 11, 12], substitutes: [13] }))

      const response = await post({ action: 'updateMatch', ...validMatchBody, starters: [4], substitutes: [7] })

      expect(response.status).toBe(409)
      expect((await response.json()).error).toContain('modifie la composition depuis le direct')
    })

    it('garde la composition d’un direct lancé quand elle n’est pas envoyée', async () => {
      const running = { ...readySession, phase: 'firstHalf' as const }
      respondWith(match({ liveSession: running, starters: [4, 7, 10, 11, 12], substitutes: [13] }))

      const response = await post({ action: 'updateMatch', ...validMatchBody, opponent: 'Templeuve B' })

      expect(response.status).toBe(200)
      expect((await response.json()).match).toMatchObject({
        opponent: 'Templeuve B',
        starters: [4, 7, 10, 11, 12],
        substitutes: [13],
        liveSession: running,
      })
    })

    it('ne touche pas à la composition quand elle n’est pas envoyée', async () => {
      respondWith(match({ starters: [4, 7], substitutes: [10] }))

      const response = await post({ action: 'updateMatch', ...validMatchBody })

      expect((await response.json()).match).toMatchObject({ starters: [4, 7], substitutes: [10] })
    })

    it.each([
      ['plus de titulaires que de joueurs sur le terrain', { starters: [4, 7, 10, 11, 12, 14], substitutes: [] }, 'maximum 5 titulaires'],
      ['un joueur titulaire et remplaçant', { starters: [4], substitutes: [4] }, 'à la fois titulaire et remplaçant'],
      ['des remplaçants sans titulaire', { starters: [], substitutes: [4] }, 'titulaires avant les remplaçants'],
    ])('refuse %s', async (_label, lineup, error) => {
      respondWith(match())

      const response = await post({ action: 'updateMatch', ...validMatchBody, ...lineup })

      expect(response.status).toBe(400)
      expect((await response.json()).error).toContain(error)
    })
  })

  describe('match terminé en direct', () => {
    const liveSession = {
      date: '2026-12-20',
      team: 'E1' as const,
      slotColumn: 0,
      phase: 'finished' as const,
      elapsedSeconds: 600,
      runningSince: null,
      starters: [4, 7, 10, 11, 12],
      substitutes: [],
      events: [],
      completed: true,
    }
    const liveMatch = match({
      goalsFor: 2,
      goalsAgainst: 1,
      mode: 'live',
      liveSession,
      players: [{ number: 7, minutes: 10, goals: 2, assists: 0 }],
      playedPlayers: [4, 7, 10, 11, 12],
    })

    it('garde les statistiques du direct quand seules les infos du match changent', async () => {
      respondWith(liveMatch)

      const response = await post({ action: 'updateMatch', ...validMatchBody, opponent: 'Templeuve B', goalsFor: 2, goalsAgainst: 1 })

      expect((await response.json()).match).toMatchObject({
        opponent: 'Templeuve B',
        mode: 'live',
        liveSession,
        players: [{ number: 7, minutes: 10, goals: 2, assists: 0 }],
        playedPlayers: [4, 7, 10, 11, 12],
      })
    })

    it('ignore la composition envoyée tant que l’éducateur ne corrige pas les statistiques', async () => {
      respondWith(liveMatch)

      const response = await post({
        action: 'updateMatch', ...validMatchBody, goalsFor: 2, goalsAgainst: 1,
        starters: [4, 7, 10, 11, 12, 14], substitutes: [],
      })

      expect(response.status).toBe(200)
      expect((await response.json()).match).toMatchObject({ mode: 'live', liveSession, playedPlayers: [4, 7, 10, 11, 12] })
    })

    it('passe en saisie manuelle quand l’éducateur corrige les statistiques', async () => {
      respondWith(liveMatch)

      const response = await post({
        action: 'updateMatch',
        ...validMatchBody,
        goalsFor: 2,
        goalsAgainst: 1,
        editStats: true,
        players: [{ number: 4, goals: 1 }, { number: 7, goals: 1 }],
        playedPlayers: [4, 7],
      })

      expect((await response.json()).match).toMatchObject({
        mode: 'manual',
        liveSession: null,
        players: [{ number: 4, minutes: 0, goals: 1, assists: 0 }, { number: 7, minutes: 0, goals: 1, assists: 0 }],
        playedPlayers: [4, 7],
      })
    })
  })
})

describe('POST deleteMatch', () => {
  it('répond 404 pour un match inconnu', async () => {
    vi.mocked(deleteTournamentMatch).mockResolvedValue(false)

    expect((await post({ action: 'deleteMatch', tournamentId: TOURNAMENT_ID, matchId: 'absent' })).status).toBe(404)
  })

  it('refuse une requête incomplète', async () => {
    expect((await post({ action: 'deleteMatch', tournamentId: TOURNAMENT_ID })).status).toBe(400)
  })
})

describe('POST addMatches', () => {
  it('lie les matchs du calendrier compris dans le tournoi', async () => {
    vi.mocked(getMatchResults).mockResolvedValue(emptyResults([calendarEntry()]))
    vi.mocked(addTournamentMatches).mockResolvedValue([])

    const response = await post({
      action: 'addMatches',
      tournamentId: TOURNAMENT_ID,
      matches: [{ date: '20/12/2026', team: 'E1', slotColumn: 2 }],
    })

    expect(response.status).toBe(200)
    expect(addTournamentMatches).toHaveBeenCalledWith(TOURNAMENT_ID, [{ date: '2026-12-20', team: 'E1', slotColumn: 2 }])
  })

  it('refuse un créneau qui n’existe pas dans la feuille', async () => {
    const response = await post({
      action: 'addMatches',
      tournamentId: TOURNAMENT_ID,
      matches: [{ date: '2026-12-20', team: 'E1', slotColumn: 3 }],
    })

    expect(response.status).toBe(400)
  })

  it('refuse un match d’une autre équipe', async () => {
    vi.mocked(getMatchResults).mockResolvedValue(emptyResults([calendarEntry({ team: 'E2' })]))

    const response = await post({
      action: 'addMatches',
      tournamentId: TOURNAMENT_ID,
      matches: [{ date: '2026-12-20', team: 'E2', slotColumn: 2 }],
    })

    expect(response.status).toBe(400)
  })

  it('refuse un match qui a disparu du calendrier', async () => {
    const response = await post({
      action: 'addMatches',
      tournamentId: TOURNAMENT_ID,
      matches: [{ date: '2026-12-20', team: 'E1', slotColumn: 2 }],
    })

    expect(response.status).toBe(409)
    expect(addTournamentMatches).not.toHaveBeenCalled()
  })
})

describe('POST importAgenda', () => {
  it('crée le tournoi depuis l’agenda avec le format des notes et lie ses matchs', async () => {
    vi.mocked(getTournaments).mockResolvedValue([])
    vi.mocked(getTeamPlanningEvents).mockResolvedValue([
      planningEvent({ tournamentFormat: 'football8', notes: 'Format : 2 périodes de 15 min' }),
    ])
    vi.mocked(getMatchResults).mockResolvedValue(emptyResults([
      calendarEntry({ slotColumn: 6 }),
      calendarEntry({ slotColumn: 2 }),
      calendarEntry({ slotColumn: 10, date: '21/12/2026' }),
      calendarEntry({ slotColumn: 14, resultLabel: 'Annulé' }),
      calendarEntry({ slotColumn: 18, team: 'E2' }),
    ]))
    vi.mocked(addTournamentMatches).mockResolvedValue([])

    const response = await post({ action: 'importAgenda', eventId: EVENT_ID })

    expect(response.status).toBe(201)
    const created = vi.mocked(createTournament).mock.calls[0][0] as Tournament
    expect(created).toMatchObject({ surface: 'outdoor', playersOnPitch: 8, periods: 2, minutesPerPeriod: 15, city: 'Genech' })
    expect(addTournamentMatches).toHaveBeenCalledWith(created.id, [
      { date: '2026-12-20', team: 'E1', slotColumn: 2 },
      { date: '2026-12-20', team: 'E1', slotColumn: 6 },
    ])
  })

  it('utilise le format futsal par défaut', async () => {
    vi.mocked(getTournaments).mockResolvedValue([])
    vi.mocked(getTeamPlanningEvents).mockResolvedValue([planningEvent({ tournamentFormat: '' })])

    await post({ action: 'importAgenda', eventId: EVENT_ID })

    expect(createTournament).toHaveBeenCalledWith(expect.objectContaining({
      surface: 'indoor', playersOnPitch: 5, periods: 1, minutesPerPeriod: 10,
    }))
    expect(addTournamentMatches).not.toHaveBeenCalled()
  })

  it('refuse d’importer deux fois le même tournoi', async () => {
    vi.mocked(getTeamPlanningEvents).mockResolvedValue([planningEvent({ title: 'TOURNOI DE NOËL' })])

    const response = await post({ action: 'importAgenda', eventId: EVENT_ID })

    expect(response.status).toBe(409)
    expect(createTournament).not.toHaveBeenCalled()
  })

  it('répond 404 si l’événement n’est pas un tournoi', async () => {
    vi.mocked(getTeamPlanningEvents).mockResolvedValue([planningEvent({ type: 'match' })])

    expect((await post({ action: 'importAgenda', eventId: EVENT_ID })).status).toBe(404)
  })
})

describe('terminer un tournoi', () => {
  it.each([true, false])('enregistre finished = %s sans toucher au reste', async (finished) => {
    const current = { ...tournament(), finished: !finished }
    vi.mocked(updateTournament).mockImplementation(async (_id, updater) => updater(current))

    const response = await post({ action: 'setFinished', tournamentId: TOURNAMENT_ID, finished })

    expect(response.status).toBe(200)
    expect((await response.json()).tournament).toMatchObject({ name: current.name, finished })
  })

  it('refuse une valeur qui n’est pas un booléen', async () => {
    const response = await post({ action: 'setFinished', tournamentId: TOURNAMENT_ID, finished: 'oui' })

    expect(response.status).toBe(400)
    expect(updateTournament).not.toHaveBeenCalled()
  })
})
