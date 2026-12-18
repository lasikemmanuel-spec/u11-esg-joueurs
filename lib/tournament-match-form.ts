import type { TournamentItem, TournamentMatchFormPayload } from '@/lib/tournament-display'
import type { TournamentMatchProgress, TournamentPlayerMatchStat } from '@/lib/tournaments-shared'

export type PlayerMatchEntry = { goals: number; assists: number; minutes: number; played: boolean }

const EMPTY_ENTRY: PlayerMatchEntry = { goals: 0, assists: 0, minutes: 0, played: true }

/**
 * Lignes joueurs au départ du formulaire : les convoqués sont cochés comme ayant joué ;
 * pour un match déjà saisi, seuls ceux qui ont joué restent cochés et leurs stats sont reprises.
 */
export function buildInitialPlayerEntries(
  convokedPlayers: number[],
  match: Pick<TournamentMatchProgress, 'playedPlayers' | 'starters' | 'substitutes' | 'players'> | null,
) {
  const map = new Map<number, PlayerMatchEntry>()
  for (const number of convokedPlayers) map.set(number, { ...EMPTY_ENTRY })
  if (!match) return map

  const playedSet = new Set([...match.playedPlayers, ...match.starters, ...match.substitutes])
  for (const number of playedSet) {
    if (!map.has(number)) map.set(number, { ...EMPTY_ENTRY })
  }
  if (match.playedPlayers.length > 0 || match.starters.length > 0) {
    for (const [number, entry] of map.entries()) entry.played = playedSet.has(number)
  }
  for (const stat of match.players) {
    map.set(stat.number, { goals: stat.goals, assists: stat.assists, minutes: stat.minutes, played: true })
  }
  return map
}

export function countAttributedGoals(entries: Map<number, PlayerMatchEntry>) {
  let total = 0
  for (const entry of entries.values()) total += entry.goals
  return total
}

/** Joueurs qui ont joué, et statistiques des seuls joueurs qui ont marqué, passé ou des minutes. */
export function collectPlayerStats(entries: Map<number, PlayerMatchEntry>) {
  const players: TournamentPlayerMatchStat[] = []
  const playedPlayers: number[] = []
  for (const [number, entry] of entries.entries()) {
    const hasStats = entry.goals > 0 || entry.assists > 0 || entry.minutes > 0
    if (entry.played || hasStats) playedPlayers.push(number)
    if (hasStats) players.push({ number, minutes: entry.minutes, goals: entry.goals, assists: entry.assists })
  }
  return { players, playedPlayers }
}

export type MatchFormFields = {
  matchId?: string
  team: 'E1' | 'E2'
  date: string
  stage: string
  kickoffTime: string
  opponent: string
  periods: 1 | 2 | 3
  minutesPerPeriod: string
  hasResult: boolean
  goalsFor: string
  goalsAgainst: string
  hasShootout: boolean
  shootoutFor: string
  shootoutAgainst: string
  isLiveRecorded: boolean
  editLiveStats: boolean
  entries: Map<number, PlayerMatchEntry>
}

export function isDrawScore(fields: Pick<MatchFormFields, 'hasResult' | 'goalsFor' | 'goalsAgainst'>) {
  return fields.hasResult &&
    fields.goalsFor.trim() !== '' &&
    fields.goalsAgainst.trim() !== '' &&
    Number(fields.goalsFor) === Number(fields.goalsAgainst)
}

/** Vérifie le formulaire d'un match et prépare l'envoi, ou renvoie le message à afficher. */
export function buildMatchPayload(fields: MatchFormFields): { payload: TournamentMatchFormPayload } | { error: string } {
  const parsedMinutes = Number(fields.minutesPerPeriod)
  if (!fields.opponent.trim()) return { error: 'Indique le nom de l’adversaire.' }
  if (!Number.isSafeInteger(parsedMinutes) || parsedMinutes < 1 || parsedMinutes > 60) {
    return { error: 'La durée par période doit être comprise entre 1 et 60 minutes.' }
  }

  const goalsFor = fields.hasResult ? Number(fields.goalsFor) : null
  const goalsAgainst = fields.hasResult ? Number(fields.goalsAgainst) : null
  if (
    fields.hasResult &&
    (!Number.isSafeInteger(goalsFor) || (goalsFor ?? -1) < 0 ||
      !Number.isSafeInteger(goalsAgainst) || (goalsAgainst ?? -1) < 0)
  ) {
    return { error: 'Le score doit être un nombre entier positif.' }
  }
  const attributedGoals = countAttributedGoals(fields.entries)
  if (fields.hasResult && goalsFor !== null && attributedGoals > goalsFor) {
    return { error: `Tu as attribué ${attributedGoals} buts aux joueurs alors que le score ESG est ${goalsFor}.` }
  }

  const shootout = isDrawScore(fields) && fields.hasShootout
    ? { goalsFor: Math.max(0, Number(fields.shootoutFor) || 0), goalsAgainst: Math.max(0, Number(fields.shootoutAgainst) || 0) }
    : null
  const { players, playedPlayers } = collectPlayerStats(fields.entries)

  return {
    payload: {
      ...(fields.matchId ? { matchId: fields.matchId } : {}),
      team: fields.team,
      date: fields.date,
      stage: fields.stage.trim() || 'Poule',
      kickoffTime: fields.kickoffTime.trim(),
      opponent: fields.opponent.trim(),
      periods: fields.periods,
      minutesPerPeriod: parsedMinutes,
      goalsFor,
      goalsAgainst,
      shootout,
      playedPlayers,
      players,
      editStats: fields.isLiveRecorded ? fields.editLiveStats : true,
    },
  }
}

/** Équipe proposée par défaut pour un nouveau match. */
export function defaultMatchTeam(tournament: Pick<TournamentItem, 'team'>, match: Pick<TournamentMatchProgress, 'team'> | null) {
  return match?.team ?? (tournament.team === 'E2' ? 'E2' : 'E1')
}
