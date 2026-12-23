import { NextResponse } from 'next/server'
import { getEducatorSession, hasEducatorAccess, isSameOriginRequest } from '@/lib/educator-auth'
import { getMatchLineups } from '@/lib/match-lineups'
import { getMatchResults } from '@/lib/match-results'
import { calculateLiveMatchSummary } from '@/lib/live-match-shared'
import { getSavedLiveMatches } from '@/lib/live-match-store'
import { getRoster } from '@/lib/players'
import { getTeamPlanningEvents, saveTeamPlanningEvent } from '@/lib/team-planning'
import {
  addTournamentMatch,
  addTournamentMatches,
  createTournament,
  deleteTournament,
  deleteTournamentMatch,
  getTournaments,
  updateTournament,
  updateTournamentMatch,
} from '@/lib/tournaments-store'
import {
  getTournamentMatchResultLabel,
  getTournamentPlayersOnPitch,
  isTournamentSurface,
  normalizePlayerNumberList,
  tournamentMatchKey,
  type Tournament,
  type TournamentMatch,
  type TournamentMatchProgress,
  type TournamentMatchShootout,
  type TournamentPlayerMatchStat,
} from '@/lib/tournaments-shared'

export const runtime = 'nodejs'

/** Saisie refusée : renvoyée telle quelle à l'éducateur, sans être journalisée comme une panne. */
class TournamentInputError extends Error {
  constructor(message: string, readonly status: 400 | 409 = 400) {
    super(message)
    this.name = 'TournamentInputError'
  }
}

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
    if (!hasEducatorAccess(educator)) return { response: jsonResponse({ error: 'Accès réservé aux éducateurs.' }, 403) }
    return { response: null }
  } catch (error) {
    console.error('Erreur de vérification de session pour les tournois:', error)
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

function normalizeDate(value: string) {
  const iso = value.trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/)
  if (iso) return `${iso[1]}-${iso[2].padStart(2, '0')}-${iso[3].padStart(2, '0')}`
  const french = value.trim().match(/^(\d{1,2})[/. -](\d{1,2})[/. -](\d{4})$/)
  if (french) return `${french[3]}-${french[2].padStart(2, '0')}-${french[1].padStart(2, '0')}`
  return ''
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isMatchReference(value: unknown): value is Omit<TournamentMatch, 'tournamentId' | 'matchNumber'> {
  if (!isRecord(value)) return false
  return typeof value.date === 'string' && Boolean(normalizeDate(value.date)) &&
    (value.team === 'E1' || value.team === 'E2') &&
    typeof value.slotColumn === 'number' && Number.isSafeInteger(value.slotColumn) &&
    value.slotColumn >= 2 && (value.slotColumn - 2) % 4 === 0
}

function isValidPeriods(value: unknown): value is 1 | 2 | 3 {
  return value === 1 || value === 2 || value === 3
}

function isValidMinutesPerPeriod(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 1 && value <= 60
}

function isValidKickoffTime(value: unknown): value is string {
  return typeof value === 'string' && (value.trim() === '' || /^([01]\d|2[0-3]):[0-5]\d$/.test(value.trim()))
}

function normalizedTournamentName(value: string) {
  return value
    .replace(/\s*\([^)]*\)/g, '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('fr-FR')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

function findTournamentPlanningEvent(
  events: Awaited<ReturnType<typeof getTeamPlanningEvents>>,
  tournament: Tournament,
) {
  const candidates = events.filter((event) =>
    event.type === 'tournament' &&
    event.date === tournament.startDate &&
    event.endDate === tournament.endDate &&
    (event.team === tournament.team || event.team === 'both' || tournament.team === 'both'),
  )
  return candidates.find((event) => normalizedTournamentName(event.title) === normalizedTournamentName(tournament.name)) ??
    (candidates.length === 1 ? candidates[0] : undefined)
}

async function syncTournamentFirstKickoff(
  tournament: Tournament,
  kickoffTime: string,
  preferredEventId = '',
  meetingTime?: string,
) {
  if (!kickoffTime && meetingTime === undefined) return
  const events = await getTeamPlanningEvents({ cacheForSeconds: 0 })
  const event = events.find((item) => item.id === preferredEventId && item.type === 'tournament') ??
    findTournamentPlanningEvent(events, tournament)
  if (!event) return
  const startTime = kickoffTime || event.startTime
  const [hour, minute] = startTime.split(':').map(Number)
  const endTime = event.date === event.endDate && event.endTime <= startTime
    ? `${String(Math.min(23, hour + 1)).padStart(2, '0')}:${String(hour >= 23 ? 59 : minute).padStart(2, '0')}`
    : event.endTime
  await saveTeamPlanningEvent({
    ...event,
    startTime,
    endTime,
    ...(meetingTime !== undefined ? { meetingTime } : {}),
  }, 'update')
}

function isFirstTournamentMatch(tournament: Tournament & { matches: TournamentMatch[] }, matchId: string) {
  const firstMatch = [...tournament.matches].sort((a, b) => a.date.localeCompare(b.date) || a.matchNumber - b.matchNumber)[0]
  return firstMatch?.id === matchId
}

function parseShootout(value: unknown): TournamentMatchShootout | null {
  if (value === null || value === undefined) return null
  if (!isRecord(value)) throw new TournamentInputError('Le score des tirs au but est invalide.')
  const goalsFor = Number(value.goalsFor)
  const goalsAgainst = Number(value.goalsAgainst)
  if (
    !Number.isSafeInteger(goalsFor) || goalsFor < 0 || goalsFor > 30 ||
    !Number.isSafeInteger(goalsAgainst) || goalsAgainst < 0 || goalsAgainst > 30
  ) {
    throw new TournamentInputError('Le score des tirs au but doit contenir des entiers positifs.')
  }
  return { goalsFor, goalsAgainst }
}

function parsePlayerMatchStats(
  value: unknown,
  rosterNumbers: Set<number>,
): TournamentPlayerMatchStat[] {
  if (value === undefined) return []
  if (!Array.isArray(value)) throw new TournamentInputError('Les statistiques joueurs du match sont invalides.')
  const seen = new Set<number>()
  const parsed: TournamentPlayerMatchStat[] = []
  for (const item of value) {
    if (!isRecord(item)) throw new TournamentInputError('Statistique joueur invalide.')
    const number = Number(item.number)
    const minutes = item.minutes === undefined ? 0 : Number(item.minutes)
    const goals = item.goals === undefined ? 0 : Number(item.goals)
    const assists = item.assists === undefined ? 0 : Number(item.assists)
    if (
      !Number.isSafeInteger(number) || !rosterNumbers.has(number) || seen.has(number) ||
      !Number.isSafeInteger(minutes) || minutes < 0 || minutes > 180 ||
      !Number.isSafeInteger(goals) || goals < 0 || goals > 50 ||
      !Number.isSafeInteger(assists) || assists < 0 || assists > 50
    ) {
      throw new TournamentInputError('Vérifie les buts, passes et minutes des joueurs.')
    }
    seen.add(number)
    if (minutes > 0 || goals > 0 || assists > 0) {
      parsed.push({ number, minutes, goals, assists })
    }
  }
  return parsed
}

async function getDashboard() {
  const [tournaments, results, sessions, planningEvents] = await Promise.all([
    getTournaments({ cacheForSeconds: 15 }),
    getMatchResults(),
    getSavedLiveMatches({ cacheForSeconds: 5 }),
    getTeamPlanningEvents({ cacheForSeconds: 30 }),
  ])

  const hasLegacyLinkedMatches = tournaments.some((tournament) =>
    tournament.matches.some((match) => match.slotColumn >= 2),
  )
  const lineups = hasLegacyLinkedMatches
    ? await getMatchLineups(results.entries, { cacheForSeconds: 30 })
    : []

  const entryByKey = new Map(results.entries.map((entry) => [
    tournamentMatchKey({ date: normalizeDate(entry.date), team: entry.team, slotColumn: entry.slotColumn }),
    entry,
  ]))
  const lineupByKey = new Map(lineups.map((lineup) => [tournamentMatchKey(lineup), lineup]))
  const sessionByKey = new Map(sessions.map((session) => [tournamentMatchKey(session), session]))
  const linkedKeys = new Set(
    tournaments.flatMap((tournament) =>
      tournament.matches.filter((match) => match.slotColumn >= 2).map(tournamentMatchKey),
    ),
  )

  const agendaTournaments = planningEvents
    .filter((event) => event.type === 'tournament' && (event.team === 'E1' || event.team === 'E2' || event.team === 'both'))
    .filter((event) => {
      const eventTeams = event.team === 'both' ? ['E1', 'E2'] : [event.team]
      return !eventTeams.every((team) => tournaments.some((tournament) =>
        (tournament.team === team || tournament.team === 'both') && tournament.startDate === event.date &&
        tournament.endDate === event.endDate && tournament.name.toLocaleLowerCase('fr-FR') === event.title.toLocaleLowerCase('fr-FR'),
      ))
    })
    .map((event) => ({
      id: event.id,
      title: event.title,
      team: event.team as 'E1' | 'E2' | 'both',
      date: event.date,
      endDate: event.endDate,
      location: event.location,
      tournamentFormat: event.tournamentFormat,
    }))

  const availableMatches = results.entries
    .filter((entry) => entry.date && entry.resultLabel !== 'Annulé' && !linkedKeys.has(tournamentMatchKey({
      date: normalizeDate(entry.date), team: entry.team, slotColumn: entry.slotColumn,
    })))
    .map((entry) => ({
      date: normalizeDate(entry.date),
      team: entry.team,
      slotColumn: entry.slotColumn,
      opponent: entry.opponent,
      competition: entry.competition,
      kickoffTime: entry.kickoffTime,
    }))

  const tournamentViews = tournaments.map((tournament) => {
    const playerTotals = new Map<number, { minutes: number; targetMinutes: number; goals: number; assists: number }>()
    for (const number of tournament.convokedPlayers) {
      playerTotals.set(number, { minutes: 0, targetMinutes: 0, goals: 0, assists: 0 })
    }

    const matches: TournamentMatchProgress[] = tournament.matches.flatMap((match) => {
      if (match.slotColumn === 0) {
        const live = match.liveSession
        const liveSummary = live ? calculateLiveMatchSummary(live) : null
        const isLiveInProgress = Boolean(live && !live.completed && live.phase !== 'ready')
        const isLiveAwaitingValidation = Boolean(live && !live.completed && live.phase === 'finished')
        const goalsFor = liveSummary && !live?.completed && live?.phase !== 'ready'
          ? liveSummary.goalsFor
          : match.goalsFor
        const goalsAgainst = liveSummary && !live?.completed && live?.phase !== 'ready'
          ? liveSummary.goalsAgainst
          : match.goalsAgainst
        const elapsedSeconds = liveSummary ? liveSummary.elapsedSeconds : match.elapsedSeconds
        const players = liveSummary ? liveSummary.players : match.players
        const starters = live ? live.starters : match.starters
        const substitutes = live ? live.substitutes : match.substitutes
        const eligiblePlayers = live
          ? [...live.starters, ...live.substitutes]
          : match.starters.length > 0 || match.substitutes.length > 0
            ? [...match.starters, ...match.substitutes]
            : match.playedPlayers

        const targetPerPlayer = eligiblePlayers.length > 0 && elapsedSeconds > 0
          ? (elapsedSeconds / 60 * tournament.playersOnPitch) / eligiblePlayers.length
          : 0

        for (const number of eligiblePlayers) {
          const total = playerTotals.get(number) ?? { minutes: 0, targetMinutes: 0, goals: 0, assists: 0 }
          total.targetMinutes += targetPerPlayer
          playerTotals.set(number, total)
        }
        for (const player of players) {
          const total = playerTotals.get(player.number) ?? { minutes: 0, targetMinutes: 0, goals: 0, assists: 0 }
          total.minutes += player.minutes
          total.goals += player.goals
          total.assists += player.assists
          playerTotals.set(player.number, total)
        }

        return [{
          id: match.id,
          tournamentId: match.tournamentId,
          matchNumber: match.matchNumber,
          date: match.date,
          team: match.team,
          slotColumn: 0,
          stage: match.stage,
          kickoffTime: match.kickoffTime,
          opponent: match.opponent,
          periods: match.periods,
          minutesPerPeriod: match.minutesPerPeriod,
          resultLabel: isLiveInProgress && !isLiveAwaitingValidation
            ? 'En direct'
            : getTournamentMatchResultLabel(goalsFor, goalsAgainst, match.shootout),
          goalsFor,
          goalsAgainst,
          shootout: match.shootout,
          starters,
          substitutes,
          playedPlayers: match.playedPlayers,
          elapsedSeconds,
          mode: match.mode,
          isLiveInProgress,
          isLiveAwaitingValidation,
          players,
        }]
      }

      const key = tournamentMatchKey(match)
      const entry = entryByKey.get(key)
      if (!entry) return []
      const lineup = lineupByKey.get(key)
      const session = sessionByKey.get(key)
      const summary = session ? calculateLiveMatchSummary(session) : null
      const eligiblePlayers = session
        ? [...session.starters, ...session.substitutes]
        : [...(lineup?.starters ?? []), ...(lineup?.substitutes ?? [])]
      const elapsedSeconds = summary?.elapsedSeconds ?? 0
      const targetPerPlayer = eligiblePlayers.length > 0
        ? (elapsedSeconds / 60 * tournament.playersOnPitch) / eligiblePlayers.length
        : 0
      for (const number of eligiblePlayers) {
        const total = playerTotals.get(number) ?? { minutes: 0, targetMinutes: 0, goals: 0, assists: 0 }
        total.targetMinutes += targetPerPlayer
        playerTotals.set(number, total)
      }
      for (const player of summary?.players ?? []) {
        const total = playerTotals.get(player.number) ?? { minutes: 0, targetMinutes: 0, goals: 0, assists: 0 }
        total.minutes += player.minutes
        total.goals += player.goals
        total.assists += player.assists
        playerTotals.set(player.number, total)
      }
      return [{
        id: match.id,
        tournamentId: match.tournamentId,
        matchNumber: match.matchNumber,
        date: match.date,
        team: match.team,
        slotColumn: match.slotColumn,
        stage: match.stage,
        kickoffTime: entry.kickoffTime,
        opponent: entry.opponent,
        periods: tournament.periods,
        minutesPerPeriod: tournament.minutesPerPeriod,
        resultLabel: entry.resultLabel,
        goalsFor: entry.goalsFor,
        goalsAgainst: entry.goalsAgainst,
        shootout: null,
        starters: session?.starters ?? lineup?.starters ?? [],
        substitutes: session?.substitutes ?? lineup?.substitutes ?? [],
        playedPlayers: eligiblePlayers,
        elapsedSeconds,
        mode: session ? 'live' : entry.goalsFor !== null ? 'manual' : 'pending',
        isLiveInProgress: Boolean(session && !session.completed && session.phase !== 'ready'),
        isLiveAwaitingValidation: Boolean(session && !session.completed && session.phase === 'finished'),
        players: summary?.players ?? [],
      }]
    })

    const planningEvent = findTournamentPlanningEvent(planningEvents, tournament)

    return {
      ...tournament,
      meetingTime: tournament.meetingTime || planningEvent?.meetingTime || '',
      startTime: planningEvent?.startTime ?? '',
      endTime: planningEvent?.endTime ?? '',
      ...(planningEvent ? { agendaEventId: planningEvent.id } : {}),
      matches,
      playerTotals: [...playerTotals.entries()]
        .map(([number, total]) => ({ number, ...total }))
        .sort((a, b) => b.goals - a.goals || b.minutes - a.minutes || a.number - b.number),
    }
  })

  return { tournaments: tournamentViews, agendaTournaments, availableMatches }
}

export async function GET(request: Request) {
  const denied = await authorize(request)
  if (denied.response) return denied.response
  try {
    return jsonResponse(await getDashboard())
  } catch (error) {
    console.error('Erreur de lecture des tournois:', error)
    const rateLimited = error instanceof Error && error.message.includes('(429)')
    return jsonResponse({
      error: rateLimited
        ? 'Google Sheets est temporairement saturé. Réessaie dans quelques instants.'
        : error instanceof Error ? error.message : 'Impossible de charger les tournois.',
    }, rateLimited ? 429 : 500)
  }
}

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) return jsonResponse({ error: 'Requête non autorisée.' }, 403)
  const denied = await authorize(request)
  if (denied.response) return denied.response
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

  try {
    if (body.action === 'importAgenda') {
      const eventId = typeof body.eventId === 'string' ? body.eventId : ''
      if (!/^[0-9a-f-]{36}$/i.test(eventId)) {
        return jsonResponse({ error: 'Événement Agenda invalide.' }, 400)
      }
      const event = (await getTeamPlanningEvents()).find((item) => item.id === eventId)
      if (!event || event.type !== 'tournament' || !['E1', 'E2', 'both'].includes(event.team)) {
        return jsonResponse({ error: 'Tournoi introuvable dans l’Agenda. Actualise la page.' }, 404)
      }
      const currentTournaments = await getTournaments()
      const surface = event.tournamentFormat === 'football8' ? 'outdoor' : 'indoor'
      const noteFormat = event.notes.match(/(1|2|3)\s+périodes?\s+de\s+(\d{1,2})\s+min/i)
      const { entries } = await getMatchResults()
      const alreadyLinked = new Set(
        currentTournaments.flatMap((item) => item.matches.filter((m) => m.slotColumn >= 2).map(tournamentMatchKey)),
      )
      const teams: Array<'E1' | 'E2' | 'both'> = event.team === 'both' ? ['both'] : [event.team as 'E1' | 'E2']
      const created: Tournament[] = []
      for (const team of teams) {
        if (currentTournaments.some((item) => (item.team === team || item.team === 'both') && item.startDate === event.date &&
          item.endDate === event.endDate && item.name.toLocaleLowerCase('fr-FR') === event.title.toLocaleLowerCase('fr-FR'))) continue
        const tournament: Tournament = {
          id: crypto.randomUUID(),
          name: event.title,
          team,
          surface,
          address: '',
          city: event.location,
          location: event.location,
          startDate: event.date,
          endDate: event.endDate,
          periods: noteFormat ? Number(noteFormat[1]) as 1 | 2 | 3 : surface === 'indoor' ? 1 : 2,
          minutesPerPeriod: noteFormat ? Number(noteFormat[2]) : surface === 'indoor' ? 10 : 20,
          playersOnPitch: getTournamentPlayersOnPitch(surface),
          convokedPlayers: [],
          finalRanking: '',
          createdAt: new Date().toISOString(),
        }
        await createTournament(tournament)
        const matchesInAgendaWindow = entries
          .filter((match) => (team === 'both' || match.team === team) && match.resultLabel !== 'Annulé' &&
            normalizeDate(match.date) >= tournament.startDate && normalizeDate(match.date) <= tournament.endDate)
          .map((match) => ({ date: normalizeDate(match.date), team: match.team, slotColumn: match.slotColumn }))
          .filter((match) => !alreadyLinked.has(tournamentMatchKey(match)))
          .sort((a, b) => a.date.localeCompare(b.date) || a.slotColumn - b.slotColumn)
        if (matchesInAgendaWindow.length > 0) {
          await addTournamentMatches(tournament.id, matchesInAgendaWindow)
          for (const match of matchesInAgendaWindow) alreadyLinked.add(tournamentMatchKey(match))
        }
        created.push(tournament)
      }
      if (created.length === 0) {
        return jsonResponse({ error: 'Ce tournoi est déjà présent dans l’onglet Tournois.' }, 409)
      }
      return jsonResponse({ ok: true, tournaments: created }, 201)
    }

    if (body.action === 'create') {
      const name = typeof body.name === 'string' ? body.name.trim() : ''
      const surface = body.surface
      const team = body.team
      const address = typeof body.address === 'string' ? body.address.trim() : ''
      const city = typeof body.city === 'string' ? body.city.trim() : (typeof body.location === 'string' ? body.location.trim() : '')
      const location = [address, city].filter(Boolean).join(', ')
      const meetingTime = typeof body.meetingTime === 'string' ? body.meetingTime.trim() : ''
      const startDate = typeof body.startDate === 'string' ? body.startDate : ''
      const endDate = typeof body.endDate === 'string' ? body.endDate : ''
      const periods = body.periods
      const minutesPerPeriod = body.minutesPerPeriod
      const finalRanking = typeof body.finalRanking === 'string' ? body.finalRanking.trim() : ''
      if (
        !name || name.length > 100 || address.length > 140 || city.length > 80 || location.length > 225 || finalRanking.length > 80 ||
        !isValidKickoffTime(meetingTime) ||
        !isTournamentSurface(surface) || (team !== 'E1' && team !== 'E2' && team !== 'both') ||
        !/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate) ||
        endDate < startDate || !isValidPeriods(periods) || !isValidMinutesPerPeriod(minutesPerPeriod)
      ) return jsonResponse({ error: 'Vérifie le nom, le lieu, les dates, l’équipe et le format du tournoi.' }, 400)

      const roster = await getRoster()
      const rosterNumbers = new Set(roster.players.map((player) => player.number))
      const convokedPlayers = normalizePlayerNumberList(body.convokedPlayers).filter((n) => rosterNumbers.has(n))

      const tournament: Tournament = {
        id: crypto.randomUUID(),
        name,
        surface,
        team,
        address,
        city,
        location,
        meetingTime,
        startDate,
        endDate,
        periods,
        minutesPerPeriod,
        playersOnPitch: getTournamentPlayersOnPitch(surface),
        convokedPlayers,
        finalRanking,
        createdAt: new Date().toISOString(),
      }
      await createTournament(tournament)
      return jsonResponse({ ok: true, tournament }, 201)
    }

    if (body.action === 'update') {
      const tournamentId = typeof body.tournamentId === 'string' ? body.tournamentId : ''
      const name = typeof body.name === 'string' ? body.name.trim() : ''
      const surface = body.surface
      const team = body.team
      const address = typeof body.address === 'string' ? body.address.trim() : ''
      const city = typeof body.city === 'string' ? body.city.trim() : (typeof body.location === 'string' ? body.location.trim() : '')
      const location = [address, city].filter(Boolean).join(', ')
      const meetingTime = typeof body.meetingTime === 'string' ? body.meetingTime.trim() : ''
      const firstMatchId = typeof body.firstMatchId === 'string' ? body.firstMatchId : ''
      const firstMatchTime = typeof body.firstMatchTime === 'string' ? body.firstMatchTime.trim() : ''
      const agendaEventId = typeof body.agendaEventId === 'string' ? body.agendaEventId : ''
      const startDate = typeof body.startDate === 'string' ? body.startDate : ''
      const endDate = typeof body.endDate === 'string' ? body.endDate : ''
      const periods = body.periods
      const minutesPerPeriod = body.minutesPerPeriod
      const finalRanking = typeof body.finalRanking === 'string' ? body.finalRanking.trim() : ''
      if (
        !tournamentId || !name || name.length > 100 || address.length > 140 || city.length > 80 || location.length > 225 || finalRanking.length > 80 ||
        !isValidKickoffTime(meetingTime) || !isValidKickoffTime(firstMatchTime) ||
        !isTournamentSurface(surface) || (team !== 'E1' && team !== 'E2' && team !== 'both') ||
        !/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate) ||
        endDate < startDate || !isValidPeriods(periods) || !isValidMinutesPerPeriod(minutesPerPeriod)
      ) return jsonResponse({ error: 'Vérifie les informations du tournoi.' }, 400)

      const roster = await getRoster()
      const rosterNumbers = new Set(roster.players.map((player) => player.number))
      const convokedPlayers = normalizePlayerNumberList(body.convokedPlayers).filter((n) => rosterNumbers.has(n))

      const updated = await updateTournament(tournamentId, (current) => ({
        ...current,
        name,
        surface,
        team,
        address,
        city,
        location,
        meetingTime,
        startDate,
        endDate,
        periods,
        minutesPerPeriod,
        playersOnPitch: getTournamentPlayersOnPitch(surface),
        convokedPlayers,
        finalRanking,
      }))
      if (firstMatchId) {
        await updateTournamentMatch(tournamentId, firstMatchId, (current) => {
          if (current.mode !== 'pending') {
            throw new TournamentInputError('L’heure ne peut plus être modifiée après le début du match.', 409)
          }
          return { ...current, kickoffTime: firstMatchTime }
        })
      }
      if (agendaEventId || meetingTime || firstMatchTime) {
        await syncTournamentFirstKickoff(updated, firstMatchTime, agendaEventId, meetingTime)
      }
      return jsonResponse({ ok: true, tournament: updated })
    }

    if (body.action === 'updateConvocations') {
      const tournamentId = typeof body.tournamentId === 'string' ? body.tournamentId : ''
      if (!/^[0-9a-f-]{36}$/i.test(tournamentId) || !Array.isArray(body.convokedPlayers)) {
        return jsonResponse({ error: 'Sélection de joueurs invalide.' }, 400)
      }
      const roster = await getRoster()
      const rosterNumbers = new Set(roster.players.map((player) => player.number))
      const numbers = body.convokedPlayers
      if (
        numbers.length > rosterNumbers.size ||
        numbers.some((value) => typeof value !== 'number' || !Number.isSafeInteger(value) || !rosterNumbers.has(value)) ||
        new Set(numbers).size !== numbers.length
      ) {
        return jsonResponse({ error: 'Vérifie les joueurs sélectionnés.' }, 400)
      }
      const updated = await updateTournament(tournamentId, (current) => ({
        ...current,
        convokedPlayers: numbers as number[],
      }))
      return jsonResponse({ ok: true, tournament: updated })
    }

    if (body.action === 'delete') {
      const tournamentId = typeof body.tournamentId === 'string' ? body.tournamentId : ''
      if (!/^[0-9a-f-]{36}$/i.test(tournamentId)) {
        return jsonResponse({ error: 'Tournoi invalide.' }, 400)
      }
      const deleted = await deleteTournament(tournamentId)
      if (!deleted) return jsonResponse({ error: 'Tournoi introuvable. Actualise la page.' }, 404)
      return jsonResponse({ ok: true })
    }

    if (body.action === 'addMatch') {
      const tournamentId = typeof body.tournamentId === 'string' ? body.tournamentId : ''
      const requestedTeam = body.team === 'E1' || body.team === 'E2' ? body.team : null
      const date = typeof body.date === 'string' ? normalizeDate(body.date) : ''
      const stage = typeof body.stage === 'string' ? body.stage.trim() : 'Poule'
      const kickoffTime = typeof body.kickoffTime === 'string' ? body.kickoffTime.trim() : ''
      const opponent = typeof body.opponent === 'string' ? body.opponent.trim() : ''
      const periods = body.periods
      const minutesPerPeriod = body.minutesPerPeriod

      if (
        !tournamentId || !date || !opponent || opponent.length > 100 || stage.length > 60 ||
        !isValidKickoffTime(kickoffTime) || !isValidPeriods(periods) || !isValidMinutesPerPeriod(minutesPerPeriod)
      ) {
        return jsonResponse({ error: 'Vérifie l’adversaire, la date, la phase et la durée du match.' }, 400)
      }

      const tournaments = await getTournaments()
      const tournament = tournaments.find((item) => item.id === tournamentId)
      if (!tournament) return jsonResponse({ error: 'Tournoi introuvable. Actualise la page.' }, 404)
      const team = requestedTeam ?? (tournament.team === 'both' ? null : tournament.team)
      if (!team || (tournament.team !== 'both' && team !== tournament.team)) {
        return jsonResponse({ error: 'Choisis l’équipe du match.' }, 400)
      }
      if (date < tournament.startDate || date > tournament.endDate) {
        return jsonResponse({ error: 'La date du match doit être comprise dans les dates du tournoi.' }, 400)
      }

      const created = await addTournamentMatch({
        tournamentId,
        date,
        team,
        stage: stage || 'Poule',
        kickoffTime,
        opponent,
        periods,
        minutesPerPeriod,
      })
      const tournamentAfterAdd = (await getTournaments({ cacheForSeconds: 0 })).find((item) => item.id === tournamentId)
      if (tournamentAfterAdd && isFirstTournamentMatch(tournamentAfterAdd, created.id)) {
        await syncTournamentFirstKickoff(tournamentAfterAdd, created.kickoffTime)
      }
      return jsonResponse({ ok: true, match: created }, 201)
    }

    if (body.action === 'updateMatch') {
      const tournamentId = typeof body.tournamentId === 'string' ? body.tournamentId : ''
      const matchId = typeof body.matchId === 'string' ? body.matchId : ''
      const date = typeof body.date === 'string' ? normalizeDate(body.date) : ''
      const stage = typeof body.stage === 'string' ? body.stage.trim() : ''
      const kickoffTime = typeof body.kickoffTime === 'string' ? body.kickoffTime.trim() : ''
      const opponent = typeof body.opponent === 'string' ? body.opponent.trim() : ''
      const periods = body.periods
      const minutesPerPeriod = body.minutesPerPeriod
      const goalsFor = body.goalsFor === null || body.goalsFor === undefined || body.goalsFor === ''
        ? null
        : Number(body.goalsFor)
      const goalsAgainst = body.goalsAgainst === null || body.goalsAgainst === undefined || body.goalsAgainst === ''
        ? null
        : Number(body.goalsAgainst)

      if (
        !tournamentId || !matchId || !date || !opponent || opponent.length > 100 || stage.length > 60 ||
        !isValidKickoffTime(kickoffTime) || !isValidPeriods(periods) || !isValidMinutesPerPeriod(minutesPerPeriod)
      ) {
        return jsonResponse({ error: 'Vérifie les informations du match.' }, 400)
      }
      if ((goalsFor === null) !== (goalsAgainst === null)) {
        return jsonResponse({ error: 'Saisis les deux scores ou laisse les deux vides.' }, 400)
      }
      if (
        goalsFor !== null &&
        (!Number.isSafeInteger(goalsFor) || goalsFor < 0 || goalsFor > 99 ||
          !Number.isSafeInteger(goalsAgainst) || goalsAgainst === null || goalsAgainst < 0 || goalsAgainst > 99)
      ) {
        return jsonResponse({ error: 'Le score doit contenir des nombres entiers positifs.' }, 400)
      }

      const shootout = parseShootout(body.shootout)
      if (shootout && (goalsFor === null || goalsAgainst === null || goalsFor !== goalsAgainst)) {
        return jsonResponse({ error: 'Les tirs au but ne s’appliquent qu’en cas de match nul.' }, 400)
      }

      const roster = await getRoster()
      const rosterNumbers = new Set(roster.players.map((player) => player.number))
      const players = parsePlayerMatchStats(body.players, rosterNumbers)
      const playedPlayers = normalizePlayerNumberList(body.playedPlayers).filter((n) => rosterNumbers.has(n))
      // Composition : absente des anciens envois, elle reste alors inchangée.
      const hasLineup = Array.isArray(body.starters) && Array.isArray(body.substitutes)
      const starters = normalizePlayerNumberList(body.starters).filter((n) => rosterNumbers.has(n))
      const substitutes = normalizePlayerNumberList(body.substitutes).filter((n) => rosterNumbers.has(n))
      if (starters.some((n) => substitutes.includes(n))) {
        return jsonResponse({ error: 'Un joueur ne peut pas être à la fois titulaire et remplaçant.' }, 400)
      }
      if (starters.length === 0 && substitutes.length > 0) {
        return jsonResponse({ error: 'Choisis les titulaires avant les remplaçants.' }, 400)
      }

      if (goalsFor !== null) {
        const attributedGoals = players.reduce((sum, player) => sum + player.goals, 0)
        if (attributedGoals > goalsFor) {
          return jsonResponse({
            error: `La somme des buts par joueur (${attributedGoals}) dépasse le score ESG (${goalsFor}).`,
          }, 400)
        }
      }

      const updated = await updateTournamentMatch(tournamentId, matchId, (current, tournament) => {
        if (date < tournament.startDate || date > tournament.endDate) {
          throw new TournamentInputError('La date du match doit être comprise dans les dates du tournoi.')
        }
        const isCompletedLive = Boolean(current.liveSession?.completed)
        const isLiveRunning = Boolean(current.liveSession && !current.liveSession.completed && current.liveSession.phase !== 'ready')
        // La composition n'est enregistrée que hors direct lancé, ou lors d'une correction manuelle d'un direct terminé.
        const storesLineup = hasLineup && (isCompletedLive ? body.editStats === true : !isLiveRunning)
        if (hasLineup && isLiveRunning) {
          throw new TournamentInputError('Le direct de ce match est lancé : modifie la composition depuis le direct.', 409)
        }
        if (storesLineup && starters.length > tournament.playersOnPitch) {
          throw new TournamentInputError(`Ce tournoi autorise au maximum ${tournament.playersOnPitch} titulaires sur le terrain.`)
        }
        if (isCompletedLive) {
          // If the match was recorded via Live, preserve live stats unless user explicitly switched to manual edit
          const nextMode = body.editStats === true ? 'manual' : current.mode
          return {
            ...current,
            date,
            stage: stage || 'Poule',
            kickoffTime,
            opponent,
            periods,
            minutesPerPeriod,
            goalsFor,
            goalsAgainst,
            shootout,
            ...(body.editStats === true ? {
              players,
              playedPlayers,
              ...(storesLineup ? { starters, substitutes } : {}),
              liveSession: null,
              mode: goalsFor !== null ? 'manual' : 'pending',
            } : { mode: nextMode }),
          }
        }

        // Un direct préparé mais pas lancé suit la composition saisie.
        const lineup = storesLineup ? { starters, substitutes } : null
        return {
          ...current,
          date,
          stage: stage || 'Poule',
          kickoffTime,
          opponent,
          periods,
          minutesPerPeriod,
          goalsFor,
          goalsAgainst,
          shootout,
          playedPlayers,
          players,
          ...(lineup ?? {}),
          ...(lineup && current.liveSession ? { liveSession: { ...current.liveSession, ...lineup } } : {}),
          mode: goalsFor !== null ? 'manual' : 'pending',
        }
      })

      const tournamentAfterUpdate = (await getTournaments({ cacheForSeconds: 0 })).find((item) => item.id === tournamentId)
      if (tournamentAfterUpdate && isFirstTournamentMatch(tournamentAfterUpdate, matchId)) {
        await syncTournamentFirstKickoff(tournamentAfterUpdate, updated.kickoffTime)
      }

      return jsonResponse({ ok: true, match: updated })
    }

    if (body.action === 'deleteMatch') {
      const tournamentId = typeof body.tournamentId === 'string' ? body.tournamentId : ''
      const matchId = typeof body.matchId === 'string' ? body.matchId : ''
      if (!tournamentId || !matchId) {
        return jsonResponse({ error: 'Match invalide.' }, 400)
      }
      const deleted = await deleteTournamentMatch(tournamentId, matchId)
      if (!deleted) return jsonResponse({ error: 'Match introuvable. Actualise la page.' }, 404)
      return jsonResponse({ ok: true })
    }

    if (body.action === 'addMatches') {
      const tournamentId = typeof body.tournamentId === 'string' ? body.tournamentId : ''
      if (!tournamentId || !Array.isArray(body.matches) || !body.matches.every(isMatchReference)) {
        return jsonResponse({ error: 'Sélection de matchs invalide.' }, 400)
      }
      const tournaments = await getTournaments()
      const tournament = tournaments.find((item) => item.id === tournamentId)
      if (!tournament) return jsonResponse({ error: 'Tournoi introuvable. Actualise la page.' }, 404)
      const { entries } = await getMatchResults()
      const references = body.matches.map((value) => ({
        ...value,
        date: normalizeDate(value.date),
      })) as Array<{ date: string; team: 'E1' | 'E2'; slotColumn: number }>
      if (references.some((item) => (tournament.team !== 'both' && item.team !== tournament.team) || item.date < tournament.startDate || item.date > tournament.endDate)) {
        return jsonResponse({ error: 'Les matchs doivent appartenir à la même équipe et aux dates du tournoi.' }, 400)
      }
      const availableKeys = new Set(entries
        .filter((entry) => entry.resultLabel !== 'Annulé')
        .map((entry) => tournamentMatchKey({ date: normalizeDate(entry.date), team: entry.team, slotColumn: entry.slotColumn })))
      if (references.some((item) => !availableKeys.has(tournamentMatchKey(item)))) {
        return jsonResponse({ error: 'Un match sélectionné n’existe plus dans le calendrier. Actualise la page.' }, 409)
      }
      const addedMatches = await addTournamentMatches(tournamentId, references)
      return jsonResponse({ ok: true, matches: addedMatches })
    }

    return jsonResponse({ error: 'Action de tournoi inconnue.' }, 400)
  } catch (error) {
    if (error instanceof TournamentInputError) {
      return jsonResponse({ error: error.message }, error.status)
    }
    console.error('Erreur d’enregistrement du tournoi:', error)
    const rateLimited = error instanceof Error && error.message.includes('(429)')
    return jsonResponse({
      error: rateLimited
        ? 'Google Sheets est temporairement saturé. Réessaie dans quelques instants.'
        : error instanceof Error ? error.message : 'Impossible d’enregistrer le tournoi.',
    }, rateLimited ? 429 : 500)
  }
}
