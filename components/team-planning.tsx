'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import dynamic from 'next/dynamic'
import { useRouter } from 'next/navigation'
import { CalendarDays } from 'lucide-react'
import {
  TrainingAttendanceDialog,
  type TrainingAttendanceToView,
} from '@/components/team-planning-attendance-dialog'
import { PlanningMonthCalendar, PlanningYearCalendar } from '@/components/team-planning-calendars'
import { PlanningDateDialog } from '@/components/team-planning-date-dialog'
import { PlanningEventCard } from '@/components/team-planning-event-card'
import { PlanningEventFormDialog } from '@/components/team-planning-event-form'
import {
  PlanEventButton,
  PlanningPeriodNav,
  PlanningRefreshButton,
  PlanningToolbar,
  PlanningViewSwitch,
} from '@/components/team-planning-toolbar'
import { usePlanningEventForm } from '@/components/use-planning-event-form'
import { useTeamPlanningEvents } from '@/components/use-team-planning-events'
import type { MatchSheetEntry } from '@/lib/match-results'
import type { PublicPlayer } from '@/lib/players'
import type { TrainingAttendanceSession } from '@/lib/training-attendance-shared'
import { getPlanningPeriodRange, shiftPlanningPeriod, type PlanningPeriodView } from '@/lib/team-planning-calendar'
import {
  formatPlanningPeriod,
  getEventsOnDate,
  sortEvents,
  toDateKey,
  toggleEventTypes,
} from '@/lib/team-planning-display'
import { getScheduledMatchPlanningEvents, type PlanningCardEvent } from '@/lib/team-planning-match-events'
import { findTournamentPlanningEvent } from '@/lib/tournament-agenda'
import { PLANNING_EVENT_TYPES, planningEventOverlapsDateRange, type PlanningEvent } from '@/lib/team-planning-shared'

const MatchResultPlannerDialog = dynamic(
  () => import('@/components/match-result-planner-dialog').then((module) => module.MatchResultPlannerDialog),
  { loading: () => <p role="status" className="fixed inset-x-4 bottom-4 z-[110] rounded-xl bg-card p-4 text-sm text-muted-foreground shadow-xl">Chargement du formulaire…</p> },
)

