import { NextResponse } from 'next/server'
import { getEducatorSession, hasEducatorAccess } from '@/lib/educator-auth'
import { getClientIp, getUserAgent, logSecurityEvent } from '@/lib/security-logger'

export const SHEETS_BUSY_MESSAGE = 'Google Sheets est temporairement saturé. Réessaie dans quelques instants.'

/** Réponse d'une action : corps JSON et code HTTP (200 par défaut). */
export type ApiResult = { body: object; status?: number }

export function apiError(error: string, status = 400): ApiResult {
  return { body: { error }, status }
}

/** Réponse JSON privée, jamais mise en cache. */
export function jsonResponse(body: object, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { 'Cache-Control': 'no-store, private', Vary: 'Cookie' },
  })
}

export function resultResponse(result: ApiResult) {
  return jsonResponse(result.body, result.status)
}

/** Google Sheets a refusé la requête faute de quota (erreur 429). */
export function isSheetsRateLimited(error: unknown) {
  return error instanceof Error && error.message.includes('(429)')
}

type Educator = NonNullable<Awaited<ReturnType<typeof getEducatorSession>>>

/** Vérifie qu'un éducateur ou un administrateur est connecté ; sinon, la réponse d'erreur à renvoyer. */
export async function authorizeEducator(
  request: Request,
  logMessage: string,
): Promise<{ response: NextResponse; educator?: undefined } | { response: null; educator: Educator }> {
  try {
    const educator = await getEducatorSession(request)
    if (!educator) return { response: jsonResponse({ error: 'Connexion éducateur requise.' }, 401) }
    if (!hasEducatorAccess(educator)) {
      return { response: jsonResponse({ error: 'Accès réservé aux éducateurs.' }, 403) }
    }
    return { response: null, educator }
  } catch (error) {
    console.error(logMessage, error)
    return {
      response: isSheetsRateLimited(error)
        ? jsonResponse({ error: SHEETS_BUSY_MESSAGE }, 429)
        : jsonResponse({ error: 'La connexion éducateur n’est pas disponible.' }, 503),
    }
  }
}

/** Journalise une modification d'un match en direct, avec l'auteur et sa connexion. */
export function liveMatchAuditor(request: Request, educator: Educator) {
  return (detail: string) => logSecurityEvent({
    event: 'live_match_modified',
    username: educator.username,
    ip: getClientIp(request),
    userAgent: getUserAgent(request),
    role: educator.role,
    detail,
  })
}

export type LiveMatchAudit = ReturnType<typeof liveMatchAuditor>

/** Lit le corps JSON, en refusant les envois trop volumineux. */
export async function readJsonBody(request: Request, maxBytes: number, tooLargeMessage: string) {
  if (Number(request.headers.get('content-length') ?? 0) > maxBytes) {
    return { response: jsonResponse({ error: tooLargeMessage }, 413) }
  }
  try {
    return { response: null, body: await request.json() as unknown }
  } catch {
    return { response: jsonResponse({ error: 'Requête invalide.' }, 400) }
  }
}
