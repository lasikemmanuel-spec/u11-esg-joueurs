import {
  isOfficialLineup,
  isTournamentLiveContext,
  type OfficialLineup,
} from '@/lib/live-match-console-helpers'
import { tournamentFormat } from '@/lib/live-match-controls'
import { DEFAULT_LIVE_MATCH_FORMAT, type LiveMatchFormat, type LiveMatchSession } from '@/lib/live-match-shared'
import type { MatchSheetEntry } from '@/lib/match-results'
import {
  getTournamentMaxSubstitutes,
  type TournamentLiveContext,
  type TournamentLiveTarget,
} from '@/lib/tournaments-shared'

/**
 * Résultat de la vérification avant le coup d'envoi. `tournamentContext` est absent
 * quand le serveur n'a pas répondu : le contexte déjà affiché reste alors en place.
 */
export type LineupVerification = { tournamentContext?: TournamentLiveContext | null } & (
  | { lineup: OfficialLineup; format: LiveMatchFormat }
  | { error: string }
)

type VerificationResponse = { error?: string; officialLineup?: unknown; tournamentContext?: unknown }

async function readJson(fetcher: typeof fetch, url: string) {
  const response = await fetcher(url, { cache: 'no-store' })
  return { ok: response.ok, result: await response.json() as VerificationResponse }
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'Impossible de vérifier la feuille officielle.'
}

/**
 * Match de tournoi : reprend la composition enregistrée sur le tournoi (sinon celle du direct)
 * et le format du tournoi, sauf si l'éducateur a choisi un format juste avant.
 */
async function verifyTournamentLineup(
  session: LiveMatchSession,
  target: TournamentLiveTarget,
  keepLocalFormat: boolean,
  fetcher: typeof fetch,
): Promise<LineupVerification> {
  const params = new URLSearchParams({ tournamentId: target.tournamentId, matchId: target.matchId })
  let response: { ok: boolean; result: VerificationResponse }
  try {
    response = await readJson(fetcher, `/api/educators/tournaments/live?${params}`)
  } catch (error) {
    return { error: errorMessage(error) }
  }
  if (!response.ok) return { error: response.result.error ?? 'Impossible de vérifier le match de tournoi.' }

  const tournamentContext = isTournamentLiveContext(response.result.tournamentContext) ? response.result.tournamentContext : null
  const lineup = isOfficialLineup(response.result.officialLineup)
    ? response.result.officialLineup
    : { starters: session.starters, substitutes: session.substitutes }
  if (lineup.starters.length === 0) {
    return { tournamentContext, error: 'Sélectionne au moins 1 titulaire avant de démarrer le direct.' }
  }
  if (tournamentContext && lineup.starters.length > tournamentContext.playersOnPitch) {
    return { tournamentContext, error: `Ce tournoi autorise ${tournamentContext.playersOnPitch} titulaires maximum sur le terrain.` }
  }
  const format = keepLocalFormat && session.format
    ? session.format
    : tournamentContext ? tournamentFormat(tournamentContext) : session.format ?? DEFAULT_LIVE_MATCH_FORMAT
  return { tournamentContext, lineup, format }
}

/**
 * Match du calendrier : la feuille officielle doit porter titulaires et remplaçants ;
 * si le match fait partie d'un tournoi, la feuille doit respecter son format.
 */
async function verifySheetLineup(
  session: LiveMatchSession,
  match: Pick<MatchSheetEntry, 'date' | 'team' | 'slotColumn'>,
  fetcher: typeof fetch,
): Promise<LineupVerification> {
  const params = new URLSearchParams({ date: match.date, team: match.team, slotColumn: String(match.slotColumn) })
  let response: { ok: boolean; result: VerificationResponse }
  try {
    response = await readJson(fetcher, `/api/educators/live-match?${params}`)
  } catch (error) {
    return { error: errorMessage(error) }
  }
  if (!response.ok) return { error: response.result.error ?? 'Impossible de vérifier la feuille officielle.' }
  if (!isOfficialLineup(response.result.officialLineup)) {
    return { error: 'Enregistre d’abord les titulaires et remplaçants sur la feuille officielle.' }
  }

  const lineup = response.result.officialLineup
  const tournamentContext = isTournamentLiveContext(response.result.tournamentContext) ? response.result.tournamentContext : null
  if (tournamentContext && lineup.starters.length !== tournamentContext.playersOnPitch) {
    return {
      tournamentContext,
      error: `Le tournoi se joue à ${tournamentContext.playersOnPitch} sur le terrain : corrige le nombre de titulaires sur la feuille avant de démarrer.`,
    }
  }
  const maxSubstitutes = tournamentContext ? getTournamentMaxSubstitutes(tournamentContext.surface) : null
  if (maxSubstitutes !== null && lineup.substitutes.length > maxSubstitutes) {
    return { tournamentContext, error: `Ce tournoi accepte ${maxSubstitutes} remplaçants maximum : corrige la feuille avant de démarrer.` }
  }
  const format = tournamentContext ? tournamentFormat(tournamentContext) : session.format ?? DEFAULT_LIVE_MATCH_FORMAT
  return { tournamentContext, lineup, format }
}

/** Vérifie auprès du serveur la composition et le format avant de démarrer le direct. */
export function verifyLiveMatchLineup({
  session,
  match,
  tournamentTarget,
  keepLocalFormat,
  fetcher = fetch,
}: {
  session: LiveMatchSession
  match: Pick<MatchSheetEntry, 'date' | 'team' | 'slotColumn'>
  tournamentTarget: TournamentLiveTarget | null
  /** L'éducateur a changé le format juste avant : on le garde pour un tournoi. */
  keepLocalFormat: boolean
  fetcher?: typeof fetch
}) {
  return tournamentTarget
    ? verifyTournamentLineup(session, tournamentTarget, keepLocalFormat, fetcher)
    : verifySheetLineup(session, match, fetcher)
}
