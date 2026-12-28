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
