import type { PublicPlayer } from '@/lib/players'
import type { LiveMatchSession } from '@/lib/live-match-shared'

export type TournamentSurface = 'indoor' | 'outdoor'

export const TOURNAMENT_STAGE_PRESETS = [
  'Poule',
  'Barrage',
  'Quart de finale',
  'Demi-finale',
  'Petite finale',
  'Finale',
  'Match de classement',
] as const

/** `both` : le joueur dépanne et joue dans les deux équipes. */
export type PlayerTeams = Record<number, 'E1' | 'E2' | 'both'>

/** Joueur ajouté à un tournoi alors qu'il n'est pas dans l'effectif. */
export type TournamentGuest = { number: number; name: string }

/** Les numéros des joueurs ajoutés sont hors de la plage des numéros de l'effectif. */
export const FIRST_GUEST_NUMBER = 900000

export type Tournament = {
  id: string
  name: string
  team: 'E1' | 'E2' | 'both'
  surface: TournamentSurface
  address: string
  city: string
  location: string
  meetingTime?: string
  startTime?: string
  endTime?: string
  agendaEventId?: string
  startDate: string
  endDate: string
  periods: 1 | 2 | 3
  minutesPerPeriod: number
  playersOnPitch: 5 | 8
  convokedPlayers: number[]
  /** Groupe E1 + E2 : l'équipe de chaque convoqué, par numéro de joueur. */
  playerTeams?: PlayerTeams
  guests?: TournamentGuest[]
  finalRanking: string
  createdAt: string
}

export type TournamentPlayerMatchStat = {
  number: number
  minutes: number
  seconds?: number
  goals: number
  assists: number
}

export type TournamentMatchShootout = {
  goalsFor: number
  goalsAgainst: number
}

export type TournamentMatchMode = 'pending' | 'manual' | 'live'

export type TournamentMatch = {
  id: string
  tournamentId: string
  matchNumber: number
  date: string
  team: 'E1' | 'E2'
  slotColumn: number
  stage: string
  kickoffTime: string
  opponent: string
  periods: 1 | 2 | 3
  minutesPerPeriod: number
  goalsFor: number | null
  goalsAgainst: number | null
  shootout: TournamentMatchShootout | null
  starters: number[]
  substitutes: number[]
  playedPlayers: number[]
  players: TournamentPlayerMatchStat[]
  elapsedSeconds: number
  mode: TournamentMatchMode
  liveSession: LiveMatchSession | null
}

export type TournamentWithMatches = Tournament & {
  matches: TournamentMatch[]
}

export type TournamentPlayerTotal = {
  number: number
  minutes: number
  targetMinutes: number
  goals: number
  assists: number
}

export type TournamentMatchProgress = {
  id: string
  tournamentId: string
  matchNumber: number
  date: string
  team: 'E1' | 'E2'
  slotColumn: number
  stage: string
  kickoffTime: string
  opponent: string
  periods: 1 | 2 | 3
  minutesPerPeriod: number
  resultLabel: string
  goalsFor: number | null
  goalsAgainst: number | null
  shootout: TournamentMatchShootout | null
  starters: number[]
  substitutes: number[]
  playedPlayers: number[]
  elapsedSeconds: number
  mode: TournamentMatchMode
  isLiveInProgress: boolean
  isLiveAwaitingValidation: boolean
  players: TournamentPlayerMatchStat[]
}

export type TournamentDashboardData = {
  tournaments: Array<Tournament & { matches: TournamentMatchProgress[]; playerTotals: TournamentPlayerTotal[] }>
  agendaTournaments: Array<{
    id: string
    title: string
    team: 'E1' | 'E2' | 'both'
    date: string
    endDate: string
    location: string
    tournamentFormat: 'futsal' | 'football8' | ''
  }>
  availableMatches: Array<{
    date: string
    team: 'E1' | 'E2'
    slotColumn: number
    opponent: string
    competition: string
    kickoffTime: string
  }>
}

export type TournamentLiveContext = {
  id: string
  matchId?: string
  name: string
  stage?: string
  location?: string
  surface: TournamentSurface
  playersOnPitch: 5 | 8
  periods: 1 | 2 | 3
  minutesPerPeriod: number
  matchNumber: number
  previousPlayerTotals: TournamentPlayerTotal[]
  guests?: TournamentGuest[]
}

export type TournamentLiveTarget = {
  tournamentId: string
  matchId: string
  tournamentName: string
  stage: string
  location: string
  surface: TournamentSurface
  playersOnPitch: 5 | 8
  periods: 1 | 2 | 3
  minutesPerPeriod: number
  matchNumber: number
  date: string
  team: 'E1' | 'E2'
  opponent: string
  kickoffTime: string
  starters: number[]
  substitutes: number[]
  guests?: TournamentGuest[]
}

