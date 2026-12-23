import { NextResponse } from 'next/server'
import { pingLoginRateLimiter } from '@/lib/login-rate-limit'

export const runtime = 'nodejs'

function response(body: object, status = 200) {
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } })
}

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) {
    return response({ error: 'Requête non autorisée.' }, 401)
  }

  try {
    await pingLoginRateLimiter()
  } catch (error) {
    console.error('Erreur de maintien en activité d’Upstash:', error)
    return response({ error: 'La base Upstash ne répond pas.' }, 503)
  }
  return response({ ok: true })
}
