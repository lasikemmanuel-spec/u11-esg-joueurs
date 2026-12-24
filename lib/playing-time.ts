import type { MatchSheetEntry } from '@/lib/match-results'
import type { PlayerStats } from '@/lib/stats-shared'

/** Temps de jeu moyen que chaque joueur doit au moins atteindre par match. */
export const MIN_AVERAGE_MINUTES = 25

export type PlayingTimeStatus = 'under' | 'ok'

export type SeasonPlayingTime = {
  number: number
  matches: number
  minutes: number
  /** Moyenne par match, sur les matchs dont les minutes sont notées. */
  average: number
  status: PlayingTimeStatus
}

/**
 * Cumul de la saison, les moins servis en premier. Un remplaçant resté à 0 compte dans la moyenne.
 * Les matchs sans aucune minute notée, annulés ou d'entraînement sont ignorés.
 */
export function buildSeasonPlayingTime(entries: MatchSheetEntry[]) {
  const totals = new Map<number, { matches: number; minutes: number }>()
  let countedMatches = 0

  for (const entry of entries) {
    const played = entry.playerMinutes ?? []
    const teamMinutes = played.reduce((sum, player) => sum + player.minutes, 0)
    if (teamMinutes === 0 || /annul|entra[iî]nement/i.test(`${entry.resultLabel} ${entry.competition}`)) continue
    countedMatches += 1
    for (const { number, minutes } of played) {
      const total = totals.get(number) ?? { matches: 0, minutes: 0 }
      total.matches += 1
      total.minutes += minutes
      totals.set(number, total)
    }
  }

  const players: SeasonPlayingTime[] = [...totals.entries()]
    .map(([number, total]) => {
      const average = total.minutes / total.matches
      const status: PlayingTimeStatus = average < MIN_AVERAGE_MINUTES ? 'under' : 'ok'
      return { number, ...total, average, status }
    })
    .sort((a, b) => a.average - b.average || a.number - b.number)

  return { countedMatches, players }
}

/**
 * Les feuilles de match font foi pour le temps de jeu : l'onglet des statistiques du classeur
 * peut avoir des matchs de retard. Un joueur sans aucune minute notée garde les chiffres du classeur.
 */
export function withMatchSheetMinutes(players: PlayerStats[], entries: MatchSheetEntry[]): PlayerStats[] {
  const times = new Map(buildSeasonPlayingTime(entries).players.map((player) => [player.number, player]))
  return players.map((player) => {
    const time = times.get(player.number)
    return time ? { ...player, minutes: time.minutes, matchesWithMinutes: time.matches } : player
  })
}
