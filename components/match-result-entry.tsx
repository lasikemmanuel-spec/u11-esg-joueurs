'use client'

import { useMemo, useState } from 'react'
import dynamic from 'next/dynamic'
import { Search } from 'lucide-react'
import { CallupScheduleEntry } from '@/components/callup-schedule-entry'
import { useMatchLineups } from '@/components/match-lineup-planner'
import { MatchCalendarCard, type MatchCardData } from '@/components/match-calendar-card'
import { MatchCalendarDay } from '@/components/match-calendar-day'
import { MatchCalendarHeader, MatchEntryAccessNotice } from '@/components/match-calendar-header'
import { MatchCallupsSheetDialog } from '@/components/match-callups-sheet-dialog'
import { useMatchCalendarView, type CallupsFocus, type MatchCalendarFocus } from '@/components/use-match-calendar-view'
import { useMatchEntryStatus } from '@/components/use-match-entry-status'
import { useMatchResultEditor } from '@/components/use-match-result-editor'
import type { Convocation } from '@/lib/convocations'
import {
  canDeleteMatchDay,
  canScheduleDayCallup,
  getCompletedConvocationDates,
  getMatchCardState,
  hasStartedConvocation,
  localToday,
  matchKey,
} from '@/lib/match-calendar'
import type { MatchSheetEntry } from '@/lib/match-results'
import type { PublicPlayer } from '@/lib/players'
import type { PlayerStats } from '@/lib/stats'
import type { TrainingAttendanceSession } from '@/lib/training-attendance'

const MatchResultForm = dynamic(() => import('@/components/match-result-form').then((module) => module.MatchResultForm), {
  loading: () => <p role="status" className="fixed inset-x-4 bottom-4 z-[110] rounded-xl bg-card p-4 text-sm text-muted-foreground shadow-xl">Chargement du formulaire…</p>,
})

