'use client'

import { useEffect } from 'react'
import { MapPin, Pencil, RefreshCw, Trash2, UsersRound } from 'lucide-react'
import type { TrainingAttendanceToView } from '@/components/team-planning-attendance-dialog'
import {
  hasMatchResult,
  PlanningDialogCloseButton,
  PlanningDialogHeader,
  PlanningMatchResult,
} from '@/components/team-planning-parts'
import { EVENT_COLORS, TOURNAMENT_FORMAT_LABELS, TYPE_LABELS } from '@/components/team-planning-styles'
import type { PublicPlayer } from '@/lib/players'
import {
  canRecordTrainingAttendance,
  formatDate,
  formatEventDateRange,
  getEventAttendance,
  isSecretSantaEvent,
} from '@/lib/team-planning-display'
import type { PlanningCardEvent } from '@/lib/team-planning-match-events'
import { getPlanningTeamLabel } from '@/lib/team-planning-shared'
import type { TrainingAttendanceSession } from '@/lib/training-attendance-shared'

/** Événements d'un jour choisi dans le calendrier du mois ou de l'année. */
export function PlanningDateDialog({
  date,
  events,
  canManage,
  today,
  players,
  trainingAttendance,
  attendanceOpenDate,
  expandedMatchResultIds,
  pendingDeleteId,
  onClose,
  onToggleMatchResult,
  onViewAttendance,
  onEdit,
  onDelete,
  onOpenTraining,
}: {
  date: string
  events: PlanningCardEvent[]
  canManage: boolean
  today: string
  players: PublicPlayer[]
  trainingAttendance: TrainingAttendanceSession[]
  /** Date de l'entraînement dont la fenêtre des présences est ouverte par-dessus. */
  attendanceOpenDate: string | null
  expandedMatchResultIds: Set<string>
  pendingDeleteId: string
  onClose: () => void
  onToggleMatchResult: (eventId: string) => void
  onViewAttendance: (attendance: TrainingAttendanceToView) => void
  onEdit: (event: PlanningCardEvent) => void
  onDelete: (event: PlanningCardEvent) => void
  onOpenTraining: (date: string) => void
}) {
  const attendanceOpen = attendanceOpenDate !== null

  useEffect(() => {
    // Échap ferme d'abord la fenêtre des présences, ouverte par-dessus.
    if (attendanceOpen) return
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [attendanceOpen, onClose])

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-[#08132f]/65 p-4 backdrop-blur-sm"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="planning-date-events-title"
        className={`flex max-h-[90dvh] w-full flex-col overflow-hidden rounded-2xl border border-[#d4af37]/60 bg-card shadow-2xl sm:rounded-3xl ${events.length <= 1 ? 'max-w-lg' : 'max-w-xl'}`}
      >
        <PlanningDialogHeader
          titleId="planning-date-events-title"
          capitalize
          title={`Événements du ${formatDate(date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}`}
        >
          <PlanningDialogCloseButton label="Fermer les événements" onClick={onClose} />
        </PlanningDialogHeader>
        <div className="min-h-0 overflow-y-auto p-4">
          <p className="mb-3 text-xs text-muted-foreground">
            {events.length} événement{events.length === 1 ? '' : 's'}
          </p>
          {events.length === 0 ? (
            <p className="rounded-lg bg-muted/40 px-3 py-2 text-sm text-muted-foreground">
              Aucun événement à cette date avec les filtres sélectionnés.
            </p>
          ) : (
            <ul className={`grid gap-2 ${events.length > 1 ? 'sm:grid-cols-2' : 'grid-cols-1'}`}>
              {events.map((event) => {
                const attendance = getEventAttendance(event, trainingAttendance, players)
                const showTrainingAction = canManage && canRecordTrainingAttendance(event)
                const secretSanta = isSecretSantaEvent(event)

                return (
                  <li
                    key={event.id}
                    className={`relative overflow-hidden rounded-xl border border-border/70 border-l-[3px] p-3 shadow-sm ${EVENT_COLORS[event.type].card} ${secretSanta ? 'planning-christmas-card' : ''}`}
                  >
                    {secretSanta && (
                      <>
                        <span aria-hidden="true" className="planning-christmas-flake planning-christmas-flake-one">❄</span>
                        <span aria-hidden="true" className="planning-christmas-flake planning-christmas-flake-two">❄</span>
                        <span aria-hidden="true" className="planning-christmas-flake planning-christmas-flake-three">❄</span>
                      </>
                    )}
                    <div className="relative z-10 flex items-start justify-between gap-2">
                      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${EVENT_COLORS[event.type].badge}`}>
                          {TYPE_LABELS[event.type]}
                        </span>
                        {event.type === 'tournament' && event.tournamentFormat && (
                          <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-bold text-primary">
                            {TOURNAMENT_FORMAT_LABELS[event.tournamentFormat]}
                          </span>
                        )}
                        <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-bold text-muted-foreground">
                          {getPlanningTeamLabel(event.team)}
                        </span>
                        {attendance && (
                          <button
                            type="button"
                            onClick={() => onViewAttendance({
                              date: event.date,
                              title: event.title,
                              canEdit: showTrainingAction,
                              details: attendance,
                            })}
                            aria-label={`Voir les ${attendance.present} joueurs présents à l’entraînement du ${formatDate(event.date)}`}
                            title="Voir la liste des joueurs présents"
                            aria-haspopup="dialog"
                            aria-expanded={attendanceOpenDate === event.date}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-emerald-500/25 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-800 transition hover:bg-emerald-500/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:text-emerald-200"
                          >
                            <UsersRound aria-hidden="true" className="size-3" />
                            {attendance.present} présents
                          </button>
                        )}
                      </div>
                      {canManage && event.source !== 'match-sheet' && (
                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onEdit(event)}
                            aria-label={`Modifier ${event.title}`}
                            title="Modifier"
                            className="inline-flex size-9 items-center justify-center rounded-lg border border-border bg-background/70 text-foreground transition hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          >
                            <Pencil aria-hidden="true" className="size-3.5" />
                          </button>
                          {event.date >= today && (
                            <button
                              type="button"
                              onClick={() => onDelete(event)}
                              disabled={pendingDeleteId === event.id}
                              aria-label={`Supprimer ${event.title}`}
                              title={event.recurrenceGroupId
                                ? 'Supprimer uniquement cette occurrence'
                                : 'Supprimer cet événement futur'}
                              className="inline-flex size-9 items-center justify-center rounded-lg border border-destructive/30 bg-background/70 text-destructive transition hover:bg-destructive/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
                            >
                              {pendingDeleteId === event.id
                                ? <RefreshCw aria-hidden="true" className="size-3.5 animate-spin" />
                                : <Trash2 aria-hidden="true" className="size-3.5" />}
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                    {event.notes && (
                      <p className="relative z-10 mt-2 w-fit max-w-full break-words rounded-full bg-muted px-2.5 py-1 text-[10px] font-semibold text-muted-foreground">
                        {event.notes}
                      </p>
                    )}
                    <h4 className="relative z-10 mt-1 font-black text-foreground">
                      {secretSanta && <span aria-hidden="true" className="planning-christmas-santa mr-1.5 inline-block">🎅</span>}
                      {event.title}
                    </h4>
                    {hasMatchResult(event) && (
                      <PlanningMatchResult
                        compact
                        event={event}
                        expanded={expandedMatchResultIds.has(event.id)}
                        onToggle={() => onToggleMatchResult(event.id)}
                      />
                    )}
                    <div className="relative z-10 mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
                      {(event.startTime || event.endTime || event.meetingTime) && (
                        <span>
                          {event.startTime && event.endTime
                            ? `${event.startTime}–${event.endTime}`
                            : event.startTime || event.endTime}
                          {event.meetingTime && ` · RDV ${event.meetingTime}`}
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1">
                        <MapPin aria-hidden="true" className="size-3.5 shrink-0" />
                        {event.location}
                      </span>
                      {event.endDate > event.date && (
                        <span>{formatEventDateRange(event.date, event.endDate)}</span>
                      )}
                    </div>
                    {showTrainingAction && (
                      <div className="relative z-10 mt-2.5 border-t border-border/50 pt-2">
                        <button
                          type="button"
                          onClick={() => onOpenTraining(event.date)}
                          className="inline-flex min-h-8 items-center gap-1.5 rounded-lg bg-primary px-2.5 text-xs font-bold text-primary-foreground transition hover:opacity-90"
                        >
                          <Pencil aria-hidden="true" className="size-3.5" />
                          Présence joueurs
                        </button>
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      </section>
    </div>
  )
}
