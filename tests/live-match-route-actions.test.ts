import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/educator-auth', () => ({
  getEducatorSession: vi.fn(),
  hasEducatorAccess: (educator: { role: string }) =>
    educator.role === 'educator' || educator.role === 'admin',
  isSameOriginRequest: vi.fn(),
}))
vi.mock('@/lib/match-results', () => ({ getMatchResults: vi.fn() }))
vi.mock('@/lib/live-match-store', () => ({
  getSavedLiveMatches: vi.fn(),
  getSavedLiveMatch: vi.fn(),
  getSavedLiveMatchHistory: vi.fn(),
  archiveLiveMatchHistory: vi.fn(),
  finalizeLiveMatch: vi.fn(),
  resetFinalizedLiveMatch: vi.fn(),
  saveLiveMatchSession: vi.fn(),
  updateLiveMatchHistoryEntry: vi.fn(),
}))
vi.mock('@/lib/players', () => ({ getRoster: vi.fn() }))
vi.mock('@/lib/match-lineups', () => ({ getMatchLineups: vi.fn() }))
vi.mock('@/lib/tournaments-store', () => ({ getTournaments: vi.fn() }))
vi.mock('@/lib/security-logger', () => ({
  getClientIp: vi.fn(() => '127.0.0.1'),
  getUserAgent: vi.fn(() => 'test'),
  logSecurityEvent: vi.fn(),
}))
vi.mock('next/cache', () => ({ revalidateTag: vi.fn() }))

import { getEducatorSession, isSameOriginRequest } from '@/lib/educator-auth'
import { getMatchResults, type MatchSheetEntry } from '@/lib/match-results'
import {
  archiveLiveMatchHistory,
  finalizeLiveMatch,
  getSavedLiveMatch,
  getSavedLiveMatches,
  getSavedLiveMatchHistory,
  resetFinalizedLiveMatch,
  saveLiveMatchSession,
  updateLiveMatchHistoryEntry,
} from '@/lib/live-match-store'
import { getRoster } from '@/lib/players'
import { getMatchLineups } from '@/lib/match-lineups'
import { getTournaments } from '@/lib/tournaments-store'
import { logSecurityEvent } from '@/lib/security-logger'
import type { LiveMatchHistoryEntry, LiveMatchSession } from '@/lib/live-match-shared'
import type { TournamentMatch, TournamentWithMatches } from '@/lib/tournaments-shared'
import { GET, PATCH, POST } from '@/app/api/educators/live-match/route'

const URL_BASE = 'https://club.example/api/educators/live-match'

function entry(overrides: Partial<MatchSheetEntry> = {}): MatchSheetEntry {
  return {
    date: '05/12/2026',
    team: 'E1',
    slotColumn: 2,
    opponent: 'Radinghem',
    competition: 'Championnat',
    homeAway: 'Domicile',
    kickoffTime: '10:00',
    resultLabel: '',
    goalsFor: null,
    goalsAgainst: null,
    ...overrides,
  }
}

function session(overrides: Partial<LiveMatchSession> = {}): LiveMatchSession {
  return {
    date: '2026-12-05',
    team: 'E1',
    slotColumn: 2,
    phase: 'firstHalf',
    elapsedSeconds: 0,
    runningSince: '2026-12-05T10:00:00.000Z',
    starters: [1, 2],
    substitutes: [3],
    events: [],
    completed: false,
    ...overrides,
  }
}

function linkedTournament(overrides: Partial<TournamentWithMatches> = {}): TournamentWithMatches {
  const linked = (matchNumber: number, slotColumn: number) => ({
    id: `m-${matchNumber}`, tournamentId: 't-1', matchNumber, date: '2026-12-05', team: 'E1', slotColumn,
  }) as TournamentMatch
  return {
    id: 't-1',
    name: 'Plateau',
    team: 'E1',
    surface: 'indoor',
    address: '',
    city: 'Genech',
    location: 'Genech',
    startDate: '2026-12-05',
    endDate: '2026-12-05',
    periods: 1,
    minutesPerPeriod: 10,
    playersOnPitch: 5,
    convokedPlayers: [],
    finalRanking: '',
    createdAt: '2026-12-01T10:00:00.000Z',
    matches: [linked(1, 6), linked(2, 2)],
    ...overrides,
  }
}

