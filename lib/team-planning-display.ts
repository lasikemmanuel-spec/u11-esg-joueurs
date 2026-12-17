import { MATCH_SEASON_END, MATCH_SEASON_START } from '@/lib/match-season'
import type { PublicPlayer } from '@/lib/players'
import type { PlanningPeriodView } from '@/lib/team-planning-calendar'
import type { PlanningCardEvent } from '@/lib/team-planning-match-events'
import type { PlanningEvent } from '@/lib/team-planning-shared'
import { getTrainingSessionAttendanceDetails } from '@/lib/training-attendance-metrics'
import type { TrainingAttendanceSession } from '@/lib/training-attendance-shared'

/** Présences d'un entraînement, ou null pour les autres types d'événement. */
export function getEventAttendance(
  event: Pick<PlanningEvent, 'type' | 'date'>,
  trainingAttendance: TrainingAttendanceSession[],
  players: PublicPlayer[],
) {
  return event.type === 'training'
    ? getTrainingSessionAttendanceDetails(
        trainingAttendance.find((session) => session.date === event.date),
        players,
      )
    : null
}

/** La feuille de présence n'est ouverte que pour les entraînements maintenus de la saison en cours. */
export function canRecordTrainingAttendance(event: Pick<PlanningEvent, 'type' | 'status' | 'date'>) {
  return event.type === 'training' &&
    event.status !== 'cancelled' &&
    event.date >= MATCH_SEASON_START &&
    event.date <= MATCH_SEASON_END
}

export function toDateKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export function addDays(dateKey: string, days: number) {
  const date = new Date(`${dateKey}T12:00:00`)
  date.setDate(date.getDate() + days)
  return toDateKey(date)
}

/** Un événement (hors tournoi) qui finit avant son heure de début se termine le lendemain. */
export function getEventEndDate(
  date: string,
  type: PlanningEvent['type'],
  startTime: string,
  endTime: string,
) {
  return date && type !== 'tournament' && startTime && endTime && endTime <= startTime
    ? addDays(date, 1)
    : date
}

export function formatDate(dateKey: string, options: Intl.DateTimeFormatOptions = {}) {
  return new Date(`${dateKey}T12:00:00`).toLocaleDateString('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    ...options,
  })
}

export function formatWeekday(dateKey: string) {
  return new Date(`${dateKey}T12:00:00`).toLocaleDateString('fr-FR', { weekday: 'long' })
}

function formatWeekRange(startDate: string, endDate: string) {
  const shortDate = (date: string, includeYear = false) => new Date(`${date}T12:00:00`).toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'short',
    ...(includeYear ? { year: 'numeric' } : {}),
  })
  return `${shortDate(startDate)} – ${shortDate(endDate, true)}`
}

export function formatPlanningPeriod(view: PlanningPeriodView, startDate: string, endDate: string) {
  if (view === 'week') return formatWeekRange(startDate, endDate)
  if (view === 'month') return formatMonthName(startDate)
  return `${startDate.slice(0, 4)}–${endDate.slice(0, 4)}`
}

export function formatEventDateRange(startDate: string, endDate: string) {
  const format = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'short',
    ...(date.slice(0, 4) !== startDate.slice(0, 4) ? { year: 'numeric' } : {}),
  })
  return `Du ${format(startDate)} au ${format(endDate)}`
}

export function getDateParts(dateKey: string) {
  const date = new Date(`${dateKey}T12:00:00`)
  return {
    weekday: date.toLocaleDateString('fr-FR', { weekday: 'short' }).replace(/\.$/, ''),
    day: date.toLocaleDateString('fr-FR', { day: 'numeric' }),
    month: date.toLocaleDateString('fr-FR', { month: 'short' }).replace(/\.$/, ''),
  }
}

export function formatMonthName(dateKey: string) {
  return new Date(`${dateKey}T12:00:00`).toLocaleDateString('fr-FR', {
    month: 'long',
    year: 'numeric',
  })
}

export function sortEvents<T extends Pick<PlanningEvent, 'date' | 'startTime'>>(events: T[]) {
  return [...events].sort((a, b) => `${a.date}T${a.startTime}`.localeCompare(`${b.date}T${b.startTime}`))
}

export function isSecretSantaEvent(event: Pick<PlanningEvent, 'title' | 'notes'>) {
  return /secret\s+santa/i.test(`${event.title} ${event.notes}`)
}

/** Un événement de nuit (fin le lendemain) n'apparaît que le jour où il commence. */
export function getEventsOnDate(events: PlanningCardEvent[], dateKey: string) {
  return events.filter((event) => {
    const isOvernightEvent = event.type !== 'tournament' &&
      event.endDate === addDays(event.date, 1)
    return isOvernightEvent
      ? event.date === dateKey
      : event.date <= dateKey && event.endDate >= dateKey
  })
}

/** Libellé lu par les lecteurs d'écran pour un jour du calendrier. */
export function describeCalendarDay(dateKey: string, events: Pick<PlanningEvent, 'title'>[]) {
  const dateLabel = formatDate(dateKey, { weekday: 'long', day: 'numeric', month: 'long' })
  const eventLabel = events.length > 0
    ? `, ${events.length} événement${events.length === 1 ? '' : 's'} : ${events.map((event) => event.title).join(', ')}`
    : ', aucun événement'
  return {
    ariaLabel: `${dateLabel}${eventLabel}`,
    title: events.map((event) => event.title).join(', ') || dateLabel,
  }
}

/** Les mois de la saison, en commençant par le mois en cours s'il en fait partie. */
export function orderMonthsFromCurrent(monthStarts: string[], today: string) {
  const currentMonthIndex = monthStarts.indexOf(`${today.slice(0, 7)}-01`)
  return currentMonthIndex > 0
    ? [...monthStarts.slice(currentMonthIndex), ...monthStarts.slice(0, currentMonthIndex)]
    : monthStarts
}

/** Ajoute ou retire un groupe de types : s'ils sont tous affichés on les masque, sinon on les affiche tous. */
export function toggleEventTypes(
  current: PlanningEvent['type'][],
  types: readonly PlanningEvent['type'][],
) {
  const shouldSelect = !types.every((type) => current.includes(type))
  return shouldSelect
    ? [...new Set([...current, ...types])]
    : current.filter((type) => !types.includes(type))
}
