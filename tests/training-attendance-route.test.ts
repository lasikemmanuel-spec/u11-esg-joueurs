import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/educator-auth', () => ({
  getEducatorSession: vi.fn(async () => ({ username: 'coach', displayName: 'Coach', role: 'educator' })),
  hasEducatorAccess: () => true,
  isSameOriginRequest: () => true,
}))
vi.mock('@/lib/players', () => ({
  getRoster: vi.fn(async () => ({ players: [{ number: 7 }] })),
}))
vi.mock('@/lib/training-attendance', () => ({
  saveTrainingAttendance: vi.fn(async () => ({ date: '2026-12-23', playersSaved: 1, created: false })),
}))
vi.mock('@/lib/training-cancellations', () => ({
  getTrainingCancellations: vi.fn(async () => []),
}))
vi.mock('@/lib/security-logger', () => ({
  logSecurityEvent: vi.fn(),
  getClientIp: vi.fn(() => '127.0.0.1'),
  getUserAgent: vi.fn(() => 'test'),
}))

import { POST } from '@/app/api/educators/training-attendance/route'
import { saveTrainingAttendance } from '@/lib/training-attendance'
import { isTrainingEntryClosed } from '@/lib/training-attendance-shared'

function save(date: string) {
  return POST(new Request('https://club.test/api/educators/training-attendance', {
    method: 'POST',
    body: JSON.stringify({ date, entries: [{ number: 7, status: 'P' }] }),
  }))
}

describe('présences : pas de saisie sur une séance à venir', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.stubEnv('VERCEL_ENV', 'production')
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-23T12:00:00Z'))
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllEnvs()
  })

  it('refuse une date future sans rien écrire', async () => {
    expect((await save('2027-01-05')).status).toBe(400)
    expect(saveTrainingAttendance).not.toHaveBeenCalled()
  })

  it('accepte le jour même', async () => {
    expect((await save('2026-12-23')).status).toBe(200)
    expect(saveTrainingAttendance).toHaveBeenCalledOnce()
  })

  it('accepte la veille de la séance', async () => {
    expect((await save('2026-12-24')).status).toBe(200)
    expect(saveTrainingAttendance).toHaveBeenCalledOnce()
  })

  it('ouvre la saisie la veille à minuit, heure de Paris', () => {
    expect(isTrainingEntryClosed('2026-12-25', new Date('2026-12-23T22:59:00Z'))).toBe(true)
    expect(isTrainingEntryClosed('2026-12-25', new Date('2026-12-23T23:00:00Z'))).toBe(false)
  })
})