function post(action: string, body: LiveMatchSession | unknown) {
  return POST(new Request(URL_BASE, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ action, session: body }),
  }))
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubEnv('VERCEL_ENV', 'production')
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-12-05T10:20:00.000Z'))
  vi.mocked(getEducatorSession).mockResolvedValue({ username: 'coach', displayName: 'Coach', role: 'educator' })
  vi.mocked(isSameOriginRequest).mockReturnValue(true)
  vi.mocked(getMatchResults).mockResolvedValue({ E1: [], E2: [], matchTypes: { E1: [], E2: [] }, entries: [entry()] })
  vi.mocked(getSavedLiveMatch).mockResolvedValue(null)
  vi.mocked(getSavedLiveMatches).mockResolvedValue([])
  vi.mocked(getRoster).mockResolvedValue({
    club: 'ESG', title: 'U11', players: [1, 2, 3, 4].map((number) => ({ number })),
  } as Awaited<ReturnType<typeof getRoster>>)
  vi.mocked(getMatchLineups).mockResolvedValue([{ date: '2026-12-05', team: 'E1', slotColumn: 2, starters: [2, 1], substitutes: [3] }])
  vi.mocked(getTournaments).mockResolvedValue([])
})

describe('POST /api/educators/live-match', () => {
  it('est désactivé hors production', async () => {
    vi.stubEnv('VERCEL_ENV', 'preview')
    expect((await post('save', session())).status).toBe(403)
  })

  it('refuse une session invalide ou une action inconnue', async () => {
    expect((await post('save', session({ slotColumn: 3 }))).status).toBe(400)
    expect((await post('save', session({ phase: 'thirdPeriod' }))).status).toBe(400)
    expect((await post('pause', session())).status).toBe(400)
  })

  it('lance le direct quand la composition correspond à la feuille de match', async () => {
    const response = await post('save', session())
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ ok: true, session: session() })
    expect(saveLiveMatchSession).toHaveBeenCalledWith(session())
    expect(logSecurityEvent).toHaveBeenCalledWith(expect.objectContaining({
      event: 'live_match_modified',
      username: 'coach',
      detail: 'action=save team=E1 date=2026-12-05 phase=firstHalf',
    }))
  })

  it('exige une feuille de match enregistrée avant le premier direct', async () => {
    vi.mocked(getMatchLineups).mockResolvedValue([])
    const response = await post('save', session())
    expect(response.status).toBe(409)
    expect((await response.json()).error).toBe('Enregistre d’abord la feuille de match avec les titulaires et remplaçants.')
  })

  it('refuse un direct sur un match qui a déjà un résultat ou sur un match annulé', async () => {
    vi.mocked(getMatchResults).mockResolvedValue({ E1: [], E2: [], matchTypes: { E1: [], E2: [] }, entries: [entry({ goalsFor: 1, goalsAgainst: 0 })] })
    expect((await post('save', session())).status).toBe(409)
    vi.mocked(getMatchResults).mockResolvedValue({ E1: [], E2: [], matchTypes: { E1: [], E2: [] }, entries: [entry({ resultLabel: 'Annulé' })] })
    const cancelled = await post('save', session())
    expect(cancelled.status).toBe(500)
    expect((await cancelled.json()).error).toBe('Ce match n’est plus disponible dans le calendrier.')
  })

  it('refuse un joueur hors effectif', async () => {
    const response = await post('save', session({ substitutes: [9] }))
    expect(response.status).toBe(400)
    expect((await response.json()).error).toBe('La composition contient un joueur absent de l’effectif.')
  })

  it('applique le nombre de titulaires du tournoi au coup d’envoi', async () => {
    vi.mocked(getTournaments).mockResolvedValue([linkedTournament()])
    const response = await post('save', session())
    expect(response.status).toBe(400)
    expect((await response.json()).error).toBe('Ce tournoi exige 5 titulaires et accepte 3 remplaçants maximum.')
  })

  it('refuse un match déjà validé et un chronomètre qui recule', async () => {
    vi.mocked(getSavedLiveMatch).mockResolvedValue(session({ phase: 'finished', runningSince: null, elapsedSeconds: 3000, completed: true }))
    expect((await post('save', session())).status).toBe(409)

    vi.mocked(getSavedLiveMatch).mockResolvedValue(session({ phase: 'halftime', runningSince: null, elapsedSeconds: 1500 }))
    const response = await post('save', session({ phase: 'halftime', runningSince: null, elapsedSeconds: 600 }))
    expect(response.status).toBe(409)
    expect((await response.json()).error).toBe('Le chronomètre ne peut pas reculer.')
  })

  it('n’accepte une autre composition qu’au coup d’envoi, et si elle correspond à la feuille', async () => {
    vi.mocked(getSavedLiveMatch).mockResolvedValue(session({ phase: 'ready', runningSince: null, starters: [1], substitutes: [2, 3] }))
    expect((await post('save', session())).status).toBe(200)

    vi.mocked(getSavedLiveMatch).mockResolvedValue(session({ phase: 'ready', runningSince: null, starters: [1], substitutes: [2, 3] }))
    const notKickoff = await post('save', session({ phase: 'ready', runningSince: null }))
    expect(notKickoff.status).toBe(409)
    expect((await notKickoff.json()).error).toBe('La composition du match ne peut pas être modifiée de cette manière.')

    vi.mocked(getSavedLiveMatch).mockResolvedValue(session({ phase: 'ready', runningSince: null, starters: [1], substitutes: [2, 3] }))
    vi.mocked(getMatchLineups).mockResolvedValue([{ date: '2026-12-05', team: 'E1', slotColumn: 2, starters: [1], substitutes: [2, 3] }])
    const mismatch = await post('save', session())
    expect(mismatch.status).toBe(409)
    expect((await mismatch.json()).error).toBe('La composition corrigée doit correspondre à la feuille de match enregistrée.')
  })

  it('refuse des actions dans le désordre ou après le chronomètre', async () => {
    vi.mocked(getSavedLiveMatch).mockResolvedValue(session({ elapsedSeconds: 0 }))
    const response = await post('save', session({
      events: [{ id: 'g1', kind: 'goal', minute: 40, side: 'for', scorerNumber: 1 }],
    }))
    expect(response.status).toBe(500)
    expect((await response.json()).error).toBe('Les actions doivent être saisies dans l’ordre et ne pas dépasser le chronomètre.')
  })

  it('valide un match terminé : résultat, archive et session complétée', async () => {
    const finished = session({
      phase: 'finished',
      runningSince: null,
      elapsedSeconds: 3000,
      events: [{ id: 'g1', kind: 'goal', minute: 10, side: 'for', scorerNumber: 1, assistNumber: 2 }],
    })
    vi.mocked(getSavedLiveMatch).mockResolvedValue({ ...finished, events: [] })
    const response = await post('finalize', finished)
    expect(response.status).toBe(200)
    const body = await response.json()
    expect(body.session).toEqual({ ...finished, completed: true })
    expect(body.summary).toMatchObject({ goalsFor: 1, goalsAgainst: 0 })
    expect(finalizeLiveMatch).toHaveBeenCalledWith(finished, expect.objectContaining({ goalsFor: 1 }))
    expect(archiveLiveMatchHistory).toHaveBeenCalledWith({ ...finished, completed: true }, {
      opponent: 'Radinghem', competition: 'Championnat', homeAway: 'Domicile', kickoffTime: '10:00',
    })
    expect(saveLiveMatchSession).toHaveBeenCalledWith({ ...finished, completed: true })
    expect(logSecurityEvent).toHaveBeenCalledWith(expect.objectContaining({ detail: 'action=finalize team=E1 date=2026-12-05' }))
  })

  it('refuse de valider tant que le chronomètre tourne', async () => {
    vi.mocked(getSavedLiveMatch).mockResolvedValue(session())
    const response = await post('finalize', session({ phase: 'secondHalf', elapsedSeconds: 1500 }))
    expect(response.status).toBe(400)
    expect((await response.json()).error).toBe('Arrête le chronomètre avant de valider le match.')
  })

  it('réinitialise un direct, y compris déjà validé', async () => {
    const ready = session({ phase: 'ready', runningSince: null })
    expect((await post('reset', ready)).status).toBe(409)

    vi.mocked(getSavedLiveMatch).mockResolvedValue(session({ elapsedSeconds: 600 }))
    expect((await post('reset', ready)).status).toBe(200)
    expect(saveLiveMatchSession).toHaveBeenCalledWith(ready)

    vi.mocked(getSavedLiveMatch).mockResolvedValue(session({ phase: 'finished', runningSince: null, completed: true }))
    expect((await post('reset', ready)).status).toBe(200)
    expect(resetFinalizedLiveMatch).toHaveBeenCalledWith(ready)

    vi.mocked(getSavedLiveMatch).mockResolvedValue(session())
    expect((await post('reset', session({ phase: 'ready', runningSince: null, starters: [4] }))).status).toBe(400)
  })
})

