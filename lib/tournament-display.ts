import type { Convocation } from '@/lib/convocations'
import type { PublicPlayer } from '@/lib/players'
import {
  tournamentMatchKey,
  type TournamentDashboardData,
  type TournamentLiveTarget,
  type TournamentMatchProgress,
  type TournamentPlayerMatchStat,
} from '@/lib/tournaments-shared'

export type TournamentItem = TournamentDashboardData['tournaments'][number]
export type TournamentTeam = TournamentItem['team']
export type CalendarMatch = TournamentDashboardData['availableMatches'][number]

/** Ce que la fenêtre d'un match envoie à l'écran des tournois pour l'enregistrer. */
export type TournamentMatchFormPayload = {
  matchId?: string
  team: 'E1' | 'E2'
  date: string
  stage: string
  kickoffTime: string
  opponent: string
  periods: 1 | 2 | 3
  minutesPerPeriod: number
  goalsFor: number | null
  goalsAgainst: number | null
  shootout: { goalsFor: number; goalsAgainst: number } | null
  playedPlayers: number[]
  /** Absents quand un direct lancé garde sa propre composition. */
  starters?: number[]
  substitutes?: number[]
  players: TournamentPlayerMatchStat[]
  editStats?: boolean
}

/** Date du jour au format AAAA-MM-JJ, dans le fuseau de l'appareil. */
export function todayKey(now = new Date()) {
  const date = new Date(now)
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset())
  return date.toISOString().slice(0, 10)
}

export function addDays(isoDate: string, days: number) {
  const date = new Date(`${isoDate}T12:00:00`)
  if (Number.isNaN(date.getTime())) return isoDate
  date.setDate(date.getDate() + days)
  return date.toISOString().slice(0, 10)
}

function formatIsoDate(value: string, options: Intl.DateTimeFormatOptions) {
  const parts = value.split('-').map(Number)
  if (parts.length !== 3 || parts.some(Number.isNaN)) return value
  return new Date(parts[0], parts[1] - 1, parts[2], 12).toLocaleDateString('fr-FR', options)
}

/** « 20 déc. 2026 » */
export function displayDate(value: string) {
  return formatIsoDate(value, { day: 'numeric', month: 'short', year: 'numeric' })
}

/** « dim. 20 déc. » */
export function displayShortDate(value: string) {
  return formatIsoDate(value, { weekday: 'short', day: 'numeric', month: 'short' })
}

/** Convertit une date AAAA-MM-JJ ou JJ/MM/AAAA en AAAA-MM-JJ, ou '' si elle est illisible. */
export function normalizeDate(value: string) {
  const iso = value.trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/)
  if (iso) return `${iso[1]}-${iso[2].padStart(2, '0')}-${iso[3].padStart(2, '0')}`
  const french = value.trim().match(/^(\d{1,2})[/. -](\d{1,2})[/. -](\d{4})$/)
  if (french) return `${french[3]}-${french[2].padStart(2, '0')}-${french[1].padStart(2, '0')}`
  return ''
}

export function teamLabel(team: TournamentTeam) {
  return team === 'E1' ? 'Équipe 1' : team === 'E2' ? 'Équipe 2' : 'Groupe U11 · E1 + E2'
}

export function surfaceLabel(surface: TournamentItem['surface']) {
  return surface === 'indoor' ? 'Salle · 5 sur le terrain' : 'Extérieur · 8 sur le terrain'
}

/** Jours couverts par le tournoi, 14 au maximum. */
export function listTournamentDays(startDate: string, endDate: string): string[] {
  const start = new Date(`${startDate}T12:00:00`)
  const end = new Date(`${endDate}T12:00:00`)
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) return [startDate]
  const days: string[] = []
  const cursor = new Date(start)
  while (cursor <= end && days.length < 14) {
    days.push(cursor.toISOString().slice(0, 10))
    cursor.setDate(cursor.getDate() + 1)
  }
  return days
}

/** Nom affiché dans les fenêtres : « Camille Test », ou « N° 7 » hors effectif. */
export function playerFullName(player: Pick<PublicPlayer, 'firstName' | 'lastName'> | undefined, number: number) {
  return player ? player.firstName : `N° ${number}`
}

/** Nom affiché sur les cartes de tournoi : « Camille Test », ou « N°7 » hors effectif. */
export function rosterName(player: Pick<PublicPlayer, 'firstName' | 'lastName'> | undefined, number: number) {
  return player ? player.firstName : `N°${number}`
}

/** Nom court : « Camille T. », ou « N°7 » hors effectif. */
export function shortRosterName(player: Pick<PublicPlayer, 'firstName' | 'lastName'> | undefined, number: number) {
  return player ? player.firstName : `N°${number}`
}

export function comparePlayersByName(a: Pick<PublicPlayer, 'firstName' | 'lastName'>, b: Pick<PublicPlayer, 'firstName' | 'lastName'>) {
  return a.firstName.localeCompare(b.firstName, 'fr-FR') || a.lastName.localeCompare(b.lastName, 'fr-FR')
}

/** Numéros triés par prénom, puis par numéro quand le joueur n'est pas dans l'effectif. */
export function sortNumbersByFirstName(numbers: Iterable<number>, playerMap: Map<number, PublicPlayer>) {
  return [...numbers].sort((a, b) => {
    const pa = playerMap.get(a)
    const pb = playerMap.get(b)
    return (pa?.firstName ?? '').localeCompare(pb?.firstName ?? '', 'fr-FR') || a - b
  })
}

