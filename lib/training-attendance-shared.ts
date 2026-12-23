import type { TrainingCancellation } from '@/lib/training-cancellations-shared'

export const TRAINING_ATTENDANCE_STATUSES = [
  { value: 'P', label: 'Présent', shortLabel: 'Présent' },
  { value: 'AJ', label: 'Absence justifiée', shortLabel: 'Absence justifiée' },
  { value: 'AI', label: 'Absence injustifiée', shortLabel: 'Absence injustifiée' },
  { value: 'B', label: 'Blessé', shortLabel: 'Blessé' },
  { value: 'E', label: 'Exempt', shortLabel: 'Exempt' },
] as const

export type TrainingAttendanceStatus = (typeof TRAINING_ATTENDANCE_STATUSES)[number]['value']

export type TrainingAttendanceSession = {
  date: string
  playerStatuses: Record<number, string>
  cancellation?: TrainingCancellation
}

export type TrainingAttendanceEntry = {
  number: number
  status: TrainingAttendanceStatus
}

export type TrainingAttendanceDraft = Record<number, TrainingAttendanceStatus | ''>

/** Jour à partir duquel la séance se saisit : la veille. */
export function trainingEntryOpeningDate(date: string) {
  const day = new Date(`${date}T12:00:00Z`)
  day.setUTCDate(day.getUTCDate() - 1)
  return day.toISOString().slice(0, 10)
}

/** La saisie ouvre la veille de la séance. « Aujourd'hui » s'entend à l'heure de Paris. */
export function isTrainingEntryClosed(date: string, now = new Date()) {
  // La locale en-CA écrit les dates au format AAAA-MM-JJ, comparable tel quel.
  return trainingEntryOpeningDate(date) > new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Paris',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now)
}

function knownStatus(value: string | undefined): TrainingAttendanceStatus | '' {
  return TRAINING_ATTENDANCE_STATUSES.find((status) => status.value === value)?.value ?? ''
}

/**
 * Point de départ de la saisie. Une séance vierge démarre avec tout le monde présent.
 * Dans une séance déjà commencée, un joueur sans statut reste à renseigner : on ne lui
 * invente pas une présence.
 */
export function initialAttendanceDraft(
  playerNumbers: number[],
  sheetStatuses: Record<number, string> | undefined,
  offlineStatuses: Record<number, string> | null,
): { statuses: TrainingAttendanceDraft; started: boolean } {
  const statuses: TrainingAttendanceDraft = {}
  let started = false
  for (const number of playerNumbers) {
    statuses[number] = knownStatus(sheetStatuses?.[number]?.trim() || offlineStatuses?.[number])
    // Une valeur inconnue du classeur compte aussi : elle ne doit pas devenir une présence.
    if (statuses[number] || sheetStatuses?.[number]?.trim()) started = true
  }
  if (!started) for (const number of playerNumbers) statuses[number] = 'P'
  return { statuses, started }
}