export type ActiveTournamentLiveMatch = {
  kind: 'tournament'
  tournamentId: string
  matchId: string
  tournamentName: string
  stage: string
  location: string
  surface: TournamentSurface
  playersOnPitch: 5 | 8
  periods: 1 | 2 | 3
  minutesPerPeriod: number
  matchNumber: number
  date: string
  team: 'E1' | 'E2'
  opponent: string
  kickoffTime: string
  phase: 'firstHalf' | 'halftime' | 'secondHalf' | 'secondHalftime' | 'thirdPeriod' | 'finished'
}

export type TournamentLineupLimit = {
  date: string
  team: 'E1' | 'E2'
  slotColumn: number
  playersOnPitch: 5 | 8
  maxSubstitutes: 3 | 4
}

export function getTournamentPlayersOnPitch(surface: TournamentSurface): 5 | 8 {
  return surface === 'indoor' ? 5 : 8
}

export function getTournamentMaxSubstitutes(surface: TournamentSurface): 3 | 4 {
  return surface === 'indoor' ? 3 : 4
}

export function isTournamentSurface(value: unknown): value is TournamentSurface {
  return value === 'indoor' || value === 'outdoor'
}

export function tournamentMatchKey(match: Pick<TournamentMatch, 'date' | 'team' | 'slotColumn'>) {
  return `${match.date}|${match.team}|${match.slotColumn}`
}

export function getTournamentMatchResultLabel(
  goalsFor: number | null,
  goalsAgainst: number | null,
  shootout?: TournamentMatchShootout | null,
): string {
  if (goalsFor === null || goalsAgainst === null) return 'À jouer'
  if (goalsFor > goalsAgainst) return 'Victoire'
  if (goalsFor < goalsAgainst) return 'Défaite'
  if (shootout) {
    if (shootout.goalsFor > shootout.goalsAgainst) return 'Victoire (TAB)'
    if (shootout.goalsFor < shootout.goalsAgainst) return 'Défaite (TAB)'
  }
  return 'Nul'
}

export function normalizePlayerNumberList(values: unknown): number[] {
  if (!Array.isArray(values)) return []
  const seen = new Set<number>()
  const result: number[] = []
  for (const item of values) {
    const number = typeof item === 'number' ? item : Number(item)
    if (!Number.isSafeInteger(number) || number <= 0 || seen.has(number)) continue
    seen.add(number)
    result.push(number)
  }
  return result
}

/** Ne garde que les affectations E1 / E2 valides de joueurs convoqués. */
export function normalizePlayerTeams(value: unknown, convokedPlayers: number[]): PlayerTeams {
  if (!value || typeof value !== 'object') return {}
  const teams: PlayerTeams = {}
  for (const number of convokedPlayers) {
    const team = (value as Record<number, unknown>)[number]
    if (team === 'E1' || team === 'E2' || team === 'both') teams[number] = team
  }
  return teams
}

/**
 * Convoqués qui peuvent jouer un match de cette équipe. Tant qu'aucun joueur d'un groupe
 * E1 + E2 n'est réparti, tout le groupe est proposé.
 */
export function squadForTeam(
  tournament: Pick<Tournament, 'team' | 'convokedPlayers' | 'playerTeams'>,
  team: 'E1' | 'E2',
): number[] {
  const { convokedPlayers, playerTeams = {} } = tournament
  if (tournament.team !== 'both' || !convokedPlayers.some((number) => playerTeams[number])) return convokedPlayers
  return convokedPlayers.filter((number) => playerTeams[number] === team || playerTeams[number] === 'both')
}

export function normalizeGuests(value: unknown): TournamentGuest[] {
  if (!Array.isArray(value)) return []
  const seen = new Set<number>()
  return value.slice(0, 30).flatMap((item) => {
    const number = Number(item?.number)
    const name = typeof item?.name === 'string' ? item.name.trim().slice(0, 40) : ''
    if (!Number.isSafeInteger(number) || number < FIRST_GUEST_NUMBER || seen.has(number) || !name) return []
    seen.add(number)
    return [{ number, name }]
  })
}

/** Effectif complété par les joueurs ajoutés, sous la même forme que les autres joueurs. */
export function withGuests(players: PublicPlayer[], guests: TournamentGuest[] = []): PublicPlayer[] {
  if (guests.length === 0) return players
  return [
    ...players,
    ...guests.map(({ number, name }) => ({ number, firstName: name, lastName: '', position: null, transferStatus: null })),
  ]
}
