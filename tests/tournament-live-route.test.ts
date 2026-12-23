import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/educator-auth', () => ({
  getEducatorSession: vi.fn(),
  hasEducatorAccess: (educator: { role: string }) =>
    educator.role === 'educator' || educator.role === 'admin',
  isSameOriginRequest: vi.fn(),
}))
vi.mock('@/lib/players', () => ({ getRoster: vi.fn() }))
vi.mock('@/lib/tournaments-store', () => ({
  getTournaments: vi.fn(),
  updateTournamentMatch: vi.fn(),
}))
vi.mock('@/lib/security-logger', () => ({
  getClientIp: vi.fn(() => '127.0.0.1'),
  getUserAgent: vi.fn(() => 'test'),
  logSecurityEvent: vi.fn(),
}))

import { getEducatorSession, isSameOriginRequest } from '@/lib/educator-auth'
import { getRoster } from '@/lib/players'
import { getTournaments, updateTournamentMatch } from '@/lib/tournaments-store'
import { logSecurityEvent } from '@/lib/security-logger'
import type { LiveMatchSession } from '@/lib/live-match-shared'
import type { TournamentMatch, TournamentWithMatches } from '@/lib/tournaments-shared'
import { GET, POST } from '@/app/api/educators/tournaments/live/route'

const URL_BASE = 'https://club.example/api/educators/tournaments/live'

function match(overrides: Partial<TournamentMatch> = {}): TournamentMatch {
  return {
    id: 'm-2',
    tournamentId: 't-1',
    matchNumber: 2,
    date: '2026-12-20',
    team: 'E1',
    slotColumn: 0,
    stage: 'Poule',
    kickoffTime: '10:00',
    opponent: 'Hem',
    periods: 1,
    minutesPerPeriod: 10,
    goalsFor: null,
    goalsAgainst: null,
    shootout: null,
    starters: [1, 2],
    substitutes: [3],
    playedPlayers: [],
    players: [],
    elapsedSeconds: 0,
    mode: 'pending',
    liveSession: null,
    ...overrides,
  }
}

function session(overrides: Partial<LiveMatchSession> = {}): LiveMatchSession {
  return {
    date: '2026-12-20',
    team: 'E1',
    slotColumn: 0,
    format: { periods: 1, minutesPerPeriod: 10 },
    phase: 'firstHalf',
    elapsedSeconds: 0,
    runningSince: '2026-12-20T10:00:00.000Z',
    starters: [1, 2],
    substitutes: [3],
    events: [],
    completed: false,
    ...overrides,
  }
}

let currentMatch: TournamentMatch
let tournament: TournamentWithMatches

function buildTournament(matches: TournamentMatch[]): TournamentWithMatches {
  return {
    id: 't-1',
    name: 'Tournoi de Noël',
    team: 'E1',
    surface: 'indoor',
    address: '',
    city: 'Genech',
    location: 'Salle Coubertin, Genech',
    startDate: '2026-12-20',
    endDate: '2026-12-20',
    periods: 1,
    minutesPerPeriod: 10,
    playersOnPitch: 5,
    convokedPlayers: [1, 2, 3, 9],
    finalRanking: '',
    createdAt: '2026-12-01T10:00:00.000Z',
    matches,
  }
}

function setMatch(next: TournamentMatch, others: TournamentMatch[] = []) {
  currentMatch = next
  tournament = buildTournament([...others, next])
  vi.mocked(getTournaments).mockResolvedValue([tournament])
}

function post(body: Record<string, unknown>) {
  return POST(new Request(URL_BASE, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ tournamentId: 't-1', matchId: 'm-2', ...body }),
  }))
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-12-20T10:05:00.000Z'))
  vi.mocked(getEducatorSession).mockResolvedValue({ username: 'coach', displayName: 'Coach', role: 'educator' })
  vi.mocked(isSameOriginRequest).mockReturnValue(true)
  vi.mocked(getRoster).mockResolvedValue({
    club: 'ESG', title: 'U11', players: [1, 2, 3, 4, 5, 6, 7].map((number) => ({ number })),
  } as Awaited<ReturnType<typeof getRoster>>)
  vi.mocked(updateTournamentMatch).mockImplementation(async (_tournamentId, _matchId, updater) => updater(currentMatch, tournament))
  setMatch(match())
})

