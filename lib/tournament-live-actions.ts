import { apiError, type ApiResult, type LiveMatchAudit } from '@/lib/educator-api'
import { calculateLiveMatchSummary, getLiveElapsedSeconds, getLiveShootoutScore, type LiveMatchSession } from '@/lib/live-match-shared'
import { buildTournamentLiveContext, listActiveTournamentLiveMatches } from '@/lib/live-match-tournament-context'
import {
  getFinalizeBlocker,
  getSaveBlocker,
  isResetLiveSession,
  validateEventTimeline,
} from '@/lib/live-match-validation'
import { FINALIZE_CONFLICT, hasRemoteChanges, mergeLiveSessions, withMatchLock } from '@/lib/live-match-merge'
import { getRoster } from '@/lib/players'
import { getTournaments, updateTournamentMatch } from '@/lib/tournaments-store'
import { normalizePlayerNumberList, type TournamentMatch, type TournamentWithMatches } from '@/lib/tournaments-shared'

export type TournamentMatchId = { tournamentId: string; matchId: string }

/** Match saisi directement dans le tournoi (les anciens matchs du calendrier ont leur propre direct). */
function findTournamentMatch(tournaments: TournamentWithMatches[], { tournamentId, matchId }: TournamentMatchId) {
  const tournament = tournaments.find((item) => item.id === tournamentId)
  const match = tournament?.matches.find((item) => item.id === matchId && item.slotColumn === 0)
  return tournament && match ? { tournament, match } : null
}

/** Numéros acceptés dans une compo : l'effectif et les joueurs ajoutés au tournoi. */
async function getPlayerNumbers(tournamentId: string) {
  const [roster, tournaments] = await Promise.all([getRoster(), getTournaments()])
  const guests = tournaments.find((item) => item.id === tournamentId)?.guests ?? []
  return new Set([...roster.players, ...guests].map((player) => player.number))
}

export async function readActiveTournamentLiveMatches() {
  return listActiveTournamentLiveMatches(await getTournaments())
}

/** Direct d'un match de tournoi : session, contexte du tournoi, composition prévue et match. */
export async function readTournamentLiveMatch(id: TournamentMatchId): Promise<ApiResult> {
  const found = findTournamentMatch(await getTournaments(), id)
  if (!found) return apiError('Match de tournoi introuvable.', 404)
  const { tournament, match } = found
  if (match.liveSession) validateEventTimeline(match.liveSession)
  return {
    body: {
      session: match.liveSession,
      tournamentContext: buildTournamentLiveContext(tournament, match),
      officialLineup: { starters: match.starters, substitutes: match.substitutes },
      match,
    },
  }
}

/** Composition prévue avant le direct ; elle est reportée sur un direct préparé mais pas lancé. */
export async function setTournamentMatchLineup(id: TournamentMatchId, startersValue: unknown, substitutesValue: unknown): Promise<ApiResult> {
  const rosterNumbers = await getPlayerNumbers(id.tournamentId)
  const starters = normalizePlayerNumberList(startersValue)
  const substitutes = normalizePlayerNumberList(substitutesValue)
  if (starters.length === 0 || [...starters, ...substitutes].some((number) => !rosterNumbers.has(number))) {
    return apiError('Sélectionne au moins 1 titulaire issu de l’effectif.')
  }
  if (new Set([...starters, ...substitutes]).size !== starters.length + substitutes.length) {
    return apiError('Un joueur ne peut pas être à la fois titulaire et remplaçant.')
  }

  const updated = await updateTournamentMatch(id.tournamentId, id.matchId, (current, tournament) => {
    if (starters.length > tournament.playersOnPitch) {
      throw new Error(`Ce tournoi autorise au maximum ${tournament.playersOnPitch} titulaires sur le terrain.`)
    }
    if (current.liveSession && current.liveSession.phase !== 'ready') {
      throw new Error('Le direct a déjà démarré : modifie la composition depuis la console en direct.')
    }
    return {
      ...current,
      starters,
      substitutes,
      liveSession: current.liveSession ? { ...current.liveSession, starters, substitutes } : null,
    }
  })
  return { body: { ok: true, match: updated } }
}

/** Format du direct reporté sur le match (sinon celui du match est gardé). */
function withLiveFormat(current: TournamentMatch, session: LiveMatchSession) {
  return {
    periods: session.format?.periods ?? current.periods,
    minutesPerPeriod: session.format?.minutesPerPeriod ?? current.minutesPerPeriod,
  }
}

