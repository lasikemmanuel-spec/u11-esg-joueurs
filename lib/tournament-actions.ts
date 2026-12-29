import { getMatchLineups } from '@/lib/match-lineups'
import { getMatchResults } from '@/lib/match-results'
import { getSavedLiveMatches } from '@/lib/live-match-store'
import { getRoster } from '@/lib/players'
import { getTeamPlanningEvents, saveTeamPlanningEvent } from '@/lib/team-planning'
import {
  findTournamentPlanningEvent,
  getAgendaEventTimes,
  isTournamentImported,
  tournamentFromAgendaEvent,
} from '@/lib/tournament-agenda'
import { buildTournamentDashboard, isCalendarLinkedMatch } from '@/lib/tournament-dashboard'
import {
  isUuid,
  isValidConvocationList,
  isValidKickoffTime,
  normalizeDate,
  parseTournamentDetails,
  rosterPlayerList,
  stringField,
  TournamentInputError,
  type RequestBody,
} from '@/lib/tournament-request'
import {
  addTournamentMatches,
  createTournament,
  deleteTournament,
  getTournaments,
  updateTournament,
  updateTournamentMatch,
} from '@/lib/tournaments-store'
import {
  getTournamentPlayersOnPitch,
  tournamentMatchKey,
  type Tournament,
  normalizeGuests,
  type TournamentGuest,
} from '@/lib/tournaments-shared'

/** Réponse d'une action : corps JSON et code HTTP (200 par défaut). */
export type TournamentActionResult = { body: object; status?: number }

export function actionError(error: string, status = 400): TournamentActionResult {
  return { body: { error }, status }
}

export async function getRosterNumbers(guests: TournamentGuest[] = []) {
  const roster = await getRoster()
  return new Set([...roster.players, ...guests].map((player) => player.number))
}

/** Écran des tournois : tournois, tournois de l'Agenda à importer et matchs du calendrier disponibles. */
export async function loadTournamentDashboard() {
  const [tournaments, results, sessions, planningEvents] = await Promise.all([
    getTournaments({ cacheForSeconds: 15 }),
    getMatchResults(),
    getSavedLiveMatches({ cacheForSeconds: 5 }),
    getTeamPlanningEvents({ cacheForSeconds: 30 }),
  ])
  // Les compositions ne servent qu'aux anciens matchs rattachés au calendrier.
  const lineups = tournaments.some((tournament) => tournament.matches.some(isCalendarLinkedMatch))
    ? await getMatchLineups(results.entries, { cacheForSeconds: 30 })
    : []
  return buildTournamentDashboard({ tournaments, entries: results.entries, sessions, planningEvents, lineups })
}

/** Reporte l'heure du premier match (et le rendez-vous) sur l'événement du tournoi dans l'Agenda. */
export async function syncTournamentFirstKickoff(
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
  await saveTeamPlanningEvent({
    ...event,
    ...getAgendaEventTimes(event, kickoffTime),
    ...(meetingTime !== undefined ? { meetingTime } : {}),
  }, 'update')
}

