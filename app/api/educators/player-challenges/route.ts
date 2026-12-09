import { NextResponse } from 'next/server'
import { revalidateTag } from 'next/cache'
import { getEducatorSession, hasEducatorAccess, isSameOriginRequest } from '@/lib/educator-auth'
import { getRoster } from '@/lib/players'
import { getPlayerJugglingSessions, savePlayerJugglingSession } from '@/lib/player-juggling-challenge'
import { JUGGLING_STYLES, type JugglingStyle } from '@/lib/player-juggling-challenge-shared'
import { getClientIp, getUserAgent, logSecurityEvent } from '@/lib/security-logger'

export const runtime = 'nodejs'

function response(body: object, status = 200) {
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store, private', Vary: 'Cookie' } })
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isJugglingStyle(value: unknown): value is JugglingStyle {
  return JUGGLING_STYLES.some((style) => style === value)
}

export async function GET(request: Request) {
  let educator
  try { educator = await getEducatorSession(request) } catch { return response({ error: 'Connexion indisponible.' }, 503) }
  if (!educator) return response({ error: 'Connexion requise.' }, 401)
  const number = Number(new URL(request.url).searchParams.get('playerNumber'))
  if (!Number.isSafeInteger(number) || number < 0) return response({ error: 'Joueur invalide.' }, 400)
  try {
    const sessions = await getPlayerJugglingSessions(number)
    return response({ sessions, canManage: hasEducatorAccess(educator), enabled: process.env.VERCEL_ENV === 'production' })
  } catch (error) {
    console.error('Erreur de lecture du défi joueur:', error)
    return response({ error: 'Impossible de charger le suivi du défi.' }, 503)
  }
}

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) return response({ error: 'Requête non autorisée.' }, 403)
  if (process.env.VERCEL_ENV !== 'production') return response({ error: 'La saisie est désactivée dans cet aperçu.' }, 403)
  let educator
  try { educator = await getEducatorSession(request) } catch { return response({ error: 'Connexion indisponible.' }, 503) }
  if (!educator) return response({ error: 'Connexion éducateur requise.' }, 401)
  if (!hasEducatorAccess(educator)) return response({ error: 'Accès réservé aux éducateurs.' }, 403)
  if (Number(request.headers.get('content-length') ?? 0) > 10_000) return response({ error: 'Données trop volumineuses.' }, 413)
  let input: unknown
  try { input = await request.json() } catch { return response({ error: 'Données invalides.' }, 400) }
  if (!isRecord(input) || typeof input.playerNumber !== 'number' || !Number.isSafeInteger(input.playerNumber) || typeof input.date !== 'string' || typeof input.target !== 'number' || !Number.isSafeInteger(input.target) || input.target < 1 || input.target > 1000 || !Array.isArray(input.attempts) || input.attempts.length < 1 || input.attempts.length > 3 || !input.attempts.every((attempt) => typeof attempt === 'number' && Number.isSafeInteger(attempt) && attempt >= 0 && attempt <= 1000) || !isJugglingStyle(input.jugglingStyle) || typeof input.note !== 'string' || input.note.length > 180) {
    return response({ error: 'Vérifie la date, le type de jonglage, l’objectif et les essais (0 à 1000 jongles).' }, 400)
  }
  const date = input.date
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(`${date}T00:00:00Z`)) || new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10) !== date) return response({ error: 'Date invalide.' }, 400)
  try {
    const roster = await getRoster()
    const player = roster.players.find((item) => item.number === input.playerNumber)
    if (!player) return response({ error: 'Joueur introuvable dans l’effectif.' }, 409)
    const saved = await savePlayerJugglingSession({
      playerNumber: player.number,
      playerName: `${player.firstName} ${player.lastName}`.trim(),
      date,
      attempts: input.attempts,
      target: input.target,
      jugglingStyle: input.jugglingStyle,
      note: input.note.trim(),
      recordedBy: educator.username,
    })
    revalidateTag('google-sheet', { expire: 0 })
    logSecurityEvent({ event: 'player_challenge_saved', username: educator.username, ip: getClientIp(request), userAgent: getUserAgent(request), role: educator.role, detail: `player=${player.number} date=${date} best=${saved.sessionBest}` })
    return response({ ok: true, session: saved })
  } catch (error) {
    console.error('Erreur d’enregistrement du défi joueur:', error)
    return response({ error: 'Impossible d’enregistrer le défi dans le classeur.' }, 503)
  }
}
