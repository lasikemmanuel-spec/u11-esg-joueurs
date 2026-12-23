import { isSameOriginRequest } from '@/lib/educator-auth'
import {
  authorizeEducator,
  isSheetsRateLimited,
  jsonResponse,
  liveMatchAuditor,
  readJsonBody,
  resultResponse,
} from '@/lib/educator-api'
import { withSheetReadBatching } from '@/lib/google-sheets'
import {
  correctArchivedMatchDuration,
  readActiveLiveMatches,
  readLiveMatch,
  readLiveMatchHistory,
  saveCalendarLiveMatch,
} from '@/lib/live-match-actions'
import { isCalendarSlotColumn, isLiveSession, isRecord, isValidMatchDate } from '@/lib/live-match-validation'

export const runtime = 'nodejs'

const AUTH_ERROR_LOG = 'Erreur de vérification de session pour le match en direct:'
const SHEETS_LIMITED_READS = 'Google Sheets limite temporairement les lectures. Réessaie dans quelques instants.'

/** Le direct n'écrit dans le tableur que sur le site officiel, jamais dans une prévisualisation. */
function isProduction() {
  return process.env.VERCEL_ENV === 'production'
}

/** Erreur de lecture : journalisée, puis message de quota Google Sheets ou message générique. */
function readFailure(error: unknown, logMessage: string, fallback: string) {
  console.error(logMessage, error)
  return isSheetsRateLimited(error)
    ? jsonResponse({ error: SHEETS_LIMITED_READS }, 429)
    : jsonResponse({ error: fallback }, 500)
}

// Les onglets lus ensemble pendant une même requête partent en un seul appel Google Sheets :
// cette route est interrogée régulièrement par chaque éducateur pendant un match.
export function GET(request: Request) {
  return withSheetReadBatching(() => readLiveMatchRequest(request))
}

async function readLiveMatchRequest(request: Request) {
  const access = await authorizeEducator(request, AUTH_ERROR_LOG)
  if (access.response) return access.response
  const params = new URL(request.url).searchParams
  if (!isProduction()) {
    if (params.get('active') === '1') return jsonResponse({ matches: [] })
    return jsonResponse({ error: 'Le mode match en direct est désactivé dans cette prévisualisation.' }, 403)
  }

  if (params.get('history') === '1') {
    try {
      return jsonResponse({ history: await readLiveMatchHistory() })
    } catch (error) {
      return readFailure(error, 'Erreur de lecture de l’historique des feuilles de match:', 'Impossible de charger l’historique des feuilles de match.')
    }
  }

  if (params.get('active') === '1') {
    try {
      return jsonResponse({ matches: await readActiveLiveMatches() })
    } catch (error) {
      return readFailure(error, 'Erreur de lecture des matchs en direct en cours:', 'Impossible de charger les matchs en direct en cours.')
    }
  }

  const date = params.get('date') ?? ''
  const team = params.get('team')
  const slotColumn = Number(params.get('slotColumn'))
  if (!isValidMatchDate(date) || (team !== 'E1' && team !== 'E2') ||
    !Number.isSafeInteger(slotColumn) || !isCalendarSlotColumn(slotColumn)) {
    return jsonResponse({ error: 'Match invalide.' }, 400)
  }

  try {
    return jsonResponse(await readLiveMatch({ date, team, slotColumn }))
  } catch (error) {
    console.error('Erreur de lecture du match en direct:', error)
    const message = error instanceof Error ? error.message : ''
    return isSheetsRateLimited(error)
      ? jsonResponse({ error: 'Google Sheets est temporairement saturé. Patiente quelques instants, puis rouvre le direct.' }, 429)
      : jsonResponse({ error: message || 'Impossible de charger le match en direct.' }, 500)
  }
}

export async function POST(request: Request) {
  if (!isProduction()) {
    return jsonResponse({ error: 'Le mode match en direct est désactivé dans cette prévisualisation.' }, 403)
  }
  if (!isSameOriginRequest(request)) return jsonResponse({ error: 'Requête non autorisée.' }, 403)
  const access = await authorizeEducator(request, AUTH_ERROR_LOG)
  if (access.response) return access.response
  const read = await readJsonBody(request, 96_000, 'Les données du match sont trop volumineuses.')
  if (read.response) return read.response
  const { body } = read
  if (!isRecord(body) || !isLiveSession(body.session) ||
    (body.action !== 'save' && body.action !== 'finalize' && body.action !== 'reset')) {
    return jsonResponse({ error: 'Les données du match en direct sont invalides.' }, 400)
  }

  try {
    return resultResponse(await saveCalendarLiveMatch(body.action, body.session, liveMatchAuditor(request, access.educator), isLiveSession(body.base) ? body.base : undefined))
  } catch (error) {
    console.error('Erreur d’enregistrement du match en direct:', error)
    return jsonResponse({ error: error instanceof Error ? error.message : 'Impossible d’enregistrer le match en direct.' }, 500)
  }
}

/** Correction de la durée d'une feuille de match archivée. */
export async function PATCH(request: Request) {
  if (!isSameOriginRequest(request)) return jsonResponse({ error: 'Requête non autorisée.' }, 403)
  if (!isProduction()) return jsonResponse({ error: 'La saisie est désactivée dans cet aperçu.' }, 403)
  const access = await authorizeEducator(request, AUTH_ERROR_LOG)
  if (access.response) return access.response
  if (Number(request.headers.get('content-length') ?? 0) > 10_000) {
    return jsonResponse({ error: 'Les données envoyées sont trop volumineuses.' }, 413)
  }

  try {
    const body = await request.json() as unknown
    if (
      !isRecord(body) ||
      typeof body.id !== 'string' ||
      !body.id ||
      typeof body.durationMinutes !== 'number' ||
      !Number.isSafeInteger(body.durationMinutes) ||
      body.durationMinutes < 1 ||
      body.durationMinutes > 300
    ) {
      return jsonResponse({ error: 'Paramètres invalides. Fournis id (string) et durationMinutes (entier 1–300).' }, 400)
    }
    return resultResponse(await correctArchivedMatchDuration(body.id, body.durationMinutes, liveMatchAuditor(request, access.educator)))
  } catch (error) {
    console.error('Erreur de correction de durée du match archivé:', error)
    return jsonResponse({ error: error instanceof Error ? error.message : 'Impossible de corriger la durée du match.' }, 500)
  }
}
