import type { MatchSheetEntry } from '@/lib/match-results'
import { isCountedTrainingStatus } from '@/lib/training-attendance-metrics'
import type { TrainingAttendanceSession } from '@/lib/training-attendance-shared'

export type TeamKey = 'E1' | 'E2'
export type Outcome = 'win' | 'draw' | 'loss'

export type TeamResult = {
  date: string
  opponent: string
  homeAway: string
  goalsFor: number
  goalsAgainst: number
  outcome: Outcome
  playerCount: number
}

function dateOrder(value: string) {
  const dayFirst = value.match(/^(\d{1,2})[/. -](\d{1,2})[/. -](\d{4})$/)
  const [year, month, day] = dayFirst ? [dayFirst[3], dayFirst[2], dayFirst[1]] : value.split('-')
  return `${year}-${(month ?? '').padStart(2, '0')}-${(day ?? '').padStart(2, '0')}`
}

/** Matchs d'une équipe dont le score est saisi, du plus ancien au plus récent. */
export function getTeamResults(entries: MatchSheetEntry[], team: TeamKey): TeamResult[] {
  return entries
    .flatMap((entry): TeamResult[] => {
      const { goalsFor, goalsAgainst } = entry
      if (entry.team !== team || goalsFor === null || goalsAgainst === null || entry.resultLabel === 'Annulé') return []
      return [{
        date: entry.date,
        opponent: entry.opponent || 'Adversaire',
        homeAway: entry.homeAway,
        goalsFor,
        goalsAgainst,
        outcome: goalsFor > goalsAgainst ? 'win' : goalsFor < goalsAgainst ? 'loss' : 'draw',
        playerCount: entry.playedPlayerNumbers?.length ?? 0,
      }]
    })
    .sort((a, b) => dateOrder(a.date).localeCompare(dateOrder(b.date)))
}

/** Taux de présence à l'entraînement, mois par mois, jusqu'à la date donnée (AAAA-MM-JJ). */
export function getMonthlyAttendance(sessions: TrainingAttendanceSession[], playerNumbers: number[], today: string) {
  const months = new Map<string, { present: number; counted: number }>()
  for (const session of sessions) {
    if (session.cancellation || session.date > today) continue
    const key = session.date.slice(0, 7)
    const month = months.get(key) ?? { present: 0, counted: 0 }
    for (const number of playerNumbers) {
      const status = session.playerStatuses[number]?.trim() ?? ''
      if (!isCountedTrainingStatus(status)) continue
      month.counted += 1
      if (status === 'P') month.present += 1
    }
    months.set(key, month)
  }
  return [...months.entries()]
    .filter(([, month]) => month.counted > 0)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, { present, counted }]) => ({ month, rate: Math.round((present / counted) * 100) }))
}
