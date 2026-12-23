import type { MatchSheetEntry } from '@/lib/match-results'

export type PlayingTimeStatus = 'under' | 'fair' | 'over'

export type SeasonPlayingTime = {
  number: number
  matches: number
  minutes: number
  fairMinutes: number
  /** Minutes jouées rapportées à la part équitable : 1 = exactement sa part. */
  ratio: number
  status: PlayingTimeStatus
}

/**
 * Cumul de la saison. Sur chaque match, la part équitable est le total des minutes jouées
 * partagé entre les joueurs dont les minutes sont notées (un remplaçant resté à 0 compte).
 * Les seuils sont ceux de l'indice de justesse (IRE) : entre 0,90 et 1,10, c'est équitable.
 */
export function buildSeasonPlayingTime(entries: MatchSheetEntry[]) {
  const totals = new Map<number, { matches: number; minutes: number; fairMinutes: number }>()
  let countedMatches = 0

  for (const entry of entries) {
    const played = entry.playerMinutes ?? []
    const teamMinutes = played.reduce((sum, player) => sum + player.minutes, 0)
    if (teamMinutes === 0 || /annul|entra[iî]nement/i.test(`${entry.resultLabel} ${entry.competition}`)) continue
    countedMatches += 1
    const share = teamMinutes / played.length
    for (const { number, minutes } of played) {
      const total = totals.get(number) ?? { matches: 0, minutes: 0, fairMinutes: 0 }
      total.matches += 1
      total.minutes += minutes
      total.fairMinutes += share
      totals.set(number, total)
    }
  }

  const players: SeasonPlayingTime[] = [...totals.entries()]
    .map(([number, total]) => {
      const ratio = total.minutes / total.fairMinutes
      const status: PlayingTimeStatus = ratio < 0.9 ? 'under' : ratio > 1.1 ? 'over' : 'fair'
      return { number, ...total, ratio, status }
    })
    .sort((a, b) => a.ratio - b.ratio || a.number - b.number)

  return { countedMatches, players }
}
