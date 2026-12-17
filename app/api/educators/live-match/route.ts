import { NextResponse } from 'next/server'
import { getEducatorSession, hasEducatorAccess, isSameOriginRequest } from '@/lib/educator-auth'
import { getMatchResults } from '@/lib/match-results'
import { withSheetReadBatching } from '@/lib/google-sheets'
import { getRoster } from '@/lib/players'
import { getMatchLineups } from '@/lib/match-lineups'
import { getTournaments } from '@/lib/tournaments-store'
import {
  canRefreshLiveMatchLineup,
  calculateLiveMatchSummary,
  DEFAULT_LIVE_MATCH_FORMAT,
  getLiveElapsedSeconds,
  getLiveMinute,
  isLiveMatchFormat,
  type LiveMatchEvent,
  type LiveMatchHistoryEntry,
  type LiveMatchSession,
} from '@/lib/live-match-shared'
import {
  archiveLiveMatchHistory,
  finalizeLiveMatch,
  getSavedLiveMatchHistory,
  getSavedLiveMatches,
  getSavedLiveMatch,
  resetFinalizedLiveMatch,
  saveLiveMatchSession,
  updateLiveMatchHistoryEntry,
} from '@/lib/live-match-store'
import { MATCH_SEASON_END, MATCH_SEASON_START } from '@/lib/match-season'
import { getClientIp, getUserAgent, logSecurityEvent } from '@/lib/security-logger'
import { getTournamentMaxSubstitutes, tournamentMatchKey, type TournamentPlayerTotal } from '@/lib/tournaments-shared'

export const runtime = 'nodejs'

function jsonResponse(body: object, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { 'Cache-Control': 'no-store, private', Vary: 'Cookie' },
  })
}

