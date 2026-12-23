import type { PublicPlayer } from '@/lib/players'
import { matchesSearch } from '@/lib/search'
import type { PlanningEvent } from '@/lib/team-planning-shared'
import {
  TRAINING_ATTENDANCE_STATUSES,
  type TrainingAttendanceSession,
  type TrainingAttendanceStatus,
} from '@/lib/training-attendance-shared'

export type TrainingDayState = 'recorded' | 'cancelled' | 'todo'
export type HistoryGroup = 'present' | 'absent' | 'injured' | 'exempt' | 'cancelled'

export const HISTORY_GROUPS: { id: HistoryGroup; label: string }[] = [
  { id: 'present', label: 'Présents' },
  { id: 'absent', label: 'Absents' },
  { id: 'injured', label: 'Blessés' },
  { id: 'exempt', label: 'Exempts' },
  { id: 'cancelled', label: 'Séances annulées' },
]

const STATUS_GROUP: Record<TrainingAttendanceStatus, HistoryGroup> = {
  P: 'present',
  AJ: 'absent',
  AI: 'absent',
  B: 'injured',
  E: 'exempt',
}

export type HistoryCounts = Record<HistoryGroup, number>
export type HistoryPlayer = { player: PublicPlayer; status: TrainingAttendanceStatus }
export type HistorySession = {
  date: string
  counts: HistoryCounts
  players: HistoryPlayer[]
  /** Motif, seulement pour une séance annulée. */
  cancelledReason?: string
}

function emptyCounts(): HistoryCounts {
  return { present: 0, absent: 0, injured: 0, exempt: 0, cancelled: 0 }
}

function playerStatus(session: TrainingAttendanceSession, number: number) {
  const value = session.playerStatuses[number]?.trim()
  return TRAINING_ATTENDANCE_STATUSES.find((status) => status.value === value)?.value
}

/** Jours d'entraînement connus : colonnes du classeur et séances prévues au planning. */
export function getTrainingDays(
  sessions: TrainingAttendanceSession[],
  planningEvents: readonly Pick<PlanningEvent, 'type' | 'status' | 'date'>[],
): Map<string, TrainingDayState> {
  const days = new Map<string, TrainingDayState>()
  for (const event of planningEvents) {
    if (event.type === 'training') days.set(event.date, event.status === 'cancelled' ? 'cancelled' : 'todo')
  }
  for (const session of sessions) {
    if (session.cancellation) days.set(session.date, 'cancelled')
    else if (Object.values(session.playerStatuses).some((status) => status.trim())) days.set(session.date, 'recorded')
    else if (!days.has(session.date)) days.set(session.date, 'todo')
  }
  return days
}

/** Séances juste avant et juste après une date, pour les flèches du calendrier. */
export function getAdjacentTrainingDates(days: Map<string, TrainingDayState>, date: string) {
  const dates = [...days.keys()].sort()
  return {
    previous: dates.filter((day) => day < date).at(-1) ?? null,
    next: dates.find((day) => day > date) ?? null,
  }
}

/**
 * Historique, de la séance la plus récente à la plus ancienne. Les totaux tiennent compte du
 * mois et de la recherche, mais pas des groupes choisis : ils servent de compteurs aux filtres.
 * Une séance annulée concerne tout le groupe : la recherche d'un joueur ne la masque pas.
 */
export function getTrainingHistory(
  sessions: TrainingAttendanceSession[],
  players: PublicPlayer[],
  days: Map<string, TrainingDayState>,
  { groups, query, month }: { groups: HistoryGroup[]; query: string; month: string },
): { sessions: HistorySession[]; totals: HistoryCounts } {
  const totals = emptyCounts()
  const searchedPlayers = players.filter((player) => matchesSearch(query, [player.firstName, player.lastName, String(player.number)]))
  const history: HistorySession[] = []

  for (const [date, state] of days) {
    if (state !== 'cancelled' || !date.startsWith(month)) continue
    totals.cancelled += 1
    if (!groups.includes('cancelled')) continue
    const reason = sessions.find((session) => session.date === date)?.cancellation?.reason
    history.push({ date, counts: emptyCounts(), players: [], cancelledReason: reason || 'Annulée au planning' })
  }

  for (const session of sessions) {
    if (days.get(session.date) === 'cancelled' || (month && !session.date.startsWith(month))) continue
    const counts = emptyCounts()
    const selected: HistoryPlayer[] = []
    for (const player of searchedPlayers) {
      const status = playerStatus(session, player.number)
      if (!status) continue
      const group = STATUS_GROUP[status]
      counts[group] += 1
      totals[group] += 1
      if (groups.includes(group)) selected.push({ player, status })
    }
    if (selected.length > 0) history.push({ date: session.date, counts, players: selected })
  }

  return { sessions: history.sort((a, b) => b.date.localeCompare(a.date)), totals }
}
