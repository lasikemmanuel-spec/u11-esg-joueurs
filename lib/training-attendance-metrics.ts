import type { PublicPlayer } from '@/lib/players'
import type {
  TrainingAttendanceSession,
  TrainingAttendanceStatus,
} from '@/lib/training-attendance-shared'

export type CountedTrainingStatus = 'P' | 'AJ' | 'AI'
export type NonPresentTrainingStatus = Exclude<TrainingAttendanceStatus, 'P'>

export type TrainingSessionAttendanceDetails = {
  present: number
  total: number
  presentPlayers: PublicPlayer[]
  otherPlayers: { player: PublicPlayer; status: NonPresentTrainingStatus }[]
  missingPlayers: PublicPlayer[]
}

const NON_PRESENT_STATUSES = new Set<NonPresentTrainingStatus>(['AJ', 'AI', 'B', 'E'])

function comparePlayersByFirstName(a: PublicPlayer, b: PublicPlayer) {
  return (
    a.firstName.localeCompare(b.firstName, 'fr-FR') ||
    a.lastName.localeCompare(b.lastName, 'fr-FR') ||
    a.number - b.number
  )
}

export function isCountedTrainingStatus(status: string): status is CountedTrainingStatus {
  return status === 'P' || status === 'AJ' || status === 'AI'
}

export function getTrainingSessionAttendanceDetails(
  session: TrainingAttendanceSession | undefined,
  players: PublicPlayer[],
): TrainingSessionAttendanceDetails | null {
  if (!session || session.cancellation || players.length === 0) return null

  const presentPlayers: PublicPlayer[] = []
  const otherPlayers: { player: PublicPlayer; status: NonPresentTrainingStatus }[] = []
  const missingPlayers: PublicPlayer[] = []
  let countedPlayers = 0

  for (const player of players) {
    const status = session.playerStatuses[player.number]?.trim() ?? ''
    if (isCountedTrainingStatus(status)) countedPlayers += 1

    if (status === 'P') {
      presentPlayers.push(player)
    } else if (NON_PRESENT_STATUSES.has(status as NonPresentTrainingStatus)) {
      otherPlayers.push({ player, status: status as NonPresentTrainingStatus })
    } else {
      missingPlayers.push(player)
    }
  }

  if (countedPlayers === 0) return null

  presentPlayers.sort(comparePlayersByFirstName)
  otherPlayers.sort((a, b) => comparePlayersByFirstName(a.player, b.player))
  missingPlayers.sort(comparePlayersByFirstName)

  return {
    present: presentPlayers.length,
    total: players.length,
    presentPlayers,
    otherPlayers,
    missingPlayers,
  }
}

export function calculateTrainingAttendanceRate(presents: number, countedSessions: number): number | null {
  if (countedSessions <= 0) return null
  return Math.round((presents / countedSessions) * 100)
}

export function detectRepeatedTrainingAbsences(
  statuses: Array<string | undefined>,
  limit = 6,
): { absenceCount: number; sessionCount: number; repeated: boolean } {
  const recentStatuses = statuses
    .filter((status): status is string => Boolean(status))
    .slice(-limit)
  const absenceCount = recentStatuses.filter((status) => status === 'AJ' || status === 'AI').length
  return {
    absenceCount,
    sessionCount: recentStatuses.length,
    repeated: recentStatuses.length >= 3 && absenceCount >= 3,
  }
}

export function getPlayersWithRepeatedTrainingAbsences(
  sessions: TrainingAttendanceSession[],
  players: PublicPlayer[],
  limit = 6,
) {
  const today = new Date()
  today.setMinutes(today.getMinutes() - today.getTimezoneOffset())
  const todayKey = today.toISOString().slice(0, 10)

  const chronologicalSessions = sessions
    .filter((session) => !session.cancellation && session.date <= todayKey)
    .sort((a, b) => a.date.localeCompare(b.date))

  return players.flatMap((player) => {
    const statuses = chronologicalSessions.map((session) =>
      session.playerStatuses[player.number]?.trim() ?? '',
    )
    const result = detectRepeatedTrainingAbsences(statuses, limit)
    if (!result.repeated) return []
    return [{ player, ...result }]
  }).sort((a, b) =>
    b.absenceCount - a.absenceCount ||
    a.player.firstName.localeCompare(b.player.firstName, 'fr-FR') ||
    a.player.lastName.localeCompare(b.player.lastName, 'fr-FR'),
  )
}

export function getTrainingAttendanceCounts(
  sessions: TrainingAttendanceSession[],
  playerNumber: number,
): { presents: number; countedSessions: number } {
  let presents = 0
  let countedSessions = 0

  for (const session of sessions) {
    if (session.cancellation) continue
    const status = session.playerStatuses[playerNumber]?.trim() ?? ''
    if (!isCountedTrainingStatus(status)) continue
    countedSessions += 1
    if (status === 'P') presents += 1
  }

  return { presents, countedSessions }
}
