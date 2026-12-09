import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/educator-auth', () => ({
  getEducatorSession: vi.fn(),
  hasEducatorAccess: (educator: { role: string }) =>
    educator.role === 'educator' || educator.role === 'admin',
  isSameOriginRequest: vi.fn(),
}))

vi.mock('@/lib/match-results', () => ({
  getMatchResults: vi.fn(),
}))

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
vi.mock('@/lib/security-logger', () => ({
  getClientIp: vi.fn(() => '127.0.0.1'),
  getUserAgent: vi.fn(() => 'test'),
  logSecurityEvent: vi.fn(),
}))
vi.mock('next/cache', () => ({ revalidateTag: vi.fn() }))

import { isSameOriginRequest, getEducatorSession } from '@/lib/educator-auth'
import { getMatchResults, type TeamMatchResults } from '@/lib/match-results'
import { getSavedLiveMatches } from '@/lib/live-match-store'
import { GET, PATCH } from '@/app/api/educators/live-match/route'

describe('GET /api/educators/live-match?active=1', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.stubEnv('VERCEL_ENV', 'production')
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-06T11:00:00.000Z'))
    vi.mocked(getEducatorSession).mockResolvedValue({
      username: 'coach',
      displayName: 'Coach',
      role: 'educator',
    })
  })

  it('keeps an unfinished match from yesterday available to resume', async () => {
    const match = {
      date: '05/12/2026',
      team: 'E1' as const,
      slotColumn: 2,
      opponent: 'Radinghem',
      competition: 'Championnat',
      homeAway: 'Domicile',
      kickoffTime: '10:00',
      resultLabel: '',
      goalsFor: null,
      goalsAgainst: null,
    }
    vi.mocked(getMatchResults).mockResolvedValue({
      E1: [],
      E2: [],
      matchTypes: { E1: [], E2: [] },
      entries: [match],
    } satisfies TeamMatchResults)
    vi.mocked(getSavedLiveMatches).mockResolvedValue([{
      date: '2026-12-05',
      team: 'E1',
      slotColumn: 2,
      phase: 'finished',
      elapsedSeconds: 3000,
      runningSince: null,
      starters: [1],
      substitutes: [],
      events: [],
      completed: false,
    }])

    const response = await GET(new Request('https://club.example/api/educators/live-match?active=1'))

    expect(response.status).toBe(200)
    expect((await response.json()).matches).toEqual([
      { match: { ...match, date: '2026-12-05' }, phase: 'finished' },
    ])
  })

  it('blocks PATCH duration updates outside production', async () => {
    vi.stubEnv('VERCEL_ENV', 'preview')
    vi.mocked(isSameOriginRequest).mockReturnValue(true)

    const response = await PATCH(new Request('https://club.example/api/educators/live-match', {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ id: 'match-1', durationMinutes: 50 }),
    }))

    expect(response.status).toBe(403)
  })
})
