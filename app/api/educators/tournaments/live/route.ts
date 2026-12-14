import { NextResponse } from 'next/server'
import { revalidateTag } from 'next/cache'
import { getEducatorSession, hasEducatorAccess, isSameOriginRequest } from '@/lib/educator-auth'
import {
  calculateLiveMatchSummary,
  getLiveElapsedSeconds,
  getLiveMinute,
  isLiveMatchFormat,
  type LiveMatchEvent,
  type LiveMatchSession,
} from '@/lib/live-match-shared'
import { getRoster } from '@/lib/players'
import { getClientIp, getUserAgent, logSecurityEvent } from '@/lib/security-logger'
import {
  getTournaments,
  updateTournamentMatch,
} from '@/lib/tournaments-store'
import {
  normalizePlayerNumberList,
  type ActiveTournamentLiveMatch,
  type TournamentLiveContext,
  type TournamentMatch,
  type TournamentPlayerTotal,
  type TournamentWithMatches,
} from '@/lib/tournaments-shared'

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
    console.error('Erreur de vérification de session pour le direct tournoi:', error)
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

function isTournamentLiveSession(value: unknown): value is LiveMatchSession {
  if (!isRecord(value)) return false
  const format = value.format === undefined ? undefined : isLiveMatchFormat(value.format) ? value.format : null
  if (format === null) return false
  const resolvedPeriods = format?.periods ?? 2
  const validPhase = [
    'ready',
    'firstHalf',
    'halftime',
    'secondHalf',
    'secondHalftime',
    'thirdPeriod',
    'finished',
  ].includes(String(value.phase))
  if ((value.phase === 'secondHalftime' || value.phase === 'thirdPeriod') && resolvedPeriods !== 3) return false
  if ((value.phase === 'halftime' || value.phase === 'secondHalf') && resolvedPeriods < 2) return false

  const players = [
    ...(Array.isArray(value.starters) ? value.starters : []),
    ...(Array.isArray(value.substitutes) ? value.substitutes : []),
  ]
  return typeof value.date === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(value.date) &&
    (value.team === 'E1' || value.team === 'E2') &&
    typeof value.slotColumn === 'number' &&
    Number.isSafeInteger(value.slotColumn) &&
    value.slotColumn >= 0 &&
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

function buildPreviousTournamentTotals(
  tournament: TournamentWithMatches,
  currentMatch: TournamentMatch,
): TournamentPlayerTotal[] {
  const totals = new Map<number, TournamentPlayerTotal>()
  for (const number of tournament.convokedPlayers) {
    totals.set(number, { number, minutes: 0, targetMinutes: 0, goals: 0, assists: 0 })
  }

  for (const other of tournament.matches) {
    if (other.id === currentMatch.id || other.matchNumber >= currentMatch.matchNumber) continue
    const summary = other.liveSession ? calculateLiveMatchSummary(other.liveSession) : null
    const elapsedSeconds = summary?.elapsedSeconds ?? other.elapsedSeconds
    const eligible = other.liveSession
      ? [...other.liveSession.starters, ...other.liveSession.substitutes]
      : [...other.starters, ...other.substitutes]
    const target = eligible.length > 0 && elapsedSeconds > 0
      ? (elapsedSeconds / 60 * tournament.playersOnPitch) / eligible.length
      : 0

    for (const number of eligible) {
      const item = totals.get(number) ?? { number, minutes: 0, targetMinutes: 0, goals: 0, assists: 0 }
      item.targetMinutes += target
      totals.set(number, item)
    }

    const playerStats = summary?.players ?? other.players
    for (const player of playerStats) {
      const item = totals.get(player.number) ?? { number: player.number, minutes: 0, targetMinutes: 0, goals: 0, assists: 0 }
      item.minutes += player.minutes
      item.goals += player.goals
      item.assists += player.assists
      totals.set(player.number, item)
    }
  }
  return [...totals.values()]
}

function buildTournamentContext(
  tournament: TournamentWithMatches,
  match: TournamentMatch,
): TournamentLiveContext {
  return {
    id: tournament.id,
    matchId: match.id,
    name: tournament.name,
    stage: match.stage,
    location: tournament.location,
    surface: tournament.surface,
    playersOnPitch: tournament.playersOnPitch,
    periods: match.periods,
    minutesPerPeriod: match.minutesPerPeriod,
    matchNumber: match.matchNumber,
    previousPlayerTotals: buildPreviousTournamentTotals(tournament, match),
  }
}

export async function GET(request: Request) {
  const access = await authorize(request)
  if (access.response) return access.response
  const params = new URL(request.url).searchParams

  try {
    const tournaments = await getTournaments()

    if (params.get('active') === '1') {
      const matches: ActiveTournamentLiveMatch[] = []
      for (const tournament of tournaments) {
        for (const match of tournament.matches) {
          if (match.slotColumn !== 0 || !match.liveSession) continue
          if (match.liveSession.completed || match.liveSession.phase === 'ready') continue
          matches.push({
            kind: 'tournament',
            tournamentId: tournament.id,
            matchId: match.id,
            tournamentName: tournament.name,
            stage: match.stage,
            location: tournament.location,
            surface: tournament.surface,
            playersOnPitch: tournament.playersOnPitch,
            periods: match.periods,
            minutesPerPeriod: match.minutesPerPeriod,
            matchNumber: match.matchNumber,
            date: match.date,
            team: match.team,
            opponent: match.opponent,
            kickoffTime: match.kickoffTime,
            phase: match.liveSession.phase,
          })
        }
      }
      return jsonResponse({ matches })
    }

    const tournamentId = params.get('tournamentId') ?? ''
    const matchId = params.get('matchId') ?? ''
    if (!tournamentId || !matchId) {
      return jsonResponse({ error: 'Identifiants de match de tournoi manquants.' }, 400)
    }

    const tournament = tournaments.find((item) => item.id === tournamentId)
    const match = tournament?.matches.find((item) => item.id === matchId && item.slotColumn === 0)
    if (!tournament || !match) {
      return jsonResponse({ error: 'Match de tournoi introuvable.' }, 404)
    }

    if (match.liveSession) validateEventTimeline(match.liveSession)

    return jsonResponse({
      session: match.liveSession,
      tournamentContext: buildTournamentContext(tournament, match),
      officialLineup: {
        starters: match.starters,
        substitutes: match.substitutes,
      },
      match,
    })
  } catch (error) {
    console.error('Erreur de lecture du direct tournoi:', error)
    const message = error instanceof Error ? error.message : ''
    const rateLimited = message.includes('(429)')
    return jsonResponse({
      error: rateLimited
        ? 'Google Sheets est temporairement saturé. Réessaie dans quelques instants.'
        : message || 'Impossible de charger le match de tournoi en direct.',
    }, rateLimited ? 429 : 500)
  }
}

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) return jsonResponse({ error: 'Requête non autorisée.' }, 403)
  const access = await authorize(request)
  if (access.response) return access.response
  if (Number(request.headers.get('content-length') ?? 0) > 48_000) {
    return jsonResponse({ error: 'Les données du match sont trop volumineuses.' }, 413)
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return jsonResponse({ error: 'Requête invalide.' }, 400)
  }
  if (!isRecord(body) || typeof body.tournamentId !== 'string' || typeof body.matchId !== 'string') {
    return jsonResponse({ error: 'Identifiant du match de tournoi manquant.' }, 400)
  }

  const { tournamentId, matchId } = body
  const action = String(body.action ?? '')

  try {
    const roster = await getRoster()
    const rosterNumbers = new Set(roster.players.map((player) => player.number))

    if (action === 'setLineup') {
      const starters = normalizePlayerNumberList(body.starters)
      const substitutes = normalizePlayerNumberList(body.substitutes)
      if (starters.length === 0 || [...starters, ...substitutes].some((n) => !rosterNumbers.has(n))) {
        return jsonResponse({ error: 'Sélectionne au moins 1 titulaire issu de l’effectif.' }, 400)
      }
      if (new Set([...starters, ...substitutes]).size !== starters.length + substitutes.length) {
        return jsonResponse({ error: 'Un joueur ne peut pas être à la fois titulaire et remplaçant.' }, 400)
      }

      const updated = await updateTournamentMatch(tournamentId, matchId, (current, tournament) => {
        if (starters.length > tournament.playersOnPitch) {
          throw new Error(`Ce tournoi autorise au maximum ${tournament.playersOnPitch} titulaires sur le terrain.`)
        }
        if (current.liveSession && current.liveSession.phase !== 'ready') {
          throw new Error('Le direct a déjà démarré : modifie la composition depuis la console en direct.')
        }
        const nextSession: LiveMatchSession | null = current.liveSession
          ? { ...current.liveSession, starters, substitutes }
          : null
        return {
          ...current,
          starters,
          substitutes,
          liveSession: nextSession,
        }
      })

      revalidateTag('google-sheet', { expire: 0 })
      return jsonResponse({ ok: true, match: updated })
    }

    if (!['save', 'finalize', 'reset'].includes(action) || !isTournamentLiveSession(body.session)) {
      return jsonResponse({ error: 'Les données du match en direct sont invalides.' }, 400)
    }

    const session: LiveMatchSession = {
      ...body.session,
      tournamentId,
      tournamentMatchId: matchId,
      slotColumn: 0,
    }
    const allSessionPlayers = [...session.starters, ...session.substitutes]
    if (allSessionPlayers.some((number) => !rosterNumbers.has(number))) {
      return jsonResponse({ error: 'La composition contient un joueur absent de l’effectif.' }, 400)
    }

    const tournaments = await getTournaments()
    const tournament = tournaments.find((item) => item.id === tournamentId)
    const currentMatch = tournament?.matches.find((item) => item.id === matchId && item.slotColumn === 0)
    if (!tournament || !currentMatch) {
      return jsonResponse({ error: 'Match de tournoi introuvable.' }, 404)
    }

    if (session.starters.length > tournament.playersOnPitch) {
      return jsonResponse({
        error: `Ce tournoi autorise au maximum ${tournament.playersOnPitch} titulaires sur le terrain.`,
      }, 400)
    }

    if (action === 'reset') {
      if (
        session.phase !== 'ready' ||
        session.elapsedSeconds !== 0 ||
        session.runningSince !== null ||
        session.events.length !== 0 ||
        session.completed
      ) {
        return jsonResponse({ error: 'La demande de réinitialisation est invalide.' }, 400)
      }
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
      revalidateTag('google-sheet', { expire: 0 })
      logSecurityEvent({
        event: 'live_match_modified',
        username: access.educator!.username,
        ip: getClientIp(request),
        userAgent: getUserAgent(request),
        role: access.educator!.role,
        detail: `action=tournament_reset tournament=${tournamentId} match=${matchId}`,
      })
      return jsonResponse({ ok: true, session, match: updated })
    }

    if (currentMatch.liveSession?.completed) {
      return jsonResponse({ error: 'Ce match de tournoi a déjà été validé.' }, 409)
    }

    if (currentMatch.liveSession && getLiveElapsedSeconds(session) + 2 < getLiveElapsedSeconds(currentMatch.liveSession)) {
      return jsonResponse({ error: 'Le chronomètre ne peut pas reculer.' }, 409)
    }

    validateEventTimeline(session)

    if (action === 'save') {
      if (session.completed || (session.phase === 'finished' && session.runningSince)) {
        return jsonResponse({ error: 'Termine le chronomètre avant de valider le match.' }, 400)
      }
      const nextFormat = session.format
      const updated = await updateTournamentMatch(tournamentId, matchId, (current) => ({
        ...current,
        periods: nextFormat?.periods ?? current.periods,
        minutesPerPeriod: nextFormat?.minutesPerPeriod ?? current.minutesPerPeriod,
        starters: session.starters,
        substitutes: session.substitutes,
        elapsedSeconds: getLiveElapsedSeconds(session),
        mode: session.phase === 'ready' ? current.mode : 'live',
        liveSession: session,
      }))
      revalidateTag('google-sheet', { expire: 0 })
      return jsonResponse({ ok: true, session, match: updated })
    }

    if (session.phase !== 'finished' || session.runningSince) {
      return jsonResponse({ error: 'Arrête le chronomètre avant de valider le match.' }, 400)
    }
    const summary = calculateLiveMatchSummary(session)
    const completedSession: LiveMatchSession = { ...session, completed: true }
    const nextFormat = session.format
    const updated = await updateTournamentMatch(tournamentId, matchId, (current) => ({
      ...current,
      periods: nextFormat?.periods ?? current.periods,
      minutesPerPeriod: nextFormat?.minutesPerPeriod ?? current.minutesPerPeriod,
      goalsFor: summary.goalsFor,
      goalsAgainst: summary.goalsAgainst,
      starters: completedSession.starters,
      substitutes: completedSession.substitutes,
      playedPlayers: [...completedSession.starters, ...completedSession.substitutes],
      players: summary.players,
      elapsedSeconds: summary.elapsedSeconds,
      mode: 'live',
      liveSession: completedSession,
    }))
    revalidateTag('google-sheet', { expire: 0 })
    logSecurityEvent({
      event: 'live_match_modified',
      username: access.educator!.username,
      ip: getClientIp(request),
      userAgent: getUserAgent(request),
      role: access.educator!.role,
      detail: `action=tournament_finalize tournament=${tournamentId} match=${matchId}`,
    })
    return jsonResponse({ ok: true, session: completedSession, summary, match: updated })
  } catch (error) {
    console.error('Erreur d’enregistrement du direct tournoi:', error)
    const message = error instanceof Error ? error.message : 'Impossible d’enregistrer le direct du tournoi.'
    const rateLimited = message.includes('(429)')
    return jsonResponse({
      error: rateLimited
        ? 'Google Sheets est temporairement saturé. Réessaie dans quelques instants.'
        : message,
    }, rateLimited ? 429 : 500)
  }
}
