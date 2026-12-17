'use client'

import { Ban, CalendarDays, CalendarPlus, Clock3, MapPin, Pencil, RefreshCw, Repeat, Trash2, UsersRound } from 'lucide-react'
import { MatchWeather } from '@/components/match-weather'
import type { TrainingAttendanceToView } from '@/components/team-planning-attendance-dialog'
import { hasMatchResult, PlanningMatchResult } from '@/components/team-planning-parts'
import { EVENT_COLORS, STATUS_LABELS, TOURNAMENT_FORMAT_LABELS, TYPE_LABELS } from '@/components/team-planning-styles'
import type { PublicPlayer } from '@/lib/players'
import {
  canRecordTrainingAttendance,
  formatDate,
  formatEventDateRange,
  formatWeekday,
  getDateParts,
  getEventAttendance,
} from '@/lib/team-planning-display'
import type { PlanningCardEvent } from '@/lib/team-planning-match-events'
import { createCalendarFile, getPlanningTeamLabel, type PlanningEvent } from '@/lib/team-planning-shared'
import type { TrainingAttendanceSession } from '@/lib/training-attendance-shared'

const ICON_BUTTON_CLASS = 'inline-flex size-8 shrink-0 items-center justify-center rounded-lg border border-border text-muted-foreground transition hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:size-9'