export function TeamPlanning({
  canManage,
  matches,
  tournamentEvents,
  players,
  trainingAttendance,
  onOpenTraining,
}: {
  canManage: boolean
  matches: MatchSheetEntry[]
  tournamentEvents: PlanningCardEvent[]
  players: PublicPlayer[]
  trainingAttendance: TrainingAttendanceSession[]
  onOpenTraining: (date: string) => void
}) {
  const router = useRouter()
  const planning = useTeamPlanningEvents()
  const { events, loading, loadError, notice, setNotice, actionError, setActionError } = planning
  const form = usePlanningEventForm({ replaceEvents: planning.replaceEvents, setNotice, setActionError })

  const [view, setView] = useState<PlanningPeriodView>('week')
  const [selectedTypes, setSelectedTypes] = useState<PlanningEvent['type'][]>(() => [...PLANNING_EVENT_TYPES])
  const [periodAnchorDate, setPeriodAnchorDate] = useState(() => toDateKey(new Date()))
  /** Jour choisi dans le calendrier du mois ou de l'année, dont les événements s'ouvrent en fenêtre. */
  const [selectedDate, setSelectedDate] = useState<string | null>(null)
  const [expandedMatchResultIds, setExpandedMatchResultIds] = useState<Set<string>>(() => new Set())
  const [attendanceToView, setAttendanceToView] = useState<TrainingAttendanceToView | null>(null)
  const [matchPlannerOpen, setMatchPlannerOpen] = useState(false)
  const [matchPlannerSeed, setMatchPlannerSeed] = useState<{ date: string; team: 'E1' | 'E2' }>(
    () => ({ date: toDateKey(new Date()), team: 'E1' }),
  )

  const today = toDateKey(new Date())
  const allEvents = useMemo(
    () => [
      ...events,
      ...getScheduledMatchPlanningEvents(matches, events, today),
      // Tournois de l'onglet Tournois qui n'ont pas d'événement dans le planning.
      ...tournamentEvents.filter((tournament) => tournament.source === 'tournament' && !findTournamentPlanningEvent(events, {
        name: tournament.title,
        team: tournament.team as 'E1' | 'E2' | 'both',
        startDate: tournament.date,
        endDate: tournament.endDate,
      })),
    ],
    [events, matches, tournamentEvents, today],
  )
  const periodRange = getPlanningPeriodRange(view, periodAnchorDate)
  const periodEvents = useMemo(() => {
    const range = getPlanningPeriodRange(view, periodAnchorDate)
    return allEvents.filter((event) =>
      planningEventOverlapsDateRange(event.date, event.endDate, range.startDate, range.endDate),
    )
  }, [allEvents, view, periodAnchorDate])
  const visibleEvents = useMemo(
    () => sortEvents(periodEvents.filter((event) => selectedTypes.includes(event.type))),
    [periodEvents, selectedTypes],
  )
  const showsCalendar = view === 'year' || view === 'month'
  const dateDialogOpen = showsCalendar && Boolean(selectedDate)

  const hasBlockingDialogOpen = form.formOpen || Boolean(attendanceToView) || dateDialogOpen

  useEffect(() => {
    if (!hasBlockingDialogOpen) return
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previousOverflow
    }
  }, [hasBlockingDialogOpen])

  const openNewEventForm = () => {
    setMatchPlannerOpen(false)
    form.openNew()
  }

  const editEvent = (event: PlanningEvent, series = false) => {
    setSelectedDate(null)
    form.openEdit(event, series)
  }

  const openMatchPlanner = (date: string, team: 'E1' | 'E2') => {
    form.hide()
    setMatchPlannerSeed({ date, team })
    setMatchPlannerOpen(true)
    setNotice('')
    setActionError('')
  }

  const closeMatchPlanner = useCallback(() => setMatchPlannerOpen(false), [])

  const handleMatchPlannerSaved = useCallback((sheetTitle: string, date: string) => {
    setMatchPlannerOpen(false)
    setPeriodAnchorDate(date)
    setNotice(`Match ajouté à « ${sheetTitle} ».`)
    router.refresh()
  }, [router, setNotice])

  const changeView = (nextView: PlanningPeriodView) => {
    setView(nextView)
    setSelectedDate(null)
  }

  const shiftPeriod = (direction: -1 | 1) => {
    setPeriodAnchorDate((current) => shiftPlanningPeriod(view, current, direction))
    setSelectedDate(null)
  }

  const openMonth = (monthStart: string) => {
    setPeriodAnchorDate(monthStart)
    setSelectedDate(null)
    setView('month')
  }

  const toggleMatchResult = (eventId: string) => {
    setExpandedMatchResultIds((current) => {
      const next = new Set(current)
      if (next.has(eventId)) next.delete(eventId)
      else next.add(eventId)
      return next
    })
  }

  const closeDateDialog = useCallback(() => setSelectedDate(null), [])
  const closeAttendance = useCallback(() => setAttendanceToView(null), [])

  const openTrainingFromDialog = (date: string) => {
    setAttendanceToView(null)
    setSelectedDate(null)
    onOpenTraining(date)
  }

  const showAllTypes = () => setSelectedTypes([...PLANNING_EVENT_TYPES])
  const calendarReady = !loading && !loadError

  return (
    <section className="mx-auto flex w-full flex-col gap-3 sm:gap-5 md:max-w-2xl 2xl:max-w-3xl">
      <header className="flex flex-col gap-1">
        <div className="flex items-center justify-between gap-2">
          <h2 className="flex min-w-0 items-center gap-2 text-xl font-black text-foreground md:text-2xl">
            <CalendarDays aria-hidden="true" className="size-6 text-primary md:size-7" />
            Planning
          </h2>
          <div className="flex shrink-0 items-center gap-1.5">
            {canManage && <PlanEventButton onClick={openNewEventForm} />}
            <PlanningRefreshButton loading={loading} onClick={() => void planning.loadEvents()} />
          </div>
        </div>
      </header>

      <PlanningToolbar
        selectedTypes={selectedTypes}
        onToggleTypes={(types) => setSelectedTypes((current) => toggleEventTypes(current, types))}
        onShowAllTypes={showAllTypes}
      />
      <PlanningViewSwitch view={view} onChange={changeView} />

      {notice && <p role="status" className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm">{notice}</p>}
      {actionError && <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive">{actionError}</p>}
      {loadError && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-destructive/40 bg-destructive/5 p-4 text-sm">
          <span>{loadError}</span>
          <button type="button" onClick={() => void planning.loadEvents()} className="font-bold underline underline-offset-2">Réessayer</button>
        </div>
      )}

      {canManage && form.formOpen && <PlanningEventFormDialog form={form} onSelectMatch={openMatchPlanner} />}

      {canManage && matchPlannerOpen && (
        <MatchResultPlannerDialog
          initialDate={matchPlannerSeed.date}
          initialTeam={matchPlannerSeed.team}
          onClose={closeMatchPlanner}
          onSaved={handleMatchPlannerSaved}
        />
      )}

      <PlanningPeriodNav
        label={formatPlanningPeriod(view, periodRange.startDate, periodRange.endDate)}
        onShift={shiftPeriod}
      />

      {calendarReady && view === 'month' && (
        <PlanningMonthCalendar
          monthStart={periodRange.startDate}
          events={visibleEvents}
          today={today}
          selectedDate={selectedDate}
          onSelectDate={setSelectedDate}
        />
      )}

      {calendarReady && dateDialogOpen && selectedDate && (
        <PlanningDateDialog
          date={selectedDate}
          events={getEventsOnDate(visibleEvents, selectedDate)}
          canManage={canManage}
          today={today}
          players={players}
          trainingAttendance={trainingAttendance}
          attendanceOpenDate={attendanceToView?.date ?? null}
          expandedMatchResultIds={expandedMatchResultIds}
          pendingDeleteId={planning.pendingDeleteId}
          onClose={closeDateDialog}
          onToggleMatchResult={toggleMatchResult}
          onViewAttendance={setAttendanceToView}
          onEdit={(event) => editEvent(event)}
          onDelete={(event) => void planning.deleteEvent(event)}
          onOpenTraining={openTrainingFromDialog}
        />
      )}

      {calendarReady && view === 'year' && (
        <PlanningYearCalendar
          startDate={periodRange.startDate}
          endDate={periodRange.endDate}
          events={visibleEvents}
          today={today}
          selectedDate={selectedDate}
          onSelectDate={setSelectedDate}
          onOpenMonth={openMonth}
        />
      )}

      {loading ? (
        <p role="status" className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">Chargement du planning…</p>
      ) : loadError || view === 'year' || (view === 'month' && selectedDate) ? null : visibleEvents.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-muted/20 p-8 text-center">
          <CalendarDays aria-hidden="true" className="mx-auto size-8 text-muted-foreground" />
          <p className="mt-2 font-semibold">
            {periodEvents.length === 0
              ? 'Aucun événement pour cette période.'
              : 'Aucun événement avec les filtres sélectionnés.'}
          </p>
          {periodEvents.length > 0 && (
            <button
              type="button"
              onClick={showAllTypes}
              className="mt-3 text-sm font-bold text-primary underline underline-offset-4"
            >
              Tout afficher
            </button>
          )}
          {canManage && !form.formOpen && (
            <button type="button" onClick={openNewEventForm} className="group mt-3 inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-amber-200/70 bg-gradient-to-r from-[#f4d45e] via-[#d4af37] to-[#f4d45e] px-4 text-sm font-black text-blue-950 shadow-md transition duration-200 hover:-translate-y-0.5 hover:shadow-lg">
              Planifier un événement <span aria-hidden="true" className="transition-transform duration-200 group-hover:animate-bounce">⚽</span>
            </button>
          )}
        </div>
      ) : (
        <ul className="grid gap-2 sm:gap-3">
          {visibleEvents.map((event) => (
            <PlanningEventCard
              key={event.id}
              event={event}
              canManage={canManage}
              today={today}
              players={players}
              trainingAttendance={trainingAttendance}
              attendanceOpenDate={attendanceToView?.date ?? null}
              matchResultExpanded={expandedMatchResultIds.has(event.id)}
              pendingDeleteId={planning.pendingDeleteId}
              pendingSeriesId={planning.pendingSeriesId}
              onToggleMatchResult={() => toggleMatchResult(event.id)}
              onViewAttendance={setAttendanceToView}
              onEdit={editEvent}
              onDelete={(item) => void planning.deleteEvent(item)}
              onCancelSeries={(item) => void planning.cancelSeries(item)}
              onOpenTraining={onOpenTraining}
            />
          ))}
        </ul>
      )}

      {attendanceToView && (
        <TrainingAttendanceDialog
          attendance={attendanceToView}
          onClose={closeAttendance}
          onEdit={openTrainingFromDialog}
        />
      )}
    </section>
  )
}
