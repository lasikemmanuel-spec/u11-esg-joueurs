import { calculateLiveMatchSummary, type LiveMatchSession } from '@/lib/live-match-shared'
import type { MatchLineup } from '@/lib/match-lineups'
import type { MatchSheetEntry } from '@/lib/match-results'
import type { PlanningEvent } from '@/lib/team-planning-shared'
import { findTournamentPlanningEvent, getAgendaTournamentsToImport } from '@/lib/tournament-agenda'
import { normalizeDate } from '@/lib/tournament-request'
import {
  getTournamentMatchResultLabel,
  tournamentMatchKey,
  type TournamentMatch,
  type TournamentMatchProgress,
  type TournamentPlayerMatchStat,
  type TournamentWithMatches,
} from '@/lib/tournaments-shared'

type PlayerTotal = { minutes: number; targetMinutes: number; goals: number; assists: number }

export function entryMatchKey(entry: Pick<MatchSheetEntry, 'date' | 'team' | 'slotColumn'>) {
  return tournamentMatchKey({ date: normalizeDate(entry.date), team: entry.team, slotColumn: entry.slotColumn })
}

/** Matchs rattachés au calendrier (et non saisis directement dans le tournoi). */
export function isCalendarLinkedMatch(match: Pick<TournamentMatch, 'slotColumn'>) {
  return match.slotColumn >= 2
}

/**
 * Cumuls des joueurs sur le tournoi : temps de jeu réel, temps « équitable » visé
 * (temps de match × joueurs sur le terrain, partagé entre les joueurs du match), buts et passes.
 */
class PlayerTotals {
  private readonly totals = new Map<number, PlayerTotal>()

  constructor(convokedPlayers: number[]) {
    for (const number of convokedPlayers) this.get(number)
  }

  private get(number: number) {
    const total = this.totals.get(number) ?? { minutes: 0, targetMinutes: 0, goals: 0, assists: 0 }
    this.totals.set(number, total)
    return total
  }

  addMatch(eligiblePlayers: number[], players: TournamentPlayerMatchStat[], elapsedSeconds: number, playersOnPitch: number) {
    const targetPerPlayer = eligiblePlayers.length > 0
      ? (elapsedSeconds / 60 * playersOnPitch) / eligiblePlayers.length
      : 0
    for (const number of eligiblePlayers) this.get(number).targetMinutes += targetPerPlayer
    for (const player of players) {
      const total = this.get(player.number)
      total.minutes += player.seconds === undefined ? player.minutes : player.seconds / 60
      total.goals += player.goals
      total.assists += player.assists
    }
  }

  list() {
    return [...this.totals.entries()]
      .map(([number, total]) => ({ number, ...total }))
      .sort((a, b) => b.goals - a.goals || b.minutes - a.minutes || a.number - b.number)
  }
}

/** Match saisi directement dans le tournoi, éventuellement suivi en direct. */
function tournamentOwnMatchProgress(match: TournamentMatch, tournament: TournamentWithMatches, totals: PlayerTotals): TournamentMatchProgress {
  // Un direct préparé mais jamais lancé ne doit pas masquer la saisie manuelle.
  const live = match.liveSession?.phase === 'ready' ? null : match.liveSession
  const liveSummary = live ? calculateLiveMatchSummary(live) : null
  const isLiveInProgress = Boolean(live && !live.completed && live.phase !== 'ready')
  const isLiveAwaitingValidation = Boolean(live && !live.completed && live.phase === 'finished')
  // Pendant un direct, le score affiché est celui du direct ; une fois validé, celui enregistré.
  const liveScore = liveSummary && !live?.completed && live?.phase !== 'ready' ? liveSummary : null
  const goalsFor = liveScore ? liveScore.goalsFor : match.goalsFor
  const goalsAgainst = liveScore ? liveScore.goalsAgainst : match.goalsAgainst
  const elapsedSeconds = liveSummary ? liveSummary.elapsedSeconds : match.elapsedSeconds
  const players = liveSummary ? liveSummary.players : match.players
  const starters = live ? live.starters : match.starters
  const substitutes = live ? live.substitutes : match.substitutes
  const eligiblePlayers = live
    ? [...live.starters, ...live.substitutes]
    : match.starters.length > 0 || match.substitutes.length > 0
      ? [...match.starters, ...match.substitutes]
      : match.playedPlayers

  totals.addMatch(eligiblePlayers, players, elapsedSeconds > 0 ? elapsedSeconds : 0, tournament.playersOnPitch)

  return {
    id: match.id,
    tournamentId: match.tournamentId,
    matchNumber: match.matchNumber,
    date: match.date,
    team: match.team,
    slotColumn: 0,
    stage: match.stage,
    kickoffTime: match.kickoffTime,
    opponent: match.opponent,
    periods: match.periods,
    minutesPerPeriod: match.minutesPerPeriod,
    resultLabel: isLiveInProgress && !isLiveAwaitingValidation
      ? 'En direct'
      : getTournamentMatchResultLabel(goalsFor, goalsAgainst, match.shootout),
    goalsFor,
    goalsAgainst,
    shootout: match.shootout,
    starters,
    substitutes,
    playedPlayers: match.playedPlayers,
    elapsedSeconds,
    mode: match.mode,
    isLiveInProgress,
    isLiveAwaitingValidation,
    players,
  }
}