async function authorize(request: Request) {
  try {
    const educator = await getEducatorSession(request)
    if (!educator) return { response: jsonResponse({ error: 'Connexion éducateur requise.' }, 401) }
    if (!hasEducatorAccess(educator)) {
      return { response: jsonResponse({ error: 'Accès réservé aux éducateurs.' }, 403) }
    }
    return { response: null, educator }
  } catch (error) {
    console.error('Erreur de vérification de session pour le match en direct:', error)
    const rateLimited = error instanceof Error && error.message.includes('(429)')
    return {
      response: jsonResponse({
        error: rateLimited
          ? 'Google Sheets est temporairement saturé. Réessaie dans quelques instants.'
          : 'La connexion éducateur n’est pas disponible.',
      }, rateLimited ? 429 : 503),
    }
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isPlayerNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0
}

function isLiveEvent(value: unknown): value is LiveMatchEvent {
  if (!isRecord(value) || typeof value.id !== 'string' || value.id.length > 80) return false
  if (!Number.isSafeInteger(value.minute) || (value.minute as number) < 1) return false
  if (value.kind === 'goal') {
    return (value.side === 'for' || value.side === 'against') &&
      (value.scorerNumber === undefined || isPlayerNumber(value.scorerNumber)) &&
      (value.assistNumber === undefined || isPlayerNumber(value.assistNumber)) &&
      (value.side !== 'against' || (value.scorerNumber === undefined && value.assistNumber === undefined))
  }
  return value.kind === 'substitution' &&
    isPlayerNumber(value.playerOut) &&
    isPlayerNumber(value.playerIn) &&
    value.playerOut !== value.playerIn
}

function isLiveSession(value: unknown): value is LiveMatchSession {
  if (!isRecord(value)) return false
  const format = value.format === undefined
    ? undefined
    : isLiveMatchFormat(value.format) ? value.format : null
  if (format === null) return false
  const resolvedFormat = format ?? DEFAULT_LIVE_MATCH_FORMAT
  const validPhase = [
    'ready',
    'firstHalf',
    'halftime',
    'secondHalf',
    'secondHalftime',
    'thirdPeriod',
    'finished',
  ].includes(String(value.phase))
  if (
    (value.phase === 'secondHalftime' || value.phase === 'thirdPeriod') &&
    resolvedFormat.periods !== 3
  ) return false
  const players = [...(Array.isArray(value.starters) ? value.starters : []), ...(Array.isArray(value.substitutes) ? value.substitutes : [])]
  return typeof value.date === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(value.date) &&
    (value.team === 'E1' || value.team === 'E2') &&
    typeof value.slotColumn === 'number' &&
    Number.isSafeInteger(value.slotColumn) &&
    value.slotColumn >= 2 &&
    (value.slotColumn - 2) % 4 === 0 &&
    validPhase &&
    typeof value.elapsedSeconds === 'number' &&
    Number.isSafeInteger(value.elapsedSeconds) &&
    value.elapsedSeconds >= 0 &&
    (value.runningSince === null || (
      typeof value.runningSince === 'string' && Number.isFinite(Date.parse(value.runningSince))
    )) &&
    (value.startedAt === undefined || (
      typeof value.startedAt === 'string' && Number.isFinite(Date.parse(value.startedAt))
    )) &&
    (value.historyStartedAt === undefined || (
      typeof value.historyStartedAt === 'string' && Number.isFinite(Date.parse(value.historyStartedAt))
    )) &&
    Array.isArray(value.starters) &&
    value.starters.length > 0 &&
    value.starters.length <= 8 &&
    value.starters.every(isPlayerNumber) &&
    Array.isArray(value.substitutes) &&
    value.substitutes.length <= 40 &&
    value.substitutes.every(isPlayerNumber) &&
    new Set(players).size === players.length &&
    players.length <= 48 &&
    Array.isArray(value.events) &&
    value.events.length <= 200 &&
    value.events.every(isLiveEvent) &&
    new Set(value.events.map((event) => (event as LiveMatchEvent).id)).size === value.events.length &&
    typeof value.completed === 'boolean' &&
    (!value.completed || value.phase === 'finished')
}

function isLiveMatchHistoryEntry(value: unknown): value is LiveMatchHistoryEntry {
  if (!isRecord(value) || typeof value.id !== 'string' ||
    typeof value.archivedAt !== 'string' || !Number.isFinite(Date.parse(value.archivedAt)) ||
    !isRecord(value.match) || !isLiveSession(value.session)) return false
  const { session, match } = value
  return session.completed &&
    typeof session.historyStartedAt === 'string' &&
    Number.isFinite(Date.parse(session.historyStartedAt)) &&
    value.id === `${session.date}-${session.team}-${session.slotColumn}-${session.historyStartedAt}` &&
    typeof match.opponent === 'string' &&
    typeof match.competition === 'string' &&
    typeof match.homeAway === 'string' &&
    typeof match.kickoffTime === 'string'
}

function isValidMatchDate(value: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) &&
    new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value &&
    value >= MATCH_SEASON_START &&
    value <= MATCH_SEASON_END
}

function dateKey(value: string) {
  const iso = value.trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/)
  if (iso) return `${iso[1]}-${iso[2].padStart(2, '0')}-${iso[3].padStart(2, '0')}`
  const dayFirst = value.trim().match(/^(\d{1,2})[/. -](\d{1,2})[/. -](\d{4})$/)
  if (dayFirst) return `${dayFirst[3]}-${dayFirst[2].padStart(2, '0')}-${dayFirst[1].padStart(2, '0')}`
  return ''
}

function sameNumberSet(left: number[], right: number[]) {
  const sortedLeft = [...left].sort((a, b) => a - b)
  const sortedRight = [...right].sort((a, b) => a - b)
  return sortedLeft.length === sortedRight.length &&
    sortedLeft.every((number, index) => number === sortedRight[index])
}

