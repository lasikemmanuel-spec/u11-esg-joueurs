import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { GET } from '@/app/api/cron/upstash-keepalive/route'
import { pingLoginRateLimiter } from '@/lib/login-rate-limit'

vi.mock('@/lib/login-rate-limit', () => ({ pingLoginRateLimiter: vi.fn() }))

function request(authorization?: string) {
  return new Request('https://example.test/api/cron/upstash-keepalive', {
    headers: authorization ? { authorization } : {},
  })
}

describe('upstash keepalive cron route', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.stubEnv('CRON_SECRET', 'test-cron-secret')
  })

  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('rejects calls without the cron secret', async () => {
    expect((await GET(request())).status).toBe(401)
    expect((await GET(request('Bearer wrong'))).status).toBe(401)
    expect(pingLoginRateLimiter).not.toHaveBeenCalled()
  })

  it('rejects every call when the cron secret is not configured', async () => {
    vi.stubEnv('CRON_SECRET', '')

    expect((await GET(request('Bearer '))).status).toBe(401)
    expect(pingLoginRateLimiter).not.toHaveBeenCalled()
  })

  it('reads Upstash when Vercel calls the route', async () => {
    const result = await GET(request('Bearer test-cron-secret'))

    expect(result.status).toBe(200)
    expect(pingLoginRateLimiter).toHaveBeenCalledOnce()
  })

  it('reports a failure when Upstash is unavailable', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(pingLoginRateLimiter).mockRejectedValue(new Error('Upstash unavailable'))

    expect((await GET(request('Bearer test-cron-secret'))).status).toBe(503)
  })
})
