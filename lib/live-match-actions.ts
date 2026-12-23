import { apiError, type ApiResult, type LiveMatchAudit } from '@/lib/educator-api'
import { calculateLiveMatchSummary, canRefreshLiveMatchLineup, getLiveElapsedSeconds, type LiveMatchHistoryEntry, type LiveMatchSession } from '@/lib/live-match-shared'
import {
  archiveLiveMatchHistory,
  finalizeLiveMatch,
  getSavedLiveMatch,
  getSavedLiveMatches,
  getSavedLiveMatchHistory,
  resetFinalizedLiveMatch,
  saveLiveMatchSession,
  updateLiveMatchHistoryEntry,
} from '@/lib/live-match-store'
import { FINALIZE_CONFLICT, hasRemoteChanges, mergeLiveSessions, withMatchLock } from '@/lib/live-match-merge'
import { buildLinkedTournamentContext } from '@/lib/live-match-tournament-context'
import {
  dateKey,
  getDurationCorrectionError,
  getFinalizeBlocker,
  getSaveBlocker,
  isKickoffSession,
  isLiveMatchHistoryEntry,
  isLiveSession,
  isResetLiveSession,
  isValidMatchDate,
  sameLineup,
  validateEventTimeline,
} from '@/lib/live-match-validation'
import { getMatchLineups } from '@/lib/match-lineups'
import { getMatchResults, type MatchSheetEntry } from '@/lib/match-results'
import { getRoster } from '@/lib/players'
import { getTournaments } from '@/lib/tournaments-store'
import { getTournamentMaxSubstitutes, tournamentMatchKey } from '@/lib/tournaments-shared'

type MatchRef = Pick<LiveMatchSession, 'date' | 'team' | 'slotColumn'>

function isSameMatch(left: MatchRef, right: MatchRef) {
  return left.date === right.date && left.team === right.team && left.slotColumn === right.slotColumn
}

/** Match du calendrier correspondant à la session ; erreur s'il a disparu ou a été annulé. */
async function findCalendarMatch(session: MatchRef) {
  if (!isValidMatchDate(session.date)) throw new Error('La date du match est invalide.')
  const results = await getMatchResults()
  const match = results.entries.find((entry) =>
    dateKey(entry.date) === session.date &&
    entry.team === session.team &&
    entry.slotColumn === session.slotColumn,
  )
  if (!match || match.resultLabel === 'Annulé') {
    throw new Error('Ce match n’est plus disponible dans le calendrier.')
  }
  return { results, match }
}

/** Session relue dans le tableur : elle doit être valide et concerner bien ce match. */
function assertSavedSession(session: LiveMatchSession | null, match: MatchRef) {
  if (session && (!isLiveSession(session) || !isSameMatch(session, match))) {
    throw new Error('Les données sauvegardées du match sont invalides.')
  }
}

async function findOfficialLineup(entries: MatchSheetEntry[], match: MatchRef, options?: { cacheForSeconds?: number }) {
  const lineups = await getMatchLineups(entries, options)
  return lineups.find((item) => isSameMatch(item, match))
}

/** Feuilles de match archivées, de la plus récente à la plus ancienne, avec leur bilan. */
export async function readLiveMatchHistory() {
  const savedHistory = await getSavedLiveMatchHistory({ cacheForSeconds: 0 })
  return savedHistory.map((entry) => {
    if (!isLiveMatchHistoryEntry(entry)) {
      throw new Error('Une feuille de match archivée est invalide.')
    }
    validateEventTimeline(entry.session)
    return { ...entry, summary: calculateLiveMatchSummary(entry.session) }
  }).sort((left, right) => Date.parse(right.archivedAt) - Date.parse(left.archivedAt))
}

/** Directs du calendrier lancés et pas encore validés, y compris ceux d'un jour précédent. */
export async function readActiveLiveMatches() {
  const [results, sessions] = await Promise.all([
    getMatchResults(),
    getSavedLiveMatches({ cacheForSeconds: 30 }),
  ])
  return sessions.flatMap((session) => {
    if (!isLiveSession(session)) throw new Error('Les données sauvegardées d’un match en direct sont invalides.')
    if (session.completed || session.phase === 'ready') return []
    validateEventTimeline(session)
    const match = results.entries.find((entry) =>
      entry.team === session.team &&
      entry.slotColumn === session.slotColumn &&
      dateKey(entry.date) === session.date &&
      entry.resultLabel !== 'Annulé',
    )
    return match ? [{ match: { ...match, date: session.date }, phase: session.phase }] : []
  })
}

