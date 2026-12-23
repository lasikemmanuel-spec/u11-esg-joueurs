import type { MatchSheetEntry } from '@/lib/match-results'
import type { ActiveTournamentLiveMatch, TournamentLiveTarget } from '@/lib/tournaments-shared'

const ACTIVE_LIVE_PHASES = ['firstHalf', 'halftime', 'secondHalf', 'secondHalftime', 'thirdPeriod', 'finished'] as const

export type ActiveLivePhase = typeof ACTIVE_LIVE_PHASES[number]

/** Match du calendrier dont le direct est lancé et pas encore validé. */
export type ActiveLiveMatch = {
  match: MatchSheetEntry
  phase: ActiveLivePhase
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isActiveLivePhase(value: unknown) {
  return (ACTIVE_LIVE_PHASES as readonly string[]).includes(String(value))
}

export function isMatchSheetEntry(value: unknown): value is MatchSheetEntry {
  if (!isRecord(value)) return false
  return (value.team === 'E1' || value.team === 'E2') &&
    typeof value.date === 'string' &&
    typeof value.slotColumn === 'number' &&
    Number.isSafeInteger(value.slotColumn) &&
    typeof value.opponent === 'string' &&
    typeof value.competition === 'string' &&
    typeof value.homeAway === 'string' &&
    typeof value.kickoffTime === 'string' &&
    typeof value.resultLabel === 'string' &&
    (typeof value.goalsFor === 'number' || value.goalsFor === null) &&
    (typeof value.goalsAgainst === 'number' || value.goalsAgainst === null)
}

export function isActiveLiveMatch(value: unknown): value is ActiveLiveMatch {
  return isRecord(value) && isMatchSheetEntry(value.match) && isActiveLivePhase(value.phase)
}

export function isActiveTournamentLiveMatch(value: unknown): value is ActiveTournamentLiveMatch {
  if (!isRecord(value)) return false
  return value.kind === 'tournament' &&
    typeof value.tournamentId === 'string' &&
    typeof value.matchId === 'string' &&
    typeof value.tournamentName === 'string' &&
    (value.team === 'E1' || value.team === 'E2') &&
    typeof value.date === 'string' &&
    isActiveLivePhase(value.phase)
}

/** Cible du direct pour reprendre un match de tournoi : le direct garde sa propre composition. */
export function toTournamentLiveTarget(item: ActiveTournamentLiveMatch): TournamentLiveTarget {
  return {
    tournamentId: item.tournamentId,
    matchId: item.matchId,
    tournamentName: item.tournamentName,
    stage: item.stage,
    location: item.location,
    surface: item.surface,
    playersOnPitch: item.playersOnPitch,
    periods: item.periods,
    minutesPerPeriod: item.minutesPerPeriod,
    matchNumber: item.matchNumber,
    date: item.date,
    team: item.team,
    opponent: item.opponent,
    kickoffTime: item.kickoffTime,
    starters: [],
    substitutes: [],
  }
}

/** Match du calendrier à présenter au direct pour un match de tournoi. */
export function tournamentTargetToMatchEntry(target: TournamentLiveTarget): MatchSheetEntry {
  return {
    team: target.team,
    slotColumn: 0,
    date: target.date,
    opponent: target.opponent,
    competition: target.tournamentName,
    homeAway: 'Terrain neutre',
    kickoffTime: target.kickoffTime,
    venueAddress: target.location,
    resultLabel: '',
    goalsFor: null,
    goalsAgainst: null,
  }
}

/** Action proposée sur le raccourci d'un direct, selon où en est le match. */
export function livePhaseLabel(phase: ActiveLivePhase) {
  if (phase === 'finished') return 'Récapitulatif à valider'
  if (phase === 'halftime' || phase === 'secondHalftime') return 'Reprendre après la pause'
  return 'Reprendre le direct'
}

export function isSameSheetMatch(a: Pick<MatchSheetEntry, 'team' | 'slotColumn' | 'date'>, b: Pick<MatchSheetEntry, 'team' | 'slotColumn' | 'date'>) {
  return a.team === b.team && a.slotColumn === b.slotColumn && a.date === b.date
}