/** Ancien match rattaché au calendrier : score du tableur, composition et direct enregistrés à part. */
function calendarMatchProgress(
  match: TournamentMatch,
  tournament: TournamentWithMatches,
  entry: MatchSheetEntry,
  lineup: MatchLineup | undefined,
  session: LiveMatchSession | undefined,
  totals: PlayerTotals,
): TournamentMatchProgress {
  const summary = session ? calculateLiveMatchSummary(session) : null
  const eligiblePlayers = session
    ? [...session.starters, ...session.substitutes]
    : [...(lineup?.starters ?? []), ...(lineup?.substitutes ?? [])]
  const elapsedSeconds = summary?.elapsedSeconds ?? 0
  totals.addMatch(eligiblePlayers, summary?.players ?? [], elapsedSeconds, tournament.playersOnPitch)
  return {
    id: match.id,
    tournamentId: match.tournamentId,
    matchNumber: match.matchNumber,
    date: match.date,
    team: match.team,
    slotColumn: match.slotColumn,
    stage: match.stage,
    kickoffTime: entry.kickoffTime,
    opponent: entry.opponent,
    periods: tournament.periods,
    minutesPerPeriod: tournament.minutesPerPeriod,
    resultLabel: entry.resultLabel,
    goalsFor: entry.goalsFor,
    goalsAgainst: entry.goalsAgainst,
    shootout: null,
    starters: session?.starters ?? lineup?.starters ?? [],
    substitutes: session?.substitutes ?? lineup?.substitutes ?? [],
    playedPlayers: eligiblePlayers,
    elapsedSeconds,
    mode: session ? 'live' : entry.goalsFor !== null ? 'manual' : 'pending',
    isLiveInProgress: Boolean(session && !session.completed && session.phase !== 'ready'),
    isLiveAwaitingValidation: Boolean(session && !session.completed && session.phase === 'finished'),
    players: summary?.players ?? [],
  }
}

/** Assemble l'écran des tournois à partir des données déjà chargées. */
export function buildTournamentDashboard({
  tournaments,
  entries,
  sessions,
  planningEvents,
  lineups,
}: {
  tournaments: TournamentWithMatches[]
  entries: MatchSheetEntry[]
  sessions: LiveMatchSession[]
  planningEvents: PlanningEvent[]
  lineups: MatchLineup[]
}) {
  const entryByKey = new Map(entries.map((entry) => [entryMatchKey(entry), entry]))
  const lineupByKey = new Map(lineups.map((lineup) => [tournamentMatchKey(lineup), lineup]))
  const sessionByKey = new Map(sessions.map((session) => [tournamentMatchKey(session), session]))
  const linkedKeys = new Set(
    tournaments.flatMap((tournament) => tournament.matches.filter(isCalendarLinkedMatch).map(tournamentMatchKey)),
  )

  const availableMatches = entries
    .filter((entry) => entry.date && entry.resultLabel !== 'Annulé' && !linkedKeys.has(entryMatchKey(entry)))
    .map((entry) => ({
      date: normalizeDate(entry.date),
      team: entry.team,
      slotColumn: entry.slotColumn,
      opponent: entry.opponent,
      competition: entry.competition,
      kickoffTime: entry.kickoffTime,
    }))

  const tournamentViews = tournaments.map((tournament) => {
    const totals = new PlayerTotals(tournament.convokedPlayers)
    const matches = tournament.matches.flatMap((match) => {
      if (match.slotColumn === 0) return [tournamentOwnMatchProgress(match, tournament, totals)]
      const key = tournamentMatchKey(match)
      const entry = entryByKey.get(key)
      if (!entry) return []
      return [calendarMatchProgress(match, tournament, entry, lineupByKey.get(key), sessionByKey.get(key), totals)]
    })

    const planningEvent = findTournamentPlanningEvent(planningEvents, tournament)
    return {
      ...tournament,
      meetingTime: tournament.meetingTime || planningEvent?.meetingTime || '',
      startTime: planningEvent?.startTime ?? '',
      endTime: planningEvent?.endTime ?? '',
      ...(planningEvent ? { agendaEventId: planningEvent.id } : {}),
      matches,
      playerTotals: totals.list(),
    }
  })

  return {
    tournaments: tournamentViews,
    agendaTournaments: getAgendaTournamentsToImport(planningEvents, tournaments),
    availableMatches,
  }
}