/** Direct d'un match : session enregistrée, contexte du tournoi éventuel et feuille de match officielle. */
export async function readLiveMatch(match: MatchRef) {
  const { results } = await findCalendarMatch(match)
  const [lineups, tournaments, allSessions] = await Promise.all([
    getMatchLineups(results.entries, { cacheForSeconds: 0 }),
    getTournaments(),
    getSavedLiveMatches({ cacheForSeconds: 0 }),
  ])
  const officialLineup = lineups.find((item) => isSameMatch(item, match))
  const session = await getSavedLiveMatch(match, { cacheForSeconds: 5 })
  assertSavedSession(session, match)
  if (session) validateEventTimeline(session)
  return {
    session,
    tournamentContext: buildLinkedTournamentContext(tournaments, match, allSessions),
    officialLineup: officialLineup
      ? { starters: officialLineup.starters, substitutes: officialLineup.substitutes }
      : null,
  }
}

async function resetLiveMatch(session: LiveMatchSession, existing: LiveMatchSession | null, audit: LiveMatchAudit): Promise<ApiResult> {
  if (!existing) return apiError('Aucun direct sauvegardé à réinitialiser.', 409)
  if (!isResetLiveSession(session) || !sameLineup(existing, session)) {
    return apiError('La demande de réinitialisation est invalide.')
  }
  if (existing.completed) await resetFinalizedLiveMatch(session)
  else await saveLiveMatchSession(session)
  audit(`action=reset team=${session.team} date=${session.date}`)
  return { body: { ok: true, session } }
}

/**
 * Composition du direct : au premier enregistrement, celle de la feuille de match ;
 * ensuite, elle ne change qu'au coup d'envoi d'un direct vierge ou pour corriger un direct lancé,
 * et doit alors correspondre à la feuille de match enregistrée.
 */
async function checkLineup(session: LiveMatchSession, existing: LiveMatchSession | null, entries: MatchSheetEntry[], merged: boolean): Promise<ApiResult | null> {
  if (!existing) {
    const lineup = await findOfficialLineup(entries, session)
    if (!lineup || !sameLineup(lineup, session)) {
      return apiError('Enregistre d’abord la feuille de match avec les titulaires et remplaçants.', 409)
    }
    return null
  }
  if (!sameLineup(existing, session)) {
    const isStartedLineupCorrection = !canRefreshLiveMatchLineup(existing)
    if (!isStartedLineupCorrection && !isKickoffSession(session)) {
      return apiError('La composition du match ne peut pas être modifiée de cette manière.', 409)
    }
    const lineup = await findOfficialLineup(entries, session, { cacheForSeconds: 0 })
    if (!lineup || !sameLineup(lineup, session)) {
      return apiError('La composition corrigée doit correspondre à la feuille de match enregistrée.', 409)
    }
  }
  // Après une fusion, un chronomètre arrêté plus tôt est voulu (pause envoyée en retard).
  if (!merged && getLiveElapsedSeconds(session) + 2 < getLiveElapsedSeconds(existing)) {
    return apiError('Le chronomètre ne peut pas reculer.', 409)
  }
  return null
}

/** Au coup d'envoi d'un match de tournoi, le nombre de titulaires et de remplaçants est imposé. */
async function checkTournamentKickoff(session: LiveMatchSession): Promise<ApiResult | null> {
  if (!isKickoffSession(session)) return null
  const tournaments = await getTournaments()
  const tournament = tournaments.find((item) => item.matches.some((linkedMatch) =>
    tournamentMatchKey(linkedMatch) === tournamentMatchKey(session),
  ))
  if (!tournament) return null
  const maxSubstitutes = getTournamentMaxSubstitutes(tournament.surface)
  if (session.starters.length !== tournament.playersOnPitch || session.substitutes.length > maxSubstitutes) {
    return apiError(`Ce tournoi exige ${tournament.playersOnPitch} titulaires et accepte ${maxSubstitutes} remplaçants maximum.`)
  }
  return null
}

