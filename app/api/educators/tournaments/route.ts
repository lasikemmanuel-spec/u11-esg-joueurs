import { NextResponse } from 'next/server'
import { getEducatorSession, hasEducatorAccess, isSameOriginRequest } from '@/lib/educator-auth'
import {
  createTournamentFromRequest,
  deleteTournamentFromRequest,
  importAgendaTournament,
  loadTournamentDashboard,
  updateTournamentConvocations,
  updateTournamentFromRequest,
  type TournamentActionResult,
} from '@/lib/tournament-actions'
import {
  addMatchToTournament,
  deleteTournamentMatchFromRequest,
  linkCalendarMatches,
  updateTournamentMatchFromRequest,
} from '@/lib/tournament-match-actions'
import { isRecord, TournamentInputError, type RequestBody } from '@/lib/tournament-request'

export const runtime = 'nodejs'

const SHEETS_RATE_LIMITED = 'Google Sheets est temporairement saturé. Réessaie dans quelques instants.'

const ACTIONS: Record<string, (body: RequestBody) => Promise<TournamentActionResult>> = {
  importAgenda: importAgendaTournament,
  create: createTournamentFromRequest,
  update: updateTournamentFromRequest,
  updateConvocations: updateTournamentConvocations,
  delete: deleteTournamentFromRequest,
  addMatch: addMatchToTournament,
  updateMatch: updateTournamentMatchFromRequest,
  deleteMatch: deleteTournamentMatchFromRequest,
  addMatches: linkCalendarMatches,
}

function jsonResponse(body: object, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { 'Cache-Control': 'no-store, private', Vary: 'Cookie' },
  })
}

function isRateLimited(error: unknown) {
  return error instanceof Error && error.message.includes('(429)')
}

/** Erreur inattendue : journalisée, puis renvoyée avec un message lisible. */
function failureResponse(error: unknown, logMessage: string, fallback: string) {
  console.error(logMessage, error)
  if (isRateLimited(error)) return jsonResponse({ error: SHEETS_RATE_LIMITED }, 429)
  return jsonResponse({ error: error instanceof Error ? error.message : fallback }, 500)
}

async function authorize(request: Request) {
  try {
    const educator = await getEducatorSession(request)
    if (!educator) return jsonResponse({ error: 'Connexion éducateur requise.' }, 401)
    if (!hasEducatorAccess(educator)) return jsonResponse({ error: 'Accès réservé aux éducateurs.' }, 403)
    return null
  } catch (error) {
    console.error('Erreur de vérification de session pour les tournois:', error)
    return isRateLimited(error)
      ? jsonResponse({ error: SHEETS_RATE_LIMITED }, 429)
      : jsonResponse({ error: 'La connexion éducateur n’est pas disponible.' }, 503)
  }
}

export async function GET(request: Request) {
  const denied = await authorize(request)
  if (denied) return denied
  try {
    return jsonResponse(await loadTournamentDashboard())
  } catch (error) {
    return failureResponse(error, 'Erreur de lecture des tournois:', 'Impossible de charger les tournois.')
  }
}

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) return jsonResponse({ error: 'Requête non autorisée.' }, 403)
  const denied = await authorize(request)
  if (denied) return denied
  if (Number(request.headers.get('content-length') ?? 0) > 32_000) {
    return jsonResponse({ error: 'Les données du tournoi sont trop volumineuses.' }, 413)
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return jsonResponse({ error: 'Requête invalide.' }, 400)
  }
  if (!isRecord(body)) return jsonResponse({ error: 'Requête invalide.' }, 400)

  const action = typeof body.action === 'string' && Object.hasOwn(ACTIONS, body.action) ? ACTIONS[body.action] : null
  if (!action) return jsonResponse({ error: 'Action de tournoi inconnue.' }, 400)

  try {
    const result = await action(body)
    return jsonResponse(result.body, result.status)
  } catch (error) {
    if (error instanceof TournamentInputError) return jsonResponse({ error: error.message }, error.status)
    return failureResponse(error, 'Erreur d’enregistrement du tournoi:', 'Impossible d’enregistrer le tournoi.')
  }
}