describe('GET /api/educators/live-match', () => {
  it('refuse un match mal identifié', async () => {
    expect((await GET(new Request(`${URL_BASE}?date=2026-12-05&team=E3&slotColumn=2`))).status).toBe(400)
    expect((await GET(new Request(`${URL_BASE}?date=2025-12-05&team=E1&slotColumn=2`))).status).toBe(400)
  })

  it('renvoie la session, la feuille officielle et les cumuls des matchs précédents du tournoi', async () => {
    vi.mocked(getTournaments).mockResolvedValue([linkedTournament()])
    vi.mocked(getSavedLiveMatch).mockResolvedValue(session())
    vi.mocked(getSavedLiveMatches).mockResolvedValue([session({
      slotColumn: 6,
      phase: 'finished',
      runningSince: null,
      elapsedSeconds: 600,
      starters: [1, 2, 3, 4],
      substitutes: [],
      events: [{ id: 'g1', kind: 'goal', minute: 3, side: 'for', scorerNumber: 4 }],
      completed: true,
    })])

    const response = await GET(new Request(`${URL_BASE}?date=2026-12-05&team=E1&slotColumn=2`))
    expect(response.status).toBe(200)
    const body = await response.json()
    expect(body.session).toEqual(session())
    expect(body.officialLineup).toEqual({ starters: [2, 1], substitutes: [3] })
    expect(body.tournamentContext).toMatchObject({ id: 't-1', name: 'Plateau', playersOnPitch: 5, matchNumber: 2 })
    expect(body.tournamentContext.previousPlayerTotals).toHaveLength(4)
    expect(body.tournamentContext.previousPlayerTotals).toContainEqual({ number: 4, minutes: 10, targetMinutes: 12.5, goals: 1, assists: 0 })
  })

  it('renvoie l’historique trié du plus récent au plus ancien, avec le bilan', async () => {
    const archived = (archivedAt: string, historyStartedAt: string): LiveMatchHistoryEntry => {
      const archivedSession = session({ phase: 'finished', runningSince: null, elapsedSeconds: 3000, completed: true, historyStartedAt })
      return {
        id: `2026-12-05-E1-2-${historyStartedAt}`,
        archivedAt,
        match: { opponent: 'Radinghem', competition: 'Championnat', homeAway: 'Domicile', kickoffTime: '10:00' },
        session: archivedSession,
      } as LiveMatchHistoryEntry
    }
    vi.mocked(getSavedLiveMatchHistory).mockResolvedValue([
      archived('2026-12-05T11:00:00.000Z', '2026-12-05T10:00:00.000Z'),
      archived('2026-12-06T11:00:00.000Z', '2026-12-06T10:00:00.000Z'),
    ])
    const response = await GET(new Request(`${URL_BASE}?history=1`))
    expect(response.status).toBe(200)
    const { history } = await response.json()
    expect(history.map((item: LiveMatchHistoryEntry) => item.archivedAt)).toEqual(['2026-12-06T11:00:00.000Z', '2026-12-05T11:00:00.000Z'])
    expect(history[0].summary).toMatchObject({ goalsFor: 0, goalsAgainst: 0 })
  })

  it('signale un historique invalide', async () => {
    vi.mocked(getSavedLiveMatchHistory).mockResolvedValue([{ id: 'x' } as LiveMatchHistoryEntry])
    const response = await GET(new Request(`${URL_BASE}?history=1`))
    expect(response.status).toBe(500)
    expect((await response.json()).error).toBe('Impossible de charger l’historique des feuilles de match.')
  })
})