/** Télécharge un fichier .ics pour ajouter l'événement à l'agenda du téléphone. */
function downloadCalendarFile(event: PlanningEvent) {
  const file = new Blob([createCalendarFile(event)], { type: 'text/calendar;charset=utf-8' })
  const url = URL.createObjectURL(file)
  const link = document.createElement('a')
  link.href = url
  link.download = `esg-${event.date}-${event.id}.ics`
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** La météo s'affiche pour les événements à venir qui ne sont pas annulés. */
function getWeatherDetails(event: PlanningCardEvent, today: string) {
  if (event.date < today || event.status === 'cancelled') return null
  return event.weather ?? (event.type === 'training'
    ? { eventTime: event.startTime, homeAway: 'Domicile', opponent: '', venue: event.location }
    : null)
}

export function PlanningEventCard({
  event,
  canManage,
  today,
  players,
  trainingAttendance,
  attendanceOpenDate,
  matchResultExpanded,
  pendingDeleteId,
  pendingSeriesId,
  onToggleMatchResult,
  onViewAttendance,
  onEdit,
  onDelete,
  onCancelSeries,
  onOpenTraining,
}: {
  event: PlanningCardEvent
  canManage: boolean
  today: string
  players: PublicPlayer[]
  trainingAttendance: TrainingAttendanceSession[]
  attendanceOpenDate: string | null
  matchResultExpanded: boolean
  pendingDeleteId: string
  pendingSeriesId: string
  onToggleMatchResult: () => void
  onViewAttendance: (attendance: TrainingAttendanceToView) => void
  onEdit: (event: PlanningCardEvent, series?: boolean) => void
  onDelete: (event: PlanningCardEvent) => void
  onCancelSeries: (event: PlanningCardEvent) => void
  onOpenTraining: (date: string) => void
}) {
  const dateParts = getDateParts(event.date)
  const eventColors = EVENT_COLORS[event.type]
  const weatherDetails = getWeatherDetails(event, today)
  const attendance = getEventAttendance(event, trainingAttendance, players)
  const showTrainingAction = canManage && canRecordTrainingAttendance(event)
  const canEditEvent = canManage && event.source !== 'match-sheet'
  const viewAttendance = (canEdit: boolean) => {
    if (attendance) onViewAttendance({ date: event.date, title: event.title, canEdit, details: attendance })
  }

  return (
    <li
      className={`w-full min-w-0 rounded-2xl border border-l-[3px] p-3 shadow-sm transition hover:shadow-md md:p-4 ${event.status === 'cancelled' ? 'opacity-75' : ''} ${eventColors.card}`}
    >
      <div className="flex min-w-0 items-start gap-2 md:gap-4">
        <time
          dateTime={event.date}
          aria-label={formatDate(event.date)}
          className="flex w-10 shrink-0 flex-col items-center rounded-xl bg-muted/60 px-1 py-2 text-center leading-none md:w-14 md:py-2.5"
        >
          <span className="text-[10px] font-bold uppercase text-muted-foreground md:text-xs">{dateParts.weekday}</span>
          <span className="mt-1 text-xl font-black tabular-nums text-foreground md:text-2xl">{dateParts.day}</span>
          <span className="mt-1 text-[10px] font-semibold capitalize text-muted-foreground md:text-xs">{dateParts.month}</span>
        </time>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold md:text-xs ${eventColors.badge}`}>
              {TYPE_LABELS[event.type]}
            </span>
            {event.type === 'tournament' && event.tournamentFormat && (
              <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-bold text-primary md:text-xs">
                {TOURNAMENT_FORMAT_LABELS[event.tournamentFormat]}
              </span>
            )}
            <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold md:text-xs ${event.team === 'E1' ? 'bg-[#1e3a8a]/10 text-[#1e3a8a] dark:text-sky-200' : event.team === 'E2' ? 'bg-[#d4af37]/20 text-[#725200] dark:text-amber-200' : 'bg-muted text-muted-foreground'}`}>
              {getPlanningTeamLabel(event.team)}
            </span>
            {attendance && !showTrainingAction && (
              <button
                type="button"
                onClick={() => viewAttendance(false)}
                aria-label={`Voir les ${attendance.present} joueurs présents à l’entraînement du ${formatDate(event.date)}`}
                title="Voir la liste des joueurs présents"
                aria-haspopup="dialog"
                aria-expanded={attendanceOpenDate === event.date}
                className="inline-flex min-h-9 min-w-0 items-center justify-center gap-1 rounded-lg border border-emerald-500/25 bg-emerald-500/15 px-2 text-[10px] font-bold text-emerald-800 transition hover:bg-emerald-500/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:text-emerald-200 md:rounded-full md:text-xs"
              >
                <UsersRound aria-hidden="true" className="size-3 md:size-3.5" />
                {attendance.present} présents
              </button>
            )}
            {event.source === 'match-sheet' && event.notes && (
              <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-bold text-muted-foreground md:text-xs">
                {event.notes}
              </span>
            )}
            {event.status !== 'confirmed' && (
              <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold md:text-xs ${event.status === 'postponed' ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300' : 'bg-destructive/10 text-destructive'}`}>
                {STATUS_LABELS[event.status]}
              </span>
            )}
            {event.recurrenceGroupId && (
              <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-bold text-primary md:text-xs">
                <Repeat aria-hidden="true" className="size-3 md:size-3.5" />
                Chaque {formatWeekday(event.date)}
              </span>
            )}
          </div>

          <h3 className={`mt-1 max-w-full break-words text-sm font-black leading-snug sm:text-base md:text-lg ${event.status === 'cancelled' ? 'line-through' : ''}`}>
            {event.title}
          </h3>
          {hasMatchResult(event) && (
            <PlanningMatchResult event={event} expanded={matchResultExpanded} onToggle={onToggleMatchResult} />
          )}
          <div className="mt-1 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground md:text-sm">
            {(event.startTime || event.endTime || event.meetingTime) && (
              <span className="inline-flex items-center gap-1 whitespace-nowrap">
                <Clock3 aria-hidden="true" className="size-3.5 shrink-0 md:size-4" />
                {event.startTime && event.endTime
                  ? `${event.startTime}–${event.endTime}`
                  : event.startTime || event.endTime}
                {event.meetingTime && ` · RDV ${event.meetingTime}`}
              </span>
            )}
            {event.endDate > event.date && (
              <span className="inline-flex items-center gap-1 whitespace-nowrap">
                <CalendarDays aria-hidden="true" className="size-3.5 shrink-0 md:size-4" />
                {formatEventDateRange(event.date, event.endDate)}
              </span>
            )}
            <span className="inline-flex min-w-0 items-center gap-1">
              <MapPin aria-hidden="true" className="size-3.5 shrink-0 md:size-4" />
              <span className="truncate">{event.location}</span>
            </span>
            {weatherDetails && (
              <MatchWeather
                date={event.date}
                eventTime={weatherDetails.eventTime}
                homeAway={weatherDetails.homeAway}
                opponent={weatherDetails.opponent}
                today={today}
                venue={weatherDetails.venue}
                tone="light"
              />
            )}
            {canEditEvent && (
              <span className="inline-flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => downloadCalendarFile(event)}
                  aria-label={`Ajouter ${event.title} au calendrier avec un rappel 24 h avant`}
                  title="Ajouter au calendrier · rappel 24 h avant"
                  className={ICON_BUTTON_CLASS}
                >
                  <CalendarPlus aria-hidden="true" className="size-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onEdit(event)}
                  aria-label={`Modifier ${event.title}`}
                  title="Modifier cet événement"
                  className={ICON_BUTTON_CLASS}
                >
                  <Pencil aria-hidden="true" className="size-4" />
                </button>
              </span>
            )}
          </div>
          {event.notes && event.source !== 'match-sheet' && (
            <p title={event.notes} className="mt-1 line-clamp-1 text-xs text-muted-foreground md:text-sm">
              {event.notes}
            </p>
          )}
        </div>
      </div>

      {canEditEvent && (
        <div className="mt-3 flex min-w-0 flex-col items-stretch gap-2 border-t border-border/60 pt-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          {showTrainingAction ? (
            <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap">
              <button
                type="button"
                onClick={() => onOpenTraining(event.date)}
                title="Ouvrir la feuille de présence à cette date"
                className="inline-flex min-h-9 min-w-0 items-center justify-center gap-1.5 rounded-lg bg-primary px-2 text-[11px] font-bold text-primary-foreground transition hover:opacity-90 md:min-h-10 md:px-4 md:text-sm"
              >
                <Pencil aria-hidden="true" className="size-4 md:size-5" />
                Présence joueurs
              </button>
              {attendance && (
                <button
                  type="button"
                  onClick={() => viewAttendance(true)}
                  aria-label={`Voir les ${attendance.present} joueurs présents à l’entraînement du ${formatDate(event.date)}`}
                  title="Voir la liste des joueurs présents"
                  aria-haspopup="dialog"
                  aria-expanded={attendanceOpenDate === event.date}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-emerald-500/25 bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold text-emerald-800 transition hover:bg-emerald-500/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:text-emerald-200 md:text-xs"
                >
                  <UsersRound aria-hidden="true" className="size-3 md:size-3.5" />
                  {attendance.present} présents
                </button>
              )}
            </div>
          ) : <span aria-hidden="true" />}
          <div className="flex flex-wrap items-center justify-end gap-1">
            {event.date >= today && (
              <button
                type="button"
                onClick={() => onDelete(event)}
                disabled={pendingDeleteId === event.id}
                aria-label={event.recurrenceGroupId
                  ? `Supprimer ${event.title} à partir du ${formatDate(event.date)}`
                  : `Supprimer ${event.title}`}
                title={event.recurrenceGroupId
                  ? 'Supprimer uniquement cette occurrence'
                  : 'Supprimer cet événement futur'}
                className={`${ICON_BUTTON_CLASS} border-destructive/30 text-destructive hover:bg-destructive/5 disabled:opacity-50`}
              >
                {pendingDeleteId === event.id
                  ? <RefreshCw aria-hidden="true" className="size-4 animate-spin" />
                  : <Trash2 aria-hidden="true" className="size-4" />}
              </button>
            )}
            {event.recurrenceGroupId && (
              <>
                <button
                  type="button"
                  onClick={() => onEdit(event, true)}
                  aria-label={`Modifier toute la série ${event.title}`}
                  title="Modifier toute la série"
                  className={`${ICON_BUTTON_CLASS} border-primary/30 text-primary`}
                >
                  <Repeat aria-hidden="true" className="size-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onCancelSeries(event)}
                  disabled={pendingSeriesId === event.recurrenceGroupId}
                  aria-label={`Annuler la série ${event.title}`}
                  title="Annuler toute la série"
                  className={`${ICON_BUTTON_CLASS} border-destructive/30 text-destructive hover:bg-destructive/5 disabled:opacity-50`}
                >
                  {pendingSeriesId === event.recurrenceGroupId
                    ? <RefreshCw aria-hidden="true" className="size-4 animate-spin" />
                    : <Ban aria-hidden="true" className="size-4" />}
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </li>
  )
}
