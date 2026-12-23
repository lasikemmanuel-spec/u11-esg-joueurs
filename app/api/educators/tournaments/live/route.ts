import { isSameOriginRequest } from '@/lib/educator-auth'
import {
  authorizeEducator,
  isSheetsRateLimited,
  jsonResponse,
  liveMatchAuditor,
  readJsonBody,
  resultResponse,
  SHEETS_BUSY_MESSAGE,
} from '@/lib/educator-api'
import { isRecord, isTournamentLiveSession } from '@/lib/live-match-validation'
import {
  readActiveTournamentLiveMatches,
  readTournamentLiveMatch,
  saveTournamentLiveMatch,
  setTournamentMatchLineup,
} from '@/lib/tournament-live-actions'

export const runtime = 'nodejs'

const AUTH_ERROR_LOG = 'Erreur de vérification de session pour le direct tournoi:'

/** Erreur inattendue : journalisée, puis message de quota Google Sheets ou message de l'erreur. */
function failureResponse(error: unknown, logMessage: string, fallback: string) {
  console.error(logMessage, error)
  if (isSheetsRateLimited(error)) return jsonResponse({ error: SHEETS_BUSY_MESSAGE }, 429)
  return jsonResponse({ error: (error instanceof Error && error.message) || fallback }, 500)
}

export async function GET(request: Request) {
  const access = await authorizeEducator(request, AUTH_ERROR_LOG)
  if (access.response) return access.response
  const params = new URL(request.url).searchParams

  try {
    if (params.get('active') === '1') {
      return jsonResponse({ matches: await readActiveTournamentLiveMatches() })
    }
    const tournamentId = params.get('tournamentId') ?? ''
    const matchId = params.get('matchId') ?? ''
    if (!tournamentId || !matchId) {
      return jsonResponse({ error: 'Identifiants de match de tournoi manquants.' }, 400)
    }
    return resultResponse(await readTournamentLiveMatch({ tournamentId, matchId }))
  } catch (error) {
    return failureResponse(error, 'Erreur de lecture du direct tournoi:', 'Impossible de charger le match de tournoi en direct.')
  }
}

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) return jsonResponse({ error: 'Requête non autorisée.' }, 403)
  const access = await authorizeEducator(request, AUTH_ERROR_LOG)
  if (access.response) return access.response
  const read = await readJsonBody(request, 128_000, 'Les données du match sont trop volumineuses.')
  if (read.response) return read.response
  const { body } = read
  if (!isRecord(body) || typeof body.tournamentId !== 'string' || typeof body.matchId !== 'string') {
    return jsonResponse({ error: 'Identifiant du match de tournoi manquant.' }, 400)
  }

  const id = { tournamentId: body.tournamentId, matchId: body.matchId }
  const action = String(body.action ?? '')
  try {
    if (action === 'setLineup') {
      return resultResponse(await setTournamentMatchLineup(id, body.starters, body.substitutes))
    }
    if ((action !== 'save' && action !== 'finalize' && action !== 'reset') || !isTournamentLiveSession(body.session)) {
      return jsonResponse({ error: 'Les données du match en direct sont invalides.' }, 400)
    }
    return resultResponse(await saveTournamentLiveMatch(action, id, body.session, liveMatchAuditor(request, access.educator), isTournamentLiveSession(body.base) ? body.base : undefined))
  } catch (error) {
    return failureResponse(error, 'Erreur d’enregistrement du direct tournoi:', 'Impossible d’enregistrer le direct du tournoi.')
  }
}
