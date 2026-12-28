import type { PlanningCardEvent } from '@/lib/team-planning-match-events'
import type { PlanningEvent } from '@/lib/team-planning-shared'
import {
  getTournamentPlayersOnPitch,
  type Tournament,
  type TournamentMatch,
} from '@/lib/tournaments-shared'

type TournamentTeam = Tournament['team']

/** Nom de tournoi comparable : sans parenthèses, accents, casse ni ponctuation. */
export function normalizedTournamentName(value: string) {
  return value
    .replace(/\s*\([^)]*\)/g, '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('fr-FR')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

/** Événement de l'Agenda correspondant au tournoi : même nom de préférence, sinon le seul candidat aux mêmes dates. */
export function findTournamentPlanningEvent(
  events: PlanningEvent[],
  tournament: Pick<Tournament, 'name' | 'team' | 'startDate' | 'endDate'>,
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

/** Le tournoi de cette équipe a déjà été créé à partir de cet événement de l'Agenda. */
export function isTournamentImported(tournaments: Tournament[], team: TournamentTeam, event: PlanningEvent) {
  return tournaments.some((tournament) =>
    (tournament.team === team || tournament.team === 'both') &&
    tournament.startDate === event.date &&
    tournament.endDate === event.endDate &&
    tournament.name.toLocaleLowerCase('fr-FR') === event.title.toLocaleLowerCase('fr-FR'),
  )
}

/** Tournois de l'Agenda qui n'ont pas encore été créés pour chacune de leurs équipes. */
export function getAgendaTournamentsToImport(
  events: PlanningEvent[],
  tournaments: Tournament[],
) {
  return events
    .filter((event) => event.type === 'tournament' && (event.team === 'E1' || event.team === 'E2' || event.team === 'both'))
    .filter((event) => {
      const eventTeams: TournamentTeam[] = event.team === 'both' ? ['E1', 'E2'] : [event.team as 'E1' | 'E2']
      return !eventTeams.every((team) => isTournamentImported(tournaments, team, event))
    })
    .map((event) => ({
      id: event.id,
      title: event.title,
      team: event.team as TournamentTeam,
      date: event.date,
      endDate: event.endDate,
      location: event.location,
      tournamentFormat: event.tournamentFormat,
    }))
}

/** Tournoi créé depuis un événement de l'Agenda : format lu dans les notes (« 2 périodes de 15 min »), sinon celui de la surface. */
export function tournamentFromAgendaEvent(
  event: PlanningEvent,
  team: TournamentTeam,
  id: string,
  createdAt: string,
): Tournament {
  const surface = event.tournamentFormat === 'football8' ? 'outdoor' : 'indoor'
  const noteFormat = event.notes.match(/(1|2|3)\s+périodes?\s+de\s+(\d{1,2})\s+min/i)
  return {
    id,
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
    createdAt,
  }
}

/**
 * Horaires de l'événement de l'Agenda une fois l'heure du premier match connue.
 * Sur une seule journée, si la fin tombe avant le début, elle est repoussée d'une heure (au plus tard 23:59).
 */
export function getAgendaEventTimes(event: Pick<PlanningEvent, 'date' | 'endDate' | 'startTime' | 'endTime'>, kickoffTime: string) {
  const startTime = kickoffTime || event.startTime
  const [hour, minute] = startTime.split(':').map(Number)
  const endTime = event.date === event.endDate && event.endTime <= startTime
    ? `${String(Math.min(23, hour + 1)).padStart(2, '0')}:${String(hour >= 23 ? 59 : minute).padStart(2, '0')}`
    : event.endTime
  return { startTime, endTime }
}

/** Tournois créés dans l'onglet Tournois sans événement dans l'Agenda, présentés comme des événements. */
export function getTournamentsMissingFromAgenda(tournaments: Tournament[], events: PlanningEvent[]): PlanningCardEvent[] {
  return tournaments
    .filter((tournament) => !findTournamentPlanningEvent(events, tournament))
    .map((tournament) => ({
      id: tournament.id,
      source: 'tournament',
      type: 'tournament',
      tournamentFormat: tournament.surface === 'indoor' ? 'futsal' : 'football8',
      team: tournament.team,
      title: tournament.name,
      date: tournament.startDate,
      endDate: tournament.endDate,
      meetingTime: tournament.meetingTime ?? '',
      startTime: tournament.startTime ?? '',
      endTime: tournament.endTime ?? '',
      location: tournament.location,
      notes: '',
      status: 'confirmed',
    }))
}

export function isFirstTournamentMatch(tournament: { matches: TournamentMatch[] }, matchId: string) {
  const firstMatch = [...tournament.matches].sort((a, b) => a.date.localeCompare(b.date) || a.matchNumber - b.matchNumber)[0]
  return firstMatch?.id === matchId
}