/** Sauvegarde, validation ou réinitialisation du direct d'un match de tournoi. */
export function saveTournamentLiveMatch(
  action: 'save' | 'finalize' | 'reset',
  id: TournamentMatchId,
  sentSession: LiveMatchSession,
  audit: LiveMatchAudit,
  base?: LiveMatchSession,
): Promise<ApiResult> {
  return withMatchLock(`tournament-${id.matchId}`, () => saveMatch(action, id, sentSession, audit, base))
}

async function saveMatch(
  action: 'save' | 'finalize' | 'reset',
  id: TournamentMatchId,
  sentSession: LiveMatchSession,
  audit: LiveMatchAudit,
  base: LiveMatchSession | undefined,
): Promise<ApiResult> {
  const { tournamentId, matchId } = id
  const rosterNumbers = await getPlayerNumbers(tournamentId)
  let session: LiveMatchSession = { ...sentSession, tournamentId, tournamentMatchId: matchId, slotColumn: 0 }
  if ([...session.starters, ...session.substitutes].some((number) => !rosterNumbers.has(number))) {
    return apiError('La composition contient un joueur absent de l’effectif.')
  }

  const found = findTournamentMatch(await getTournaments(), id)
  if (!found) return apiError('Match de tournoi introuvable.', 404)
  const { tournament, match: currentMatch } = found
  if (session.starters.length > tournament.playersOnPitch) {
    return apiError(`Ce tournoi autorise au maximum ${tournament.playersOnPitch} titulaires sur le terrain.`)
  }

  if (action === 'reset') {
    if (!isResetLiveSession(session)) return apiError('La demande de réinitialisation est invalide.')
    const updated = await updateTournamentMatch(tournamentId, matchId, (current) => ({
      ...current,
      goalsFor: null,
      goalsAgainst: null,
      shootout: null,
      players: [],
      playedPlayers: [],
      elapsedSeconds: 0,
      mode: 'pending',
      starters: session.starters,
      substitutes: session.substitutes,
      liveSession: session,
    }))
    audit(`action=tournament_reset tournament=${tournamentId} match=${matchId}`)
    return { body: { ok: true, session, match: updated } }
  }

  if (currentMatch.liveSession?.completed) return apiError('Ce match de tournoi a déjà été validé.', 409)
  const existing = currentMatch.liveSession
  const sent = session
  const merged = Boolean(existing && base)
  if (existing && base) {
    try {
      session = { ...mergeLiveSessions(base, sent, existing), tournamentId, tournamentMatchId: matchId, slotColumn: 0 }
    } catch (error) {
      return apiError(error instanceof Error ? error.message : 'Saisies incompatibles.', 409)
    }
  }
  if (!merged && currentMatch.liveSession && getLiveElapsedSeconds(session) + 2 < getLiveElapsedSeconds(currentMatch.liveSession)) {
    return apiError('Le chronomètre ne peut pas reculer.', 409)
  }

  validateEventTimeline(session)

  if (action === 'save') {
    const blocker = getSaveBlocker(session)
    if (blocker) return apiError(blocker)
    const updated = await updateTournamentMatch(tournamentId, matchId, (current) => ({
      ...current,
      ...withLiveFormat(current, session),
      starters: session.starters,
      substitutes: session.substitutes,
      elapsedSeconds: getLiveElapsedSeconds(session),
      mode: session.phase === 'ready' ? current.mode : 'live',
      liveSession: session,
    }))
    return { body: { ok: true, session, match: updated } }
  }

  // Le récapitulatif validé doit montrer les saisies de tout le monde.
  if (merged && hasRemoteChanges(sent, session)) {
    await updateTournamentMatch(tournamentId, matchId, (current) => ({ ...current, liveSession: session }))
    return { body: { error: FINALIZE_CONFLICT, session }, status: 409 }
  }

  const blocker = getFinalizeBlocker(session)
  if (blocker) return apiError(blocker)
  const summary = calculateLiveMatchSummary(session)
  const completedSession: LiveMatchSession = { ...session, completed: true }
  const updated = await updateTournamentMatch(tournamentId, matchId, (current) => ({
    ...current,
    ...withLiveFormat(current, session),
    goalsFor: summary.goalsFor,
    goalsAgainst: summary.goalsAgainst,
    // Les tirs au but ne comptent qu'après un match nul.
    ...(completedSession.shootout?.length && summary.goalsFor === summary.goalsAgainst
      ? { shootout: getLiveShootoutScore(completedSession) }
      : {}),
    starters: completedSession.starters,
    substitutes: completedSession.substitutes,
    playedPlayers: [...completedSession.starters, ...completedSession.substitutes],
    players: summary.players,
    elapsedSeconds: summary.elapsedSeconds,
    mode: 'live',
    liveSession: completedSession,
  }))
  audit(`action=tournament_finalize tournament=${tournamentId} match=${matchId}`)
  return { body: { ok: true, session: completedSession, summary, match: updated } }
}