describe('PATCH /api/educators/live-match', () => {
  const archivedEntry = {
    id: 'h-1',
    archivedAt: '2026-12-05T11:00:00.000Z',
    match: { opponent: 'Radinghem', competition: 'Championnat', homeAway: 'Domicile', kickoffTime: '10:00' },
    session: session({
      phase: 'finished',
      runningSince: null,
      elapsedSeconds: 3000,
      completed: true,
      events: [{ id: 'g1', kind: 'goal', minute: 42, side: 'for', scorerNumber: 1 }],
    }),
  } as LiveMatchHistoryEntry

  function patch(body: unknown) {
    return PATCH(new Request(URL_BASE, { method: 'PATCH', body: JSON.stringify(body) }))
  }

  it('corrige la durée d’une feuille archivée', async () => {
    vi.mocked(getSavedLiveMatchHistory).mockResolvedValue([archivedEntry])
    const response = await patch({ id: 'h-1', durationMinutes: 45 })
    expect(response.status).toBe(200)
    const corrected = { ...archivedEntry, session: { ...archivedEntry.session, elapsedSeconds: 2700, runningSince: null } }
    expect(updateLiveMatchHistoryEntry).toHaveBeenCalledWith(corrected)
    expect((await response.json()).entry).toEqual(corrected)
  })

  it('refuse une durée plus courte que la dernière action, une feuille inconnue ou des paramètres invalides', async () => {
    vi.mocked(getSavedLiveMatchHistory).mockResolvedValue([archivedEntry])
    expect((await patch({ id: 'h-1', durationMinutes: 30 })).status).toBe(400)
    expect((await patch({ id: 'h-2', durationMinutes: 45 })).status).toBe(404)
    expect((await patch({ id: 'h-1', durationMinutes: 0 })).status).toBe(400)
  })
})

describe('direct du calendrier · deux éducateurs', () => {
  const kickoff = session({ runningSince: '2026-12-05T10:00:00.000Z' })
  const theirs = session({ events: [{ id: 'b', kind: 'goal', side: 'against', minute: 1 }] })
  const mine = session({ events: [{ id: 'c', kind: 'goal', side: 'for', minute: 1 }] })

  it('enregistre les deux saisies et renvoie le match complet', async () => {
    vi.mocked(getSavedLiveMatch).mockResolvedValue(theirs)

    const response = await POST(new Request(URL_BASE, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'save', session: mine, base: kickoff }),
    }))
    const body = await response.json() as { session: LiveMatchSession }

    expect(response.status).toBe(200)
    expect(body.session.events.map((event) => event.id)).toEqual(['b', 'c'])
    expect(saveLiveMatchSession).toHaveBeenCalledWith(body.session)
  })
})