/** Tournois à venir d'abord (du plus proche au plus lointain), puis les tournois passés (du plus récent au plus ancien). */
export function sortTournamentsForDisplay<T extends Pick<TournamentItem, 'startDate' | 'endDate'>>(tournaments: T[], today = todayKey()) {
  return [...tournaments].sort((a, b) => {
    const aUpcoming = a.endDate >= today
    const bUpcoming = b.endDate >= today
    if (aUpcoming !== bUpcoming) return aUpcoming ? -1 : 1
    return aUpcoming
      ? a.startDate.localeCompare(b.startDate)
      : b.endDate.localeCompare(a.endDate)
  })
}

/** Victoires, nuls et défaites du tournoi ; hasPlayedMatch est faux tant qu'aucun score n'est saisi. */
export function getTournamentRecord(matches: Pick<TournamentMatchProgress, 'resultLabel' | 'goalsFor'>[]) {
  return {
    wins: matches.filter((match) => match.resultLabel.startsWith('Victoire')).length,
    draws: matches.filter((match) => match.resultLabel === 'Nul').length,
    losses: matches.filter((match) => match.resultLabel.startsWith('Défaite')).length,
    hasPlayedMatch: matches.some((match) => match.goalsFor !== null),
  }
}

/** Matchs du calendrier qu'on peut encore rattacher au tournoi : bonne équipe, dans les dates, pas déjà liés. */
export function getAttachableCalendarMatches(
  tournament: Pick<TournamentItem, 'team' | 'startDate' | 'endDate' | 'matches'>,
  availableMatches: CalendarMatch[],
) {
  const linkedKeys = new Set(
    tournament.matches.filter((match) => match.slotColumn >= 2).map(tournamentMatchKey),
  )
  return availableMatches.filter(
    (match) =>
      (tournament.team === 'both' || match.team === tournament.team) &&
      match.date >= tournament.startDate &&
      match.date <= tournament.endDate &&
      !linkedKeys.has(tournamentMatchKey(match)),
  )
}

/** Premier match du tournoi dans l'ordre des dates puis des numéros. */
export function findFirstMatch<T extends Pick<TournamentMatchProgress, 'date' | 'matchNumber'>>(matches: T[]): T | undefined {
  return [...matches].sort((a, b) => a.date.localeCompare(b.date) || a.matchNumber - b.matchNumber)[0]
}

/**
 * Matchs regroupés par jour, avec tous les jours du tournoi même sans match.
 * Un match resté hors des dates du tournoi garde son propre jour pour ne pas disparaître.
 */
export function groupMatchesByDay<T extends Pick<TournamentMatchProgress, 'date'>>(
  tournament: Pick<TournamentItem, 'startDate' | 'endDate'>,
  matches: T[],
) {
  const tournamentDays = listTournamentDays(tournament.startDate, tournament.endDate)
  const days = [...new Set([...tournamentDays, ...matches.map((match) => match.date)])].sort()
  return days.map((date) => ({
    date,
    inTournament: date >= tournament.startDate && date <= tournament.endDate,
    matches: matches.filter((match) => match.date === date),
  }))
}

/** Vrai si la compo est faite et contient tous les convoqués ; sinon il faut la revoir avant le direct. */
export function isLineupReady(
  match: Pick<TournamentMatchProgress, 'starters' | 'substitutes'>,
  convokedPlayers: number[],
) {
  const squad = new Set([...match.starters, ...match.substitutes])
  return match.starters.length > 0 && convokedPlayers.every((number) => squad.has(number))
}

/** Dernière composition saisie avant ce match (ou avant un nouveau match), pour la proposer à nouveau. */
export function findPreviousLineup(
  matches: Pick<TournamentMatchProgress, 'id' | 'starters' | 'substitutes'>[],
  matchId: string | null,
) {
  const found = matchId ? matches.findIndex((match) => match.id === matchId) : -1
  const index = found === -1 ? matches.length : found
  for (let i = index - 1; i >= 0; i -= 1) {
    const candidate = matches[i]
    if (candidate.starters.length > 0) {
      return { starters: candidate.starters, substitutes: candidate.substitutes }
    }
  }
  return null
}

/** Joueurs convoqués ou présents dans le calendrier des matchs entre ces dates, pour cette équipe. */
export function findCalledPlayers(
  convocations: Pick<Convocation, 'number' | 'matches'>[],
  { startDate, endDate, team }: { startDate: string; endDate: string; team: TournamentTeam },
) {
  const calledNumbers: number[] = []
  for (const player of convocations) {
    const entry = player.matches.find((match) => {
      const key = normalizeDate(match.date)
      return key >= startDate &&
        key <= endDate &&
        (match.status === 'called' || match.status === 'present') &&
        (!match.team || team === 'both' || match.team.includes(team))
    })
    if (entry) calledNumbers.push(player.number)
  }
  return calledNumbers
}

/** Texte du score : « 2 – 1 (TAB 3–2) », « En direct » ou « À jouer ». */
export function formatMatchScore(match: Pick<TournamentMatchProgress, 'goalsFor' | 'goalsAgainst' | 'shootout' | 'isLiveInProgress'>) {
  if (match.goalsFor !== null && match.goalsAgainst !== null) {
    const shootout = match.shootout ? ` (TAB ${match.shootout.goalsFor}–${match.shootout.goalsAgainst})` : ''
    return `${match.goalsFor} – ${match.goalsAgainst}${shootout}`
  }
  return match.isLiveInProgress ? 'En direct' : 'À jouer'
}

/** Ce qu'il faut à l'écran du match en direct pour ouvrir ce match de tournoi. */
export function buildLiveTarget(
  tournament: Pick<TournamentItem, 'id' | 'name' | 'location' | 'surface' | 'playersOnPitch' | 'guests'>,
  match: TournamentMatchProgress,
  starters = match.starters,
  substitutes = match.substitutes,
): TournamentLiveTarget {
  return {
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
    starters,
    substitutes,
    ...(tournament.guests?.length ? { guests: tournament.guests } : {}),
  }
}