async function findMatch(session: Pick<LiveMatchSession, 'date' | 'team' | 'slotColumn'>) {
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

function validateEventTimeline(session: LiveMatchSession) {
  const currentMinute = getLiveMinute(session)
  let previousMinute = 0
  for (const event of session.events) {
    if (event.minute < previousMinute || event.minute > currentMinute) {
      throw new Error('Les actions doivent être saisies dans l’ordre et ne pas dépasser le chronomètre.')
    }
    previousMinute = event.minute
  }
  calculateLiveMatchSummary(session)
}

// Les onglets lus ensemble pendant une même requête partent en un seul appel Google Sheets :
// cette route est interrogée régulièrement par chaque éducateur pendant un match.
export function GET(request: Request) {
  return withSheetReadBatching(() => readLiveMatch(request))
}

async function readLiveMatch(request: Request) {
  const access = await authorize(request)
  if (access.response) return access.response
  const params = new URL(request.url).searchParams
  if (process.env.VERCEL_ENV !== 'production') {
    if (params.get('active') === '1') return jsonResponse({ matches: [] })
    return jsonResponse({ error: 'Le mode match en direct est désactivé dans cette prévisualisation.' }, 403)
  }

  if (params.get('history') === '1') {
    try {
      const savedHistory = await getSavedLiveMatchHistory({ cacheForSeconds: 0 })
      const history = savedHistory.map((entry) => {
        if (!isLiveMatchHistoryEntry(entry)) {
          throw new Error('Une feuille de match archivée est invalide.')
        }
        validateEventTimeline(entry.session)
        return { ...entry, summary: calculateLiveMatchSummary(entry.session) }
      }).sort((left, right) => Date.parse(right.archivedAt) - Date.parse(left.archivedAt))
      return jsonResponse({ history })
    } catch (error) {
      console.error('Erreur de lecture de l’historique des feuilles de match:', error)
      const rateLimited = error instanceof Error && error.message.includes('(429)')
      return jsonResponse({
        error: rateLimited
          ? 'Google Sheets limite temporairement les lectures. Réessaie dans quelques instants.'
          : 'Impossible de charger l’historique des feuilles de match.',
      }, rateLimited ? 429 : 500)
    }
  }

  if (params.get('active') === '1') {
    try {
      const [results, sessions] = await Promise.all([
        getMatchResults(),
        getSavedLiveMatches({ cacheForSeconds: 30 }),
      ])
      const matches = sessions.flatMap((session) => {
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
      return jsonResponse({ matches })
    } catch (error) {
      console.error('Erreur de lecture des matchs en direct en cours:', error)
      const rateLimited = error instanceof Error && error.message.includes('(429)')
      return jsonResponse({
        error: rateLimited
          ? 'Google Sheets limite temporairement les lectures. Réessaie dans quelques instants.'
          : 'Impossible de charger les matchs en direct en cours.',
      }, rateLimited ? 429 : 500)
    }
  }

  const date = params.get('date') ?? ''
  const teamParam = params.get('team')
  const slotColumn = Number(params.get('slotColumn'))
  if (!isValidMatchDate(date) || (teamParam !== 'E1' && teamParam !== 'E2') ||
    !Number.isSafeInteger(slotColumn) || slotColumn < 2 || (slotColumn - 2) % 4 !== 0) {
    return jsonResponse({ error: 'Match invalide.' }, 400)
  }
  const team = teamParam

  try {
    const { results } = await findMatch({ date, team, slotColumn })
    const [lineups, tournaments, allSessions] = await Promise.all([
      getMatchLineups(results.entries, { cacheForSeconds: 0 }),
      getTournaments(),
      getSavedLiveMatches({ cacheForSeconds: 0 }),
    ])
    const officialLineup = lineups.find((item) =>
      item.date === date && item.team === team && item.slotColumn === slotColumn,
    )
    const session = await getSavedLiveMatch({ date, team, slotColumn }, { cacheForSeconds: 5 })
    if (session && (!isLiveSession(session) || session.date !== date || session.team !== team || session.slotColumn !== slotColumn)) {
      throw new Error('Les données sauvegardées du match sont invalides.')
    }
    if (session) validateEventTimeline(session)
    const matchKey = tournamentMatchKey({ date, team, slotColumn })
    const tournament = tournaments.find((item) => item.matches.some((match) => tournamentMatchKey(match) === matchKey))
    let tournamentContext: null | {
      id: string
      name: string
      surface: 'indoor' | 'outdoor'
      playersOnPitch: 5 | 8
      periods: 1 | 2 | 3
      minutesPerPeriod: number
      matchNumber: number
      previousPlayerTotals: TournamentPlayerTotal[]
    } = null
    if (tournament) {
      const currentTournamentMatch = tournament.matches.find((match) => tournamentMatchKey(match) === matchKey)
      const sessionsByMatch = new Map(allSessions.map((item) => [tournamentMatchKey(item), item]))
      const totals = new Map<number, TournamentPlayerTotal>()
      for (const tournamentMatch of tournament.matches) {
        const key = tournamentMatchKey(tournamentMatch)
        if (key === matchKey || tournamentMatch.matchNumber >= (currentTournamentMatch?.matchNumber ?? 0)) continue
        const previousSession = sessionsByMatch.get(key)
        if (!previousSession) continue
        const previousSummary = calculateLiveMatchSummary(previousSession)
        const eligible = [...previousSession.starters, ...previousSession.substitutes]
        const target = eligible.length > 0
          ? (previousSummary.elapsedSeconds / 60 * tournament.playersOnPitch) / eligible.length
          : 0
        for (const number of eligible) {
          const item = totals.get(number) ?? { number, minutes: 0, targetMinutes: 0, goals: 0, assists: 0 }
          item.targetMinutes += target
          totals.set(number, item)
        }
        for (const player of previousSummary.players) {
          const item = totals.get(player.number) ?? { number: player.number, minutes: 0, targetMinutes: 0, goals: 0, assists: 0 }
          item.minutes += player.minutes
          item.goals += player.goals
          item.assists += player.assists
          totals.set(player.number, item)
        }
      }
      if (currentTournamentMatch) {
        tournamentContext = {
          id: tournament.id,
          name: tournament.name,
          surface: tournament.surface,
          playersOnPitch: tournament.playersOnPitch,
          periods: tournament.periods,
          minutesPerPeriod: tournament.minutesPerPeriod,
          matchNumber: currentTournamentMatch.matchNumber,
          previousPlayerTotals: [...totals.values()],
        }
      }
    }
    return jsonResponse({
      session,
      tournamentContext,
      officialLineup: officialLineup
        ? { starters: officialLineup.starters, substitutes: officialLineup.substitutes }
        : null,
    })
  } catch (error) {
    console.error('Erreur de lecture du match en direct:', error)
    const message = error instanceof Error ? error.message : ''
    const rateLimited = message.includes('(429)')
    return jsonResponse({
      error: rateLimited
        ? 'Google Sheets est temporairement saturé. Patiente quelques instants, puis rouvre le direct.'
        : message || 'Impossible de charger le match en direct.',
    }, rateLimited ? 429 : 500)
  }
}

export async function POST(request: Request) {
  if (process.env.VERCEL_ENV !== 'production') {
    return jsonResponse({ error: 'Le mode match en direct est désactivé dans cette prévisualisation.' }, 403)
  }
  if (!isSameOriginRequest(request)) return jsonResponse({ error: 'Requête non autorisée.' }, 403)
  const access = await authorize(request)
  if (access.response) return access.response
  if (Number(request.headers.get('content-length') ?? 0) > 32_000) {
    return jsonResponse({ error: 'Les données du match sont trop volumineuses.' }, 413)
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return jsonResponse({ error: 'Requête invalide.' }, 400)
  }
  if (!isRecord(body) || !isLiveSession(body.session) || !['save', 'finalize', 'reset'].includes(String(body.action))) {
    return jsonResponse({ error: 'Les données du match en direct sont invalides.' }, 400)
  }
  const session = body.session

  try {
    const { match, results } = await findMatch(session)
    const existing = await getSavedLiveMatch(match)
    if (existing && (!isLiveSession(existing) || existing.date !== session.date || existing.team !== session.team || existing.slotColumn !== session.slotColumn)) {
      throw new Error('Les données sauvegardées du match sont invalides.')
    }
    if (body.action === 'reset') {
      if (!existing) return jsonResponse({ error: 'Aucun direct sauvegardé à réinitialiser.' }, 409)
      if (
        session.phase !== 'ready' || session.elapsedSeconds !== 0 || session.runningSince !== null ||
        session.events.length !== 0 || session.completed ||
        !sameNumberSet(existing.starters, session.starters) ||
        !sameNumberSet(existing.substitutes, session.substitutes)
      ) {
        return jsonResponse({ error: 'La demande de réinitialisation est invalide.' }, 400)
      }
      if (existing.completed) {
        await resetFinalizedLiveMatch(session)
      } else {
        await saveLiveMatchSession(session)
      }
      logSecurityEvent({
        event: 'live_match_modified',
        username: access.educator.username,
        ip: getClientIp(request),
        userAgent: getUserAgent(request),
        role: access.educator.role,
        detail: `action=reset team=${session.team} date=${session.date}`,
      })
      return jsonResponse({ ok: true, session })
    }
    if (existing && existing.completed) {
      return jsonResponse({ error: 'Ce match a déjà été validé dans la feuille.' }, 409)
    }
    if (!existing && (match.resultLabel || match.goalsFor !== null || match.goalsAgainst !== null)) {
      return jsonResponse({ error: 'Un résultat existe déjà pour ce match. Le direct ne peut démarrer que sur un match à jouer.' }, 409)
    }

    const roster = await getRoster()
    const rosterNumbers = new Set(roster.players.map((player) => player.number))
    if ([...session.starters, ...session.substitutes].some((number) => !rosterNumbers.has(number))) {
      return jsonResponse({ error: 'La composition contient un joueur absent de l’effectif.' }, 400)
    }

    const isStartingPeriodOne = session.phase === 'firstHalf' && session.elapsedSeconds === 0 && session.runningSince !== null
    if (isStartingPeriodOne) {
      const tournaments = await getTournaments()
      const tournament = tournaments.find((item) => item.matches.some((linkedMatch) =>
        tournamentMatchKey(linkedMatch) === tournamentMatchKey(session),
      ))
      if (tournament && (
        session.starters.length !== tournament.playersOnPitch ||
        session.substitutes.length > getTournamentMaxSubstitutes(tournament.surface)
      )) {
        return jsonResponse({
          error: `Ce tournoi exige ${tournament.playersOnPitch} titulaires et accepte ${getTournamentMaxSubstitutes(tournament.surface)} remplaçants maximum.`,
        }, 400)
      }
    }

    if (existing) {
      const lineupChanged = !sameNumberSet(existing.starters, session.starters) ||
        !sameNumberSet(existing.substitutes, session.substitutes)
      if (lineupChanged) {
        const isStartingWithRefreshedLineup = session.phase === 'firstHalf' &&
          session.elapsedSeconds === 0 &&
          session.runningSince !== null
        const isStartedLineupCorrection = !canRefreshLiveMatchLineup(existing)
        if (!isStartedLineupCorrection && (!canRefreshLiveMatchLineup(existing) || !isStartingWithRefreshedLineup)) {
            return jsonResponse({ error: 'La composition du match ne peut pas être modifiée de cette manière.' }, 409)
        }
        const lineups = await getMatchLineups(results.entries, { cacheForSeconds: 0 })
        const lineup = lineups.find((item) =>
          item.date === session.date && item.team === session.team && item.slotColumn === session.slotColumn,
        )
        if (
          !lineup ||
          !sameNumberSet(lineup.starters, session.starters) ||
          !sameNumberSet(lineup.substitutes, session.substitutes)
        ) {
          return jsonResponse({ error: 'La composition corrigée doit correspondre à la feuille de match enregistrée.' }, 409)
        }
      }
      if (getLiveElapsedSeconds(session) + 2 < getLiveElapsedSeconds(existing)) {
        return jsonResponse({ error: 'Le chronomètre ne peut pas reculer.' }, 409)
      }
    } else {
      const lineups = await getMatchLineups(results.entries)
      const lineup = lineups.find((item) =>
        item.date === session.date && item.team === session.team && item.slotColumn === session.slotColumn,
      )
      if (
        !lineup ||
        !sameNumberSet(lineup.starters, session.starters) ||
        !sameNumberSet(lineup.substitutes, session.substitutes)
      ) {
        return jsonResponse({ error: 'Enregistre d’abord la feuille de match avec les titulaires et remplaçants.' }, 409)
      }
    }

    validateEventTimeline(session)

    if (body.action === 'save') {
      if (session.completed || session.phase === 'finished' && session.runningSince) {
        return jsonResponse({ error: 'Termine le chronomètre avant de valider le match.' }, 400)
      }
      await saveLiveMatchSession(session)
      logSecurityEvent({
        event: 'live_match_modified',
        username: access.educator.username,
        ip: getClientIp(request),
        userAgent: getUserAgent(request),
        role: access.educator.role,
        detail: `action=save team=${session.team} date=${session.date} phase=${session.phase}`,
      })
      return jsonResponse({ ok: true, session })
    }

    if (session.phase !== 'finished' || session.runningSince) {
      return jsonResponse({ error: 'Arrête le chronomètre avant de valider le match.' }, 400)
    }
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
    logSecurityEvent({
      event: 'live_match_modified',
      username: access.educator.username,
      ip: getClientIp(request),
      userAgent: getUserAgent(request),
      role: access.educator.role,
      detail: `action=finalize team=${session.team} date=${session.date}`,
    })
    return jsonResponse({ ok: true, session: completedSession, summary })
  } catch (error) {
    console.error('Erreur d’enregistrement du match en direct:', error)
    return jsonResponse({ error: error instanceof Error ? error.message : 'Impossible d’enregistrer le match en direct.' }, 500)
  }
}

export async function PATCH(request: Request) {
  if (!isSameOriginRequest(request)) {
    return jsonResponse({ error: 'Requête non autorisée.' }, 403)
  }
  if (process.env.VERCEL_ENV !== 'production') {
    return jsonResponse({ error: 'La saisie est désactivée dans cet aperçu.' }, 403)
  }
  const access = await authorize(request)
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
    const { id, durationMinutes } = body as { id: string; durationMinutes: number }

    const historyItems = await getSavedLiveMatchHistory({ cacheForSeconds: 0 })
    const entry = historyItems.find((item) => item.id === id)
    if (!entry) {
      return jsonResponse({ error: 'Feuille archivée introuvable.' }, 404)
    }

    // Validate: new duration must cover all recorded events
    const maxEventMinute = entry.session.events.reduce(
      (max, event) => Math.max(max, event.minute),
      0,
    )
    if (durationMinutes < maxEventMinute) {
      return jsonResponse({
        error: `La durée corrigée (${durationMinutes} min) ne peut pas être inférieure à la dernière action enregistrée (min ${maxEventMinute}).`,
      }, 400)
    }

    const newElapsedSeconds = durationMinutes * 60
    const correctedSession: typeof entry.session = {
      ...entry.session,
      elapsedSeconds: newElapsedSeconds,
      runningSince: null,
    }
    const summary = calculateLiveMatchSummary(correctedSession)
    const correctedEntry: LiveMatchHistoryEntry = { ...entry, session: correctedSession }
    await updateLiveMatchHistoryEntry(correctedEntry)

    logSecurityEvent({
      event: 'live_match_modified',
      username: access.educator!.username,
      ip: getClientIp(request),
      userAgent: getUserAgent(request),
      role: access.educator!.role,
      detail: `action=correct_duration id=${id} durationMinutes=${durationMinutes}`,
    })

    return jsonResponse({ ok: true, entry: correctedEntry, summary })
  } catch (error) {
    console.error('Erreur de correction de durée du match archivé:', error)
    return jsonResponse({ error: error instanceof Error ? error.message : 'Impossible de corriger la durée du match.' }, 500)
  }
}
