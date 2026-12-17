import type { PublicPlayer } from '@/lib/players'
import type { TournamentLiveContext } from '@/lib/tournaments-shared'

export type OfficialLineup = { starters: number[]; substitutes: number[] }

export function playerName(players: PublicPlayer[], number: number) {
  const player = players.find((item) => item.number === number)
  return player ? `${player.firstName} ${player.lastName}` : `N° ${number}`
}

export function isOfficialLineup(value: unknown): value is OfficialLineup {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false
  const lineup = value as Record<string, unknown>
  return Array.isArray(lineup.starters) && lineup.starters.length > 0 && lineup.starters.length <= 8 &&
    lineup.starters.every((number) => typeof number === 'number' && Number.isSafeInteger(number) && number > 0) &&
    Array.isArray(lineup.substitutes) &&
    lineup.substitutes.every((number) => typeof number === 'number' && Number.isSafeInteger(number) && number > 0) &&
    new Set([...lineup.starters, ...lineup.substitutes]).size === lineup.starters.length + lineup.substitutes.length
}

export function sameNumberSet(left: number[], right: number[]) {
  return left.length === right.length && left.every((number) => right.includes(number))
}

export function isTournamentLiveContext(value: unknown): value is TournamentLiveContext {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false
  const context = value as Record<string, unknown>
  return typeof context.id === 'string' && typeof context.name === 'string' &&
    (context.surface === 'indoor' || context.surface === 'outdoor') &&
    (context.playersOnPitch === 5 || context.playersOnPitch === 8) &&
    (context.periods === 1 || context.periods === 2 || context.periods === 3) &&
    typeof context.minutesPerPeriod === 'number' && Number.isSafeInteger(context.minutesPerPeriod) &&
    typeof context.matchNumber === 'number' && Number.isSafeInteger(context.matchNumber) &&
    Array.isArray(context.previousPlayerTotals)
}

export function formatClock(totalSeconds: number) {
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
}

/** Erreur réseau au bord du terrain : la sauvegarde part alors en file d'attente hors-ligne. */
export function isLiveMatchNetworkError(error: unknown, online: boolean) {
  return !online ||
    error instanceof TypeError ||
    (error instanceof Error && (error.message.includes('fetch') || error.message.includes('NetworkError')))
}
