import { formatPlayingTime } from '@/lib/live-match-shared'
import { displayDate, formatMatchScore, getTournamentRecord, type TournamentItem } from '@/lib/tournament-display'
import { getTournamentMaxSubstitutes, type TournamentMatchProgress } from '@/lib/tournaments-shared'

export type TournamentMatchState = 'live' | 'toValidate' | 'missingTime' | 'done' | 'upcoming'

/** État d'un match sur l'écran du tournoi. Le temps manque si le score est saisi sans les minutes. */
export function getMatchState(match: TournamentMatchProgress): TournamentMatchState {
  if (match.isLiveAwaitingValidation) return 'toValidate'
  if (match.isLiveInProgress) return 'live'
  if (match.goalsFor === null || match.goalsAgainst === null) return 'upcoming'
  // Les matchs venus du calendrier ne se complètent pas depuis le tournoi.
  if (match.slotColumn !== 0) return 'done'
  const secondsOf = new Map(match.players.map((player) => [player.number, player.seconds ?? player.minutes * 60]))
  const nobodyPlayed = [...secondsOf.values()].every((seconds) => seconds === 0)
  const starterWithoutTime = match.starters.some((number) => !secondsOf.get(number))
  return nobodyPlayed || starterWithoutTime ? 'missingTime' : 'done'
}

/** Le direct à reprendre, sinon le prochain match du tournoi à jouer à partir d'aujourd'hui. */
export function findNextMatch(matches: TournamentMatchProgress[], today: string) {
  const ordered = matches
    .filter((match) => match.slotColumn === 0)
    .sort((a, b) => a.date.localeCompare(b.date) || a.matchNumber - b.matchNumber)
  return ordered.find((match) => match.isLiveInProgress || match.isLiveAwaitingValidation)
    ?? ordered.find((match) => getMatchState(match) === 'upcoming' && match.date >= today)
}

/** Tant que personne n'a joué, les temps de jeu et les détails n'apprennent rien : ils restent masqués. */
export function hasPlayingTime(tournament: Pick<TournamentItem, 'playerTotals'>) {
  return tournament.playerTotals.some((total) => total.minutes > 0 || total.goals > 0 || total.assists > 0)
}

/** Convoqués et leur temps de jeu sur le tournoi, les moins utilisés en premier. */
export function sortByPlayingTime(tournament: Pick<TournamentItem, 'convokedPlayers' | 'playerTotals'>) {
  const totals = new Map(tournament.playerTotals.map((total) => [total.number, total]))
  const numbers = new Set([...tournament.convokedPlayers, ...totals.keys()])
  return [...numbers]
    .map((number) => totals.get(number) ?? { number, minutes: 0, targetMinutes: 0, goals: 0, assists: 0 })
    .sort((a, b) => a.minutes - b.minutes || a.number - b.number)
}

/**
 * Composition proposée : les convoqués les moins utilisés commencent.
 * Pas de proposition pour un groupe E1 + E2 (l'équipe se compose à chaque match), ni quand les convoqués dépassent les places sur le terrain et le banc.
 */
export function proposeLineup(
  tournament: Pick<TournamentItem, 'team' | 'surface' | 'playersOnPitch' | 'convokedPlayers' | 'playerTotals'>,
) {
  const { team, surface, playersOnPitch, convokedPlayers } = tournament
  if (team === 'both' || convokedPlayers.length === 0) return null
  if (convokedPlayers.length > playersOnPitch + getTournamentMaxSubstitutes(surface)) return null
  const convoked = new Set(convokedPlayers)
  const ordered = sortByPlayingTime(tournament).map((total) => total.number).filter((number) => convoked.has(number))
  return { starters: ordered.slice(0, playersOnPitch), substitutes: ordered.slice(playersOnPitch) }
}

function tally(matches: TournamentMatchProgress[], key: 'goals' | 'assists', nameOf: (number: number) => string) {
  const counts = new Map<number, number>()
  for (const match of matches) {
    for (const player of match.players) counts.set(player.number, (counts.get(player.number) ?? 0) + player[key])
  }
  return [...counts]
    .filter(([, count]) => count > 0)
    .sort((a, b) => b[1] - a[1] || nameOf(a[0]).localeCompare(nameOf(b[0]), 'fr-FR'))
    .map(([number, count]) => (count > 1 ? `${nameOf(number)} ×${count}` : nameOf(number)))
    .join(', ')
}

/**
 * Résumé du tournoi à envoyer aux familles. Sans temps de jeu : il reste entre éducateurs.
 * Renvoie '' tant qu'aucun match n'est terminé.
 */
export function buildTournamentSummaryMessage(
  tournament: Pick<TournamentItem, 'name' | 'startDate' | 'finalRanking' | 'matches'>,
  nameOf: (number: number) => string,
) {
  const played = tournament.matches
    .filter((match) => match.goalsFor !== null && !match.isLiveInProgress && !match.isLiveAwaitingValidation)
    .sort((a, b) => a.date.localeCompare(b.date) || a.matchNumber - b.matchNumber)
  if (played.length === 0) return ''

  const { wins, draws, losses } = getTournamentRecord(played)
  const plural = (count: number, word: string) => `${count} ${word}${count > 1 ? 's' : ''}`
  const scorers = tally(played, 'goals', nameOf)
  const assisters = tally(played, 'assists', nameOf)
  const icon = (label: string) => (label.startsWith('Victoire') ? '✅' : label.startsWith('Défaite') ? '❌' : '🤝')

  return [
    `🏆 *${tournament.name}* – ${displayDate(tournament.startDate)}`,
    'ES Genech U11',
    '',
    ...(tournament.finalRanking ? [`Classement : *${tournament.finalRanking}*`] : []),
    `Bilan : ${plural(wins, 'victoire')}, ${plural(draws, 'nul')}, ${plural(losses, 'défaite')}`,
    '',
    ...played.map((match) =>
      `${icon(match.resultLabel)} ${match.stage ? `${match.stage} – ` : ''}${match.opponent || 'Adversaire'} : ${formatMatchScore(match)}`),
    ...(scorers || assisters ? [''] : []),
    ...(scorers ? [`⚽ Buteurs : ${scorers}`] : []),
    ...(assisters ? [`🎯 Passeurs : ${assisters}`] : []),
    '',
    'Bravo les joueurs ! 💙💛',
  ].join('\n')
}

/** Durée d'un match : « 8 min » ou « 2 × 10 min ». */
export function formatMatchDuration(match: Pick<TournamentMatchProgress, 'periods' | 'minutesPerPeriod'>) {
  return `${match.periods > 1 ? `${match.periods} × ` : ''}${match.minutesPerPeriod} min`
}

export const formatMinutes = (minutes: number) => formatPlayingTime(minutes * 60)