/** Crée le tournoi d'un événement de l'Agenda (un par équipe) et y rattache les matchs du calendrier à ces dates. */
export async function importAgendaTournament(body: RequestBody): Promise<TournamentActionResult> {
  const eventId = stringField(body, 'eventId')
  if (!isUuid(eventId)) return actionError('Événement Agenda invalide.')
  const event = (await getTeamPlanningEvents()).find((item) => item.id === eventId)
  if (!event || event.type !== 'tournament' || !['E1', 'E2', 'both'].includes(event.team)) {
    return actionError('Tournoi introuvable dans l’Agenda. Actualise la page.', 404)
  }
  const currentTournaments = await getTournaments()
  const { entries } = await getMatchResults()
  const alreadyLinked = new Set(
    currentTournaments.flatMap((item) => item.matches.filter(isCalendarLinkedMatch).map(tournamentMatchKey)),
  )
  const teams: Array<Tournament['team']> = event.team === 'both' ? ['both'] : [event.team as 'E1' | 'E2']
  const created: Tournament[] = []
  for (const team of teams) {
    if (isTournamentImported(currentTournaments, team, event)) continue
    const tournament = tournamentFromAgendaEvent(event, team, crypto.randomUUID(), new Date().toISOString())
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
  if (created.length === 0) return actionError('Ce tournoi est déjà présent dans l’onglet Tournois.', 409)
  return { body: { ok: true, tournaments: created }, status: 201 }
}

export async function createTournamentFromRequest(body: RequestBody): Promise<TournamentActionResult> {
  const details = parseTournamentDetails(body)
  if (!details) return actionError('Vérifie le nom, le lieu, les dates, l’équipe et le format du tournoi.')
  const rosterNumbers = await getRosterNumbers()
  const tournament: Tournament = {
    id: crypto.randomUUID(),
    ...details,
    playersOnPitch: getTournamentPlayersOnPitch(details.surface),
    convokedPlayers: rosterPlayerList(body.convokedPlayers, rosterNumbers),
    createdAt: new Date().toISOString(),
  }
  await createTournament(tournament)
  return { body: { ok: true, tournament }, status: 201 }
}

/** Modifie le tournoi, l'heure de son premier match encore à jouer, et répercute les horaires dans l'Agenda. */
export async function updateTournamentFromRequest(body: RequestBody): Promise<TournamentActionResult> {
  const tournamentId = stringField(body, 'tournamentId')
  const firstMatchId = stringField(body, 'firstMatchId')
  const firstMatchTime = typeof body.firstMatchTime === 'string' ? body.firstMatchTime.trim() : ''
  const agendaEventId = stringField(body, 'agendaEventId')
  const details = parseTournamentDetails(body)
  if (!tournamentId || !details || !isValidKickoffTime(firstMatchTime)) {
    return actionError('Vérifie les informations du tournoi.')
  }

  const rosterNumbers = await getRosterNumbers()
  const updated = await updateTournament(tournamentId, (current) => ({
    ...current,
    ...details,
    playersOnPitch: getTournamentPlayersOnPitch(details.surface),
    convokedPlayers: rosterPlayerList(body.convokedPlayers,
      new Set([...rosterNumbers, ...(current.guests ?? []).map((guest) => guest.number)])),
  }))
  if (firstMatchId) {
    await updateTournamentMatch(tournamentId, firstMatchId, (current) => {
      if (current.mode !== 'pending') {
        throw new TournamentInputError('L’heure ne peut plus être modifiée après le début du match.', 409)
      }
      return { ...current, kickoffTime: firstMatchTime }
    })
  }
  if (agendaEventId || details.meetingTime || firstMatchTime) {
    await syncTournamentFirstKickoff(updated, firstMatchTime, agendaEventId, details.meetingTime)
  }
  return { body: { ok: true, tournament: updated } }
}

export async function updateTournamentConvocations(body: RequestBody): Promise<TournamentActionResult> {
  const tournamentId = stringField(body, 'tournamentId')
  if (!isUuid(tournamentId) || !Array.isArray(body.convokedPlayers)) {
    return actionError('Sélection de joueurs invalide.')
  }
  const guests = body.guests === undefined ? undefined : normalizeGuests(body.guests)
  const rosterNumbers = await getRosterNumbers(guests)
  const numbers = body.convokedPlayers
  if (!isValidConvocationList(numbers, rosterNumbers)) return actionError('Vérifie les joueurs sélectionnés.')
  const updated = await updateTournament(tournamentId, (current) => ({
    ...current,
    convokedPlayers: numbers,
    ...(guests ? { guests } : {}),
  }))
  return { body: { ok: true, tournament: updated } }
}

/** Termine le tournoi, ou le rouvre en cas d'erreur. Ne change rien d'autre. */
export async function setTournamentFinished(body: RequestBody): Promise<TournamentActionResult> {
  const tournamentId = stringField(body, 'tournamentId')
  const { finished } = body
  if (!isUuid(tournamentId) || typeof finished !== 'boolean') return actionError('Tournoi invalide.')
  const updated = await updateTournament(tournamentId, (current) => ({ ...current, finished }))
  return { body: { ok: true, tournament: updated } }
}

export async function deleteTournamentFromRequest(body: RequestBody): Promise<TournamentActionResult> {
  const tournamentId = stringField(body, 'tournamentId')
  if (!isUuid(tournamentId)) return actionError('Tournoi invalide.')
  const deleted = await deleteTournament(tournamentId)
  if (!deleted) return actionError('Tournoi introuvable. Actualise la page.', 404)
  return { body: { ok: true } }
}