export function MatchResultEntry({
  entries,
  matchesPlayed,
  players,
  playerStats,
  convocations,
  convocationDates,
  trainingAttendance,
  trainingAttendanceError,
  focusMatch,
  focusCallups,
  onConnect,
}: {
  entries: MatchSheetEntry[]
  matchesPlayed: number
  players: PublicPlayer[]
  playerStats: PlayerStats[]
  convocations: Convocation[]
  convocationDates: string[]
  trainingAttendance: TrainingAttendanceSession[]
  trainingAttendanceError: boolean
  focusMatch: MatchCalendarFocus
  focusCallups: CallupsFocus
  onConnect: () => void
}) {
  const { status, canManage } = useMatchEntryStatus()
  const view = useMatchCalendarView({ entries, ready: status !== null, focusMatch, focusCallups })
  const editor = useMatchResultEditor({
    onSaved: (date) => view.showMonth(date.slice(0, 7)),
    onDayDeleted: view.closeCallupFor,
  })
  const matchLineups = useMatchLineups(canManage)
  const [callupsSheet, setCallupsSheet] = useState<MatchSheetEntry | null>(null)
  const completedConvocationDates = useMemo(
    () => getCompletedConvocationDates(convocationDates, convocations, players),
    [convocationDates, convocations, players],
  )

  if (!status) return null

  const today = localToday()
  const cardData: MatchCardData = {
    entries,
    matchesPlayed,
    players,
    playerStats,
    convocations,
    trainingAttendance,
    matchLineups,
    matchSheetOpenRequest: view.matchSheetOpenRequest,
  }

  return (
    <section aria-labelledby="match-entry-title" className="overflow-hidden rounded-2xl border border-[#d4af37]/30 bg-card shadow-md">
      <MatchCalendarHeader month={view.month} onMonthChange={view.changeMonth} />
      <div className="p-3 sm:p-4">
        <MatchEntryAccessNotice enabled={status.enabled} signedIn={status.role !== null} onConnect={onConnect} />

        {editor.notice && <p role="status" className="mt-3 text-sm font-semibold text-emerald-700 dark:text-emerald-300">{editor.notice}</p>}
        {editor.error && <p role="alert" className="mt-3 text-sm font-semibold text-destructive">{editor.error}</p>}

        {editor.open && canManage && (
          <MatchResultForm
            draft={editor.draft}
            editingSlot={editor.editingSlot}
            formMinimized={editor.formMinimized}
            pending={editor.pending}
            pendingDeletion={editor.pendingDeletion !== null}
            error={editor.error}
            onSubmit={editor.save}
            onDraftChange={editor.setDraft}
            onClose={editor.closeForm}
            onMinimize={editor.minimizeForm}
            onRestore={editor.restoreForm}
          />
        )}

        {canManage && matchLineups.error && (
          <p role="alert" className="mt-3 text-sm font-medium text-destructive">{matchLineups.error}</p>
        )}
        <div className="mt-4 flex flex-col gap-2">
          <label className="flex min-h-10 items-center gap-2 rounded-xl border border-border bg-background px-3 focus-within:ring-2 focus-within:ring-[#d4af37]">
            <Search aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
            <input
              type="search"
              aria-label="Rechercher un adversaire dans le mois sélectionné"
              value={view.opponentSearch}
              onChange={(event) => view.setOpponentSearch(event.target.value)}
              placeholder="Rechercher un adversaire…"
              className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
            />
          </label>
          {view.dayEntries.length === 0 ? (
            <p className="rounded-lg bg-muted px-3 py-4 text-center text-sm text-muted-foreground">
              {view.opponentSearch.trim()
                ? 'Aucun adversaire ne correspond à la recherche.'
                : 'Aucun match enregistré pour ce mois.'}
            </p>
          ) : view.dayEntries.map((day) => {
            const { date } = day
            const canScheduleCallup = canScheduleDayCallup(day, canManage)
            const convocationStarted = hasStartedConvocation(convocationDates, date)
            const callupOpen = view.openCallupDate === date
            return (
              <MatchCalendarDay
                key={date}
                day={day}
                expanded={view.expandedDayDate === date}
                canScheduleCallup={canScheduleCallup}
                callupOpen={callupOpen}
                convocationsComplete={completedConvocationDates.has(date)}
                canDelete={canDeleteMatchDay({
                  day,
                  canManage,
                  opponentSearch: view.opponentSearch,
                  convocationStarted,
                  callupOpen,
                  today,
                })}
                deleting={editor.pendingDeletion === `day-${date}`}
                busy={editor.busy}
                onToggle={() => view.toggleDay(date)}
                onToggleCallup={() => view.toggleCallup(date)}
                onDelete={() => editor.removeMatch(date, undefined, day.matches.length)}
                callupPanel={callupOpen && canScheduleCallup ? (
                  <CallupScheduleEntry
                    key={date}
                    players={players}
                    playerStats={playerStats}
                    convocations={convocations}
                    convocationDates={convocationDates}
                    scheduledMatchDates={entries.map((entry) => entry.date)}
                    initialDate={date}
                    trainingAttendance={trainingAttendance}
                    trainingAttendanceError={trainingAttendanceError}
                    matchEntries={entries}
                    matchesPlayed={matchesPlayed}
                    onClose={view.closeCallup}
                    onOpenMatchSheet={view.openMatchSheetFromCallup}
                  />
                ) : null}
              >
                {day.matches.map((entry) => {
                  const key = matchKey(entry)
                  return (
                    <MatchCalendarCard
                      key={key}
                      match={entry}
                      date={date}
                      today={today}
                      state={getMatchCardState({ entry, date, today, canManage, convocationStarted })}
                      canManage={canManage}
                      expanded={view.expandedMatchKeys.has(key)}
                      busy={editor.busy}
                      data={cardData}
                      onToggle={() => view.toggleMatch(key)}
                      onEdit={() => editor.startEdit(entry)}
                      onDelete={() => editor.removeMatch(date, entry, day.matches.length)}
                      onShowCallups={() => setCallupsSheet(entry)}
                      onOpenLineup={() => view.requestMatchSheet(date, entry)}
                    />
                  )
                })}
              </MatchCalendarDay>
            )
          })}
        </div>
        {callupsSheet && (
          <MatchCallupsSheetDialog
            match={callupsSheet}
            convocations={convocations}
            onClose={() => setCallupsSheet(null)}
          />
        )}
      </div>
    </section>
  )
}
