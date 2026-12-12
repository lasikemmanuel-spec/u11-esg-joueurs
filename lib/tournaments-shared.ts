export type TournamentSurface = 'indoor' | 'outdoor'

export type Tournament = {
  id: string
  name: string
  team: 'E1' | 'E2'
  surface: TournamentSurface
  startDate: string
  endDate: string
  periods: 2 | 3
  minutesPerPeriod: number
  playersOnPitch: 5 | 8
  createdAt: string
}

export type TournamentMatch = {
  tournamentId: string
  matchNumber: number
  date: string
  team: 'E1' | 'E2'
  slotColumn: number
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

export type TournamentMatchProgress = TournamentMatch & {
  opponent: string
  resultLabel: string
  goalsFor: number | null
  goalsAgainst: number | null
  starters: number[]
  substitutes: number[]
  elapsedSeconds: number
  players: Array<{ number: number; minutes: number; goals: number; assists: number }>
}

export type TournamentDashboardData = {
  tournaments: Array<Tournament & { matches: TournamentMatchProgress[]; playerTotals: TournamentPlayerTotal[] }>
  agendaTournaments: Array<{
    id: string
    title: string
    team: 'E1' | 'E2' | 'both'
    date: string
    endDate: string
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
  name: string
  surface: TournamentSurface
  playersOnPitch: 5 | 8
  periods: 2 | 3
  minutesPerPeriod: number
  matchNumber: number
  previousPlayerTotals: TournamentPlayerTotal[]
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
