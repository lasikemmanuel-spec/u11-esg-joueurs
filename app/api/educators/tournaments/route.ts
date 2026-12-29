import { isSameOriginRequest } from '@/lib/educator-auth'
import { authorizeEducator, isSheetsRateLimited, jsonResponse, readJsonBody, SHEETS_BUSY_MESSAGE } from '@/lib/educator-api'
import {
  createTournamentFromRequest,
  deleteTournamentFromRequest,
  importAgendaTournament,
  loadTournamentDashboard,
  setTournamentFinished,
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

const ACTIONS: Record<string, (body: RequestBody) => Promise<TournamentActionResult>> = {
  importAgenda: importAgendaTournament,
  create: createTournamentFromRequest,
  update: updateTournamentFromRequest,
  updateConvocations: updateTournamentConvocations,
  delete: deleteTournamentFromRequest,
  setFinished: setTournamentFinished,
  addMatch: addMatchToTournament,
  updateMatch: updateTournamentMatchFromRequest,
  deleteMatch: deleteTournamentMatchFromRequest,
  addMatches: linkCalendarMatches,
}

/** Erreur inattendue : journalisée, puis renvoyée avec un message lisible. */
function failureResponse(error: unknown, logMessage: string, fallback: string) {
  console.error(logMessage, error)
  if (isSheetsRateLimited(error)) return jsonResponse({ error: SHEETS_BUSY_MESSAGE }, 429)
  return jsonResponse({ error: error instanceof Error ? error.message : fallback }, 500)
}

const AUTH_ERROR_LOG = 'Erreur de vérification de session pour les tournois:'

export async function GET(request: Request) {
  const access = await authorizeEducator(request, AUTH_ERROR_LOG)
  if (access.response) return access.response
  try {
    return jsonResponse(await loadTournamentDashboard())
  } catch (error) {
    return failureResponse(error, 'Erreur de lecture des tournois:', 'Impossible de charger les tournois.')
  }
}

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) return jsonResponse({ error: 'Requête non autorisée.' }, 403)
  const access = await authorizeEducator(request, AUTH_ERROR_LOG)
  if (access.response) return access.response
  const read = await readJsonBody(request, 32_000, 'Les données du tournoi sont trop volumineuses.')
  if (read.response) return read.response
  const { body } = read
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