describe('GET /api/educators/tournaments/live', () => {
  it('exige une connexion éducateur', async () => {
    vi.mocked(getEducatorSession).mockResolvedValue(null)
    expect((await GET(new Request(`${URL_BASE}?active=1`))).status).toBe(401)
    vi.mocked(getEducatorSession).mockRejectedValue(new Error('Sheets (429)'))
    expect((await GET(new Request(`${URL_BASE}?active=1`))).status).toBe(429)
  })

  it('liste les directs de tournoi en cours seulement', async () => {
    setMatch(match({ liveSession: session() }), [
      match({ id: 'm-1', matchNumber: 1, liveSession: session({ phase: 'ready', runningSince: null }) }),
      match({ id: 'm-3', matchNumber: 3, liveSession: session({ phase: 'finished', runningSince: null, completed: true }) }),
      match({ id: 'm-4', matchNumber: 4, slotColumn: 6, liveSession: session() }),
    ])
    const response = await GET(new Request(`${URL_BASE}?active=1`))
    expect(await response.json()).toEqual({
      matches: [{
        kind: 'tournament',
        tournamentId: 't-1',
        matchId: 'm-2',
        tournamentName: 'Tournoi de Noël',
        stage: 'Poule',
        location: 'Salle Coubertin, Genech',
        surface: 'indoor',
        playersOnPitch: 5,
        periods: 1,
        minutesPerPeriod: 10,
        matchNumber: 2,
        date: '2026-12-20',
        team: 'E1',
        opponent: 'Hem',
        kickoffTime: '10:00',
        phase: 'firstHalf',
      }],
    })
  })

  it('renvoie le match, sa session et les cumuls des matchs précédents', async () => {
    const previous = match({
      id: 'm-1',
      matchNumber: 1,
      starters: [1, 2, 4, 5, 6],
      substitutes: [],
      elapsedSeconds: 600,
      players: [{ number: 1, minutes: 10, goals: 2, assists: 0 }],
    })
    setMatch(match({ liveSession: session() }), [previous, match({ id: 'm-3', matchNumber: 3, starters: [7], elapsedSeconds: 600 })])
    const response = await GET(new Request(`${URL_BASE}?tournamentId=t-1&matchId=m-2`))
    expect(response.status).toBe(200)
    const body = await response.json()
    expect(body.session).toEqual(session())
    expect(body.officialLineup).toEqual({ starters: [1, 2], substitutes: [3] })
    expect(body.match.id).toBe('m-2')
    expect(body.tournamentContext).toMatchObject({
      id: 't-1', matchId: 'm-2', name: 'Tournoi de Noël', stage: 'Poule', location: 'Salle Coubertin, Genech',
      surface: 'indoor', playersOnPitch: 5, periods: 1, minutesPerPeriod: 10, matchNumber: 2,
    })
    expect(body.tournamentContext.previousPlayerTotals).toEqual([
      { number: 1, minutes: 10, targetMinutes: 10, goals: 2, assists: 0 },
      { number: 2, minutes: 0, targetMinutes: 10, goals: 0, assists: 0 },
      { number: 3, minutes: 0, targetMinutes: 0, goals: 0, assists: 0 },
      { number: 9, minutes: 0, targetMinutes: 0, goals: 0, assists: 0 },
      { number: 4, minutes: 0, targetMinutes: 10, goals: 0, assists: 0 },
      { number: 5, minutes: 0, targetMinutes: 10, goals: 0, assists: 0 },
      { number: 6, minutes: 0, targetMinutes: 10, goals: 0, assists: 0 },
    ])
  })

  it('signale des identifiants manquants ou un match introuvable', async () => {
    expect((await GET(new Request(`${URL_BASE}?tournamentId=t-1`))).status).toBe(400)
    expect((await GET(new Request(`${URL_BASE}?tournamentId=t-1&matchId=m-9`))).status).toBe(404)
  })
})

