'use client'

import dynamic from 'next/dynamic'
import type { MatchCalendarFocus } from '@/components/use-match-calendar-focus'
import type { Convocation } from '@/lib/convocations'
import type { TeamMatchResults } from '@/lib/match-results'
import type { MatchDayPlayer, PublicPlayer } from '@/lib/players'
import type { PlayerStats as PlayerStat } from '@/lib/stats'
import type { PlanningEvent } from '@/lib/team-planning-shared'
import type { TrainingAttendanceSession } from '@/lib/training-attendance'

const MatchDayHome = dynamic(() => import('@/components/match-day-home').then((module) => module.MatchDayHome), {
  loading: () => <p role="status" className="p-4 text-sm text-muted-foreground">Chargement du calendrier…</p>,
})
const MatchResultEntry = dynamic(() => import('@/components/match-result-entry').then((module) => module.MatchResultEntry), {
  loading: () => <p role="status" className="p-4 text-sm text-muted-foreground">Chargement des feuilles de match…</p>,
})

/** Onglet « Matchs » : prochain rendez-vous, puis calendrier détaillé chargé à la demande. */
export function DashboardMatchesTab({
  calendar,
  matchResults,
  tournamentEvents,
  convocations,
  convocationDates,
  rosterPlayers,
  matchDayPlayers,
  players,
  matchesPlayed,
  trainingAttendance,
  trainingAttendanceError,
  canManageMatches,
  onOpenTournaments,
  onConnect,
}: {
  calendar: MatchCalendarFocus
  matchResults: TeamMatchResults
  tournamentEvents: PlanningEvent[]
  convocations: Convocation[]
  convocationDates: string[]
  rosterPlayers: PublicPlayer[]
  matchDayPlayers: MatchDayPlayer[]
  players: PlayerStat[]
  matchesPlayed: number
  trainingAttendance: TrainingAttendanceSession[]
  trainingAttendanceError: boolean
  canManageMatches: boolean
  onOpenTournaments: (tournamentId: string) => void
  onConnect: () => void
}) {
  return (
    <div className="flex flex-col gap-5">
      <MatchDayHome
        entries={matchResults.entries}
        tournamentEvents={tournamentEvents}
        convocations={convocations}
        players={rosterPlayers}
        rosterPlayers={matchDayPlayers}
        convocationDates={convocationDates}
        canManageMatches={canManageMatches}
        onOpenTournaments={onOpenTournaments}
        onSelectMatch={calendar.selectMatch}
      />
      <div id="match-calendar" ref={calendar.calendarRef} className="scroll-mt-4">
        {calendar.loaded ? (
          <MatchResultEntry
            entries={matchResults.entries}
            matchesPlayed={matchesPlayed}
            players={rosterPlayers}
            playerStats={players}
            convocations={convocations}
            convocationDates={convocationDates}
            trainingAttendance={trainingAttendance}
            trainingAttendanceError={trainingAttendanceError}
            focusMatch={calendar.focusMatch}
            focusCallups={null}
            onConnect={onConnect}
          />
        ) : (
          <div role="status" className="rounded-xl border border-dashed border-accent/40 bg-card p-4 text-sm text-muted-foreground">
            Le calendrier détaillé se chargera à l’ouverture de cette section.
          </div>
        )}
      </div>
    </div>
  )
}
