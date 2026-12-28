import { calculateLiveMatchSummary, type LiveMatchSession, type LivePlayerSummary } from '@/lib/live-match-shared'
import {
  tournamentMatchKey,
  type ActiveTournamentLiveMatch,
  type TournamentLiveContext,
  type TournamentMatch,
  type TournamentPlayerTotal,
  type TournamentWithMatches,
} from '@/lib/tournaments-shared'

/**
 * Cumuls des joueurs sur les matchs déjà joués du tournoi : temps de jeu réel, temps « équitable » visé
 * (temps de match × joueurs sur le terrain, partagé entre les joueurs du match), buts et passes.
 */
class PreviousPlayerTotals {
  private readonly totals = new Map<number, TournamentPlayerTotal>()

  constructor(convokedPlayers: number[] = []) {
    for (const number of convokedPlayers) this.get(number)
  }

  private get(number: number) {
    const total = this.totals.get(number) ?? { number, minutes: 0, targetMinutes: 0, goals: 0, assists: 0 }
    this.totals.set(number, total)
    return total
  }

  addMatch(
    eligiblePlayers: number[],
    players: Array<Pick<LivePlayerSummary, 'number' | 'minutes' | 'seconds' | 'goals' | 'assists'>>,
    elapsedSeconds: number,
    playersOnPitch: number,
  ) {
    const target = eligiblePlayers.length > 0 && elapsedSeconds > 0
      ? (elapsedSeconds / 60 * playersOnPitch) / eligiblePlayers.length
      : 0
    for (const number of eligiblePlayers) this.get(number).targetMinutes += target
    for (const player of players) {
      const total = this.get(player.number)
      total.minutes += player.seconds === undefined ? player.minutes : player.seconds / 60
      total.goals += player.goals
      total.assists += player.assists
    }
  }

  list() {
    return [...this.totals.values()]
  }
}

/** Contexte d'un match saisi dans le tournoi, avec les cumuls des matchs précédents. */
export function buildTournamentLiveContext(tournament: TournamentWithMatches, match: TournamentMatch): TournamentLiveContext {
  const totals = new PreviousPlayerTotals(tournament.convokedPlayers)
  for (const other of tournament.matches) {
    if (other.id === match.id || other.matchNumber >= match.matchNumber) continue
    // Un direct préparé mais jamais lancé ne doit pas masquer la saisie manuelle.
    const live = other.liveSession?.phase === 'ready' ? null : other.liveSession
    const summary = live ? calculateLiveMatchSummary(live) : null
    const eligible = live
      ? [...live.starters, ...live.substitutes]
      : [...other.starters, ...other.substitutes]
    totals.addMatch(eligible, summary?.players ?? other.players, summary?.elapsedSeconds ?? other.elapsedSeconds, tournament.playersOnPitch)
  }
  return {
    id: tournament.id,
    matchId: match.id,
    name: tournament.name,
    stage: match.stage,
    location: tournament.location,
    surface: tournament.surface,
    playersOnPitch: tournament.playersOnPitch,
    periods: match.periods,
    minutesPerPeriod: match.minutesPerPeriod,
    matchNumber: match.matchNumber,
    previousPlayerTotals: totals.list(),
    ...(tournament.guests?.length ? { guests: tournament.guests } : {}),
  }
}

/**
 * Contexte d'un ancien match du calendrier rattaché à un tournoi : les cumuls viennent des directs
 * enregistrés pour les matchs précédents ; null si le match n'appartient à aucun tournoi.
 */
export function buildLinkedTournamentContext(
  tournaments: TournamentWithMatches[],
  match: Pick<TournamentMatch, 'date' | 'team' | 'slotColumn'>,
  sessions: LiveMatchSession[],
) {
  const key = tournamentMatchKey(match)
  const tournament = tournaments.find((item) => item.matches.some((linked) => tournamentMatchKey(linked) === key))
  const current = tournament?.matches.find((linked) => tournamentMatchKey(linked) === key)
  if (!tournament || !current) return null

  const sessionsByMatch = new Map(sessions.map((session) => [tournamentMatchKey(session), session]))
  const totals = new PreviousPlayerTotals()
  for (const other of tournament.matches) {
    const otherKey = tournamentMatchKey(other)
    if (otherKey === key || other.matchNumber >= current.matchNumber) continue
    const previousSession = sessionsByMatch.get(otherKey)
    if (!previousSession) continue
    const summary = calculateLiveMatchSummary(previousSession)
    totals.addMatch([...previousSession.starters, ...previousSession.substitutes], summary.players, summary.elapsedSeconds, tournament.playersOnPitch)
  }
  return {
    id: tournament.id,
    name: tournament.name,
    surface: tournament.surface,
    playersOnPitch: tournament.playersOnPitch,
    periods: tournament.periods,
    minutesPerPeriod: tournament.minutesPerPeriod,
    matchNumber: current.matchNumber,
    previousPlayerTotals: totals.list(),
  }
}

/** Directs de tournoi en cours (lancés et pas encore validés), pour les raccourcis de l'écran principal. */
export function listActiveTournamentLiveMatches(tournaments: TournamentWithMatches[]): ActiveTournamentLiveMatch[] {
  return tournaments.flatMap((tournament) => tournament.matches.flatMap((match) => {
    const live = match.liveSession
    if (match.slotColumn !== 0 || !live || live.completed || live.phase === 'ready') return []
    return [{
      kind: 'tournament' as const,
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
      phase: live.phase,
    }]
  }))
}