describe('POST /api/educators/tournaments/live', () => {
  it('refuse une requête d’une autre origine ou sans identifiants', async () => {
    vi.mocked(isSameOriginRequest).mockReturnValue(false)
    expect((await post({ action: 'save' })).status).toBe(403)
    vi.mocked(isSameOriginRequest).mockReturnValue(true)
    const response = await POST(new Request(URL_BASE, { method: 'POST', body: JSON.stringify({ action: 'save' }) }))
    expect(response.status).toBe(400)
  })

  describe('setLineup', () => {
    it('enregistre la composition et la reporte sur un direct préparé', async () => {
      setMatch(match({ liveSession: session({ phase: 'ready', runningSince: null }) }))
      const response = await post({ action: 'setLineup', starters: [4, 5], substitutes: [6] })
      expect(response.status).toBe(200)
      const { match: updated } = await response.json()
      expect(updated).toMatchObject({ starters: [4, 5], substitutes: [6] })
      expect(updated.liveSession).toMatchObject({ starters: [4, 5], substitutes: [6] })
    })

    it('refuse une composition vide, hors effectif ou avec un joueur en double', async () => {
      expect((await post({ action: 'setLineup', starters: [], substitutes: [1] })).status).toBe(400)
      expect((await post({ action: 'setLineup', starters: [42], substitutes: [] })).status).toBe(400)
      const duplicate = await post({ action: 'setLineup', starters: [1], substitutes: [1] })
      expect(duplicate.status).toBe(400)
      expect((await duplicate.json()).error).toBe('Un joueur ne peut pas être à la fois titulaire et remplaçant.')
    })

    it('refuse trop de titulaires ou un direct déjà lancé', async () => {
      const tooMany = await post({ action: 'setLineup', starters: [1, 2, 3, 4, 5, 6], substitutes: [] })
      expect(tooMany.status).toBe(500)
      expect((await tooMany.json()).error).toBe('Ce tournoi autorise au maximum 5 titulaires sur le terrain.')

      setMatch(match({ liveSession: session() }))
      const started = await post({ action: 'setLineup', starters: [1, 2], substitutes: [] })
      expect(started.status).toBe(500)
      expect((await started.json()).error).toBe('Le direct a déjà démarré : modifie la composition depuis la console en direct.')
    })
  })

  describe('save / finalize / reset', () => {
    it('refuse une session invalide', async () => {
      expect((await post({ action: 'save', session: session({ phase: 'halftime' }) })).status).toBe(400)
      expect((await post({ action: 'save', session: session({ format: undefined, phase: 'thirdPeriod' }) })).status).toBe(400)
      expect((await post({ action: 'pause', session: session() })).status).toBe(400)
      expect((await post({ action: 'save', session: session({ starters: [1, 1] }) })).status).toBe(400)
    })

    it('refuse un joueur hors effectif, trop de titulaires ou un match inconnu', async () => {
      expect((await post({ action: 'save', session: session({ substitutes: [42] }) })).status).toBe(400)
      const tooMany = await post({ action: 'save', session: session({ starters: [1, 2, 3, 4, 5, 6], substitutes: [] }) })
      expect(tooMany.status).toBe(400)
      expect((await tooMany.json()).error).toBe('Ce tournoi autorise au maximum 5 titulaires sur le terrain.')
      const unknown = await POST(new Request(URL_BASE, {
        method: 'POST',
        body: JSON.stringify({ tournamentId: 't-1', matchId: 'm-9', action: 'save', session: session() }),
      }))
      expect(unknown.status).toBe(404)
    })

    it('sauvegarde le direct en forçant les identifiants du tournoi', async () => {
      const response = await post({ action: 'save', session: session({ slotColumn: 4 }) })
      expect(response.status).toBe(200)
      const body = await response.json()
      const expectedSession = { ...session(), tournamentId: 't-1', tournamentMatchId: 'm-2' }
      expect(body.session).toEqual(expectedSession)
      expect(body.match).toMatchObject({ mode: 'live', elapsedSeconds: 300, periods: 1, minutesPerPeriod: 10, liveSession: expectedSession })
    })

    it('garde le mode du match tant que le direct est seulement préparé', async () => {
      const response = await post({ action: 'save', session: session({ phase: 'ready', runningSince: null, format: { periods: 2, minutesPerPeriod: 12 } }) })
      expect((await response.json()).match).toMatchObject({ mode: 'pending', periods: 2, minutesPerPeriod: 12 })
    })

    it('refuse un match validé, un chronomètre qui recule et des actions hors chronomètre', async () => {
      setMatch(match({ liveSession: session({ phase: 'finished', runningSince: null, elapsedSeconds: 600, completed: true }) }))
      expect((await post({ action: 'save', session: session() })).status).toBe(409)

      setMatch(match({ liveSession: session({ runningSince: null, elapsedSeconds: 500 }) }))
      expect((await post({ action: 'save', session: session({ runningSince: null, elapsedSeconds: 100 }) })).status).toBe(409)

      setMatch(match())
      const outOfClock = await post({ action: 'save', session: session({ events: [{ id: 'g1', kind: 'goal', minute: 9, side: 'for' }] }) })
      expect(outOfClock.status).toBe(500)
      expect((await outOfClock.json()).error).toBe('Les actions doivent être saisies dans l’ordre et ne pas dépasser le chronomètre.')
    })

    it('valide le match : score, joueurs et session complétée', async () => {
      const finished = session({
        phase: 'finished',
        runningSince: null,
        elapsedSeconds: 600,
        events: [{ id: 'g1', kind: 'goal', minute: 4, side: 'for', scorerNumber: 2, assistNumber: 1 }],
      })
      const response = await post({ action: 'finalize', session: finished })
      expect(response.status).toBe(200)
      const body = await response.json()
      const completed = { ...finished, tournamentId: 't-1', tournamentMatchId: 'm-2', completed: true }
      expect(body.session).toEqual(completed)
      expect(body.summary).toMatchObject({ goalsFor: 1, goalsAgainst: 0, elapsedSeconds: 600 })
      expect(body.match).toMatchObject({
        goalsFor: 1, goalsAgainst: 0, mode: 'live', playedPlayers: [1, 2, 3], elapsedSeconds: 600, liveSession: completed,
      })
      expect(logSecurityEvent).toHaveBeenCalledWith(expect.objectContaining({ detail: 'action=tournament_finalize tournament=t-1 match=m-2' }))
    })

    it('refuse de valider tant que le chronomètre tourne ou que le match n’est pas fini', async () => {
      expect((await post({ action: 'finalize', session: session() })).status).toBe(400)
      expect((await post({ action: 'save', session: session({ phase: 'finished' }) })).status).toBe(400)
    })

    it('réinitialise le direct et efface le résultat', async () => {
      setMatch(match({ goalsFor: 2, goalsAgainst: 1, mode: 'live', players: [{ number: 1, minutes: 10, goals: 2, assists: 0 }], liveSession: session({ completed: true, phase: 'finished', runningSince: null }) }))
      const ready = session({ phase: 'ready', runningSince: null })
      const response = await post({ action: 'reset', session: ready })
      expect(response.status).toBe(200)
      expect((await response.json()).match).toMatchObject({
        goalsFor: null, goalsAgainst: null, shootout: null, players: [], playedPlayers: [], elapsedSeconds: 0, mode: 'pending',
        liveSession: { ...ready, tournamentId: 't-1', tournamentMatchId: 'm-2' },
      })
      expect(logSecurityEvent).toHaveBeenCalledWith(expect.objectContaining({ detail: 'action=tournament_reset tournament=t-1 match=m-2' }))
      expect((await post({ action: 'reset', session: session() })).status).toBe(400)
    })

    it('traduit la saturation de Google Sheets', async () => {
      vi.mocked(getRoster).mockRejectedValue(new Error('Sheets (429)'))
      const response = await post({ action: 'save', session: session() })
      expect(response.status).toBe(429)
      expect((await response.json()).error).toBe('Google Sheets est temporairement saturé. Réessaie dans quelques instants.')
    })
  })
})