/** Sauvegarde, validation ou réinitialisation du direct d'un match du calendrier. */
export function saveCalendarLiveMatch(
  action: 'save' | 'finalize' | 'reset',
  session: LiveMatchSession,
  audit: LiveMatchAudit,
  base?: LiveMatchSession,
): Promise<ApiResult> {
  return withMatchLock(`${session.date}-${session.team}-${session.slotColumn}`, () => saveMatch(action, session, audit, base))
}

async function saveMatch(
  action: 'save' | 'finalize' | 'reset',
  sent: LiveMatchSession,
  audit: LiveMatchAudit,
  base: LiveMatchSession | undefined,
): Promise<ApiResult> {
  let session = sent
  const { match, results } = await findCalendarMatch(session)
  const existing = await getSavedLiveMatch(match)
  assertSavedSession(existing, session)
  if (action === 'reset') return resetLiveMatch(session, existing, audit)

  if (existing && existing.completed) {
    return apiError('Ce match a déjà été validé dans la feuille.', 409)
  }
  if (!existing && (match.resultLabel || match.goalsFor !== null || match.goalsAgainst !== null)) {
    return apiError('Un résultat existe déjà pour ce match. Le direct ne peut démarrer que sur un match à jouer.', 409)
  }

  const merged = Boolean(existing && base && isSameMatch(base, session))
  if (existing && base && merged) {
    try {
      session = mergeLiveSessions(base, sent, existing)
    } catch (error) {
      return apiError(error instanceof Error ? error.message : 'Saisies incompatibles.', 409)
    }
  }

  const roster = await getRoster()
  const rosterNumbers = new Set(roster.players.map((player) => player.number))
  if ([...session.starters, ...session.substitutes].some((number) => !rosterNumbers.has(number))) {
    return apiError('La composition contient un joueur absent de l’effectif.')
  }

  const refusal = await checkTournamentKickoff(session) ?? await checkLineup(session, existing, results.entries, merged)
  if (refusal) return refusal

  validateEventTimeline(session)

  if (action === 'save') {
    const blocker = getSaveBlocker(session)
    if (blocker) return apiError(blocker)
    await saveLiveMatchSession(session)
    audit(`action=save team=${session.team} date=${session.date} phase=${session.phase}`)
    return { body: { ok: true, session } }
  }

  // Le récapitulatif validé doit montrer les saisies de tout le monde.
  if (merged && hasRemoteChanges(sent, session)) {
    await saveLiveMatchSession(session)
    return { body: { error: FINALIZE_CONFLICT, session }, status: 409 }
  }

  const blocker = getFinalizeBlocker(session)
  if (blocker) return apiError(blocker)
  const summary = calculateLiveMatchSummary(session)
  await finalizeLiveMatch(session, summary)
  const completedSession = { ...session, completed: true }
  await archiveLiveMatchHistory(completedSession, {
    opponent: match.opponent,
    competition: match.competition,
    homeAway: match.homeAway,
    kickoffTime: match.kickoffTime,
  })
  await saveLiveMatchSession(completedSession)
  audit(`action=finalize team=${session.team} date=${session.date}`)
  return { body: { ok: true, session: completedSession, summary } }
}

/** Corrige la durée d'une feuille de match archivée (le bilan est recalculé). */
export async function correctArchivedMatchDuration(id: string, durationMinutes: number, audit: LiveMatchAudit): Promise<ApiResult> {
  const historyItems = await getSavedLiveMatchHistory({ cacheForSeconds: 0 })
  const entry = historyItems.find((item) => item.id === id)
  if (!entry) return apiError('Feuille archivée introuvable.', 404)

  const durationError = getDurationCorrectionError(entry.session, durationMinutes)
  if (durationError) return apiError(durationError)

  const correctedSession: LiveMatchSession = {
    ...entry.session,
    elapsedSeconds: durationMinutes * 60,
    runningSince: null,
  }
  const summary = calculateLiveMatchSummary(correctedSession)
  const correctedEntry: LiveMatchHistoryEntry = { ...entry, session: correctedSession }
  await updateLiveMatchHistoryEntry(correctedEntry)
  audit(`action=correct_duration id=${id} durationMinutes=${durationMinutes}`)
  return { body: { ok: true, entry: correctedEntry, summary } }
}
