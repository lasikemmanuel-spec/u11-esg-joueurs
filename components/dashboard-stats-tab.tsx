'use client'

import dynamic from 'next/dynamic'
import { useState, type ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'
import { PlayerSeasonList } from '@/components/player-season-list'
import { SeasonScoreboard, TeamResultList, TeamSwitch } from '@/components/season-results'
import { TeamStatsSummary } from '@/components/team-stats-summary'
import { TeamWatchList } from '@/components/team-watch-list'
import type { CohesionDay } from '@/lib/cohesion'
import type { Convocation } from '@/lib/convocations'
import type { TeamMatchResults } from '@/lib/match-results'
import type { PublicPlayer } from '@/lib/players'
import type { TeamKey } from '@/lib/season-stats'
import type { PlayerStats as PlayerStat } from '@/lib/stats'
import type { PlanningEvent } from '@/lib/team-planning-shared'
import type { TrainingAttendanceSession } from '@/lib/training-attendance'

export type StatsSection = 'team' | 'players' | 'matches'

const SECTIONS: { key: StatsSection; label: string }[] = [
  { key: 'team', label: 'L’équipe' },
  { key: 'players', label: 'Les joueurs' },
  { key: 'matches', label: 'Les matchs' },
]

const MatchCallupBreakdown = dynamic(() => import('@/components/match-callup-breakdown').then((module) => module.MatchCallupBreakdown), {
  loading: () => <p role="status" className="p-4 text-sm text-muted-foreground">Chargement des statistiques de matchs…</p>,
})
const TeamFormDynamics = dynamic(() => import('@/components/team-form-dynamics').then((module) => module.TeamFormDynamics), {
  loading: () => <p role="status" className="p-4 text-sm text-muted-foreground">Chargement de la dynamique d’équipe…</p>,
})
const MidSeasonReport = dynamic(() => import('@/components/mid-season-report').then((module) => module.MidSeasonReport), {
  loading: () => <p role="status" className="p-4 text-sm text-muted-foreground">Chargement du focus mi-saison…</p>,
})
/** Bloc replié par défaut : son contenu n'est chargé qu'à l'ouverture. */
function Fold({ title, children }: { title: string; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="flex flex-col gap-3">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="flex min-h-12 items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 text-left font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d4af37]"
      >
        {title}
        <ChevronDown aria-hidden="true" className={`size-5 shrink-0 ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && children}
    </div>
  )
}

/** Onglet « Statistiques U11 » et ses trois rubriques. */
export function DashboardStatsTab({
  section,
  onSectionChange,
  players,
  teamTrainingRate,
  rosterPlayers,
  convocations,
  matchResults,
  trainingAttendance,
  cohesionDays,
  cohesionEvents,
  matchDataErrors,
  onOpenPlayer,
}: {
  section: StatsSection
  onSectionChange: (section: StatsSection) => void
  players: PlayerStat[]
  teamTrainingRate: number | null
  rosterPlayers: PublicPlayer[]
  convocations: Convocation[]
  matchResults: TeamMatchResults
  trainingAttendance: TrainingAttendanceSession[]
  cohesionDays: CohesionDay[]
  cohesionEvents: PlanningEvent[]
  matchDataErrors: string[]
  onOpenPlayer: (playerNumber: number) => void
}) {
  const [team, setTeam] = useState<TeamKey>('E1')

  return (
    <div className="flex flex-col gap-4">
      <nav aria-label="Statistiques" className="flex gap-1.5 rounded-xl border border-accent/50 bg-muted/50 p-1.5">
        {SECTIONS.map(({ key, label }) => (
          <button
            key={key}
            type="button"
            aria-pressed={section === key}
            onClick={() => onSectionChange(key)}
            className={[
              'min-h-10 flex-1 rounded-lg px-3 py-2 text-sm font-semibold transition-all duration-200',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d4af37] focus-visible:ring-offset-2',
              section === key
                ? 'bg-gradient-to-r from-[#172554] via-[#1e3a8a] to-[#172554] text-amber-300 font-extrabold shadow-md border border-amber-400/40'
                : 'text-muted-foreground hover:bg-card hover:text-[#172554]',
            ].join(' ')}
          >
            {label}
          </button>
        ))}
      </nav>
      {section === 'team' && (
        <div className="flex flex-col gap-6">
          <SeasonScoreboard entries={matchResults.entries} team={team} onTeamChange={setTeam} />
          <TeamWatchList
            entries={matchResults.entries}
            rosterPlayers={rosterPlayers}
            trainingAttendance={trainingAttendance}
            teamTrainingRate={teamTrainingRate}
            onOpenPlayer={onOpenPlayer}
          />
          <div className="flex flex-col gap-2">
            <Fold title="Bilan détaillé et PDF">
              <TeamStatsSummary
                stats={{ players, teamTrainingRate }}
                matchResults={matchResults}
                trainingAttendance={trainingAttendance}
                convocations={convocations}
              />
            </Fold>
            <Fold title="Forme des deux équipes">
              <TeamFormDynamics matchResults={matchResults} />
            </Fold>
            <Fold title="Focus mi-saison">
              <MidSeasonReport
                rosterPlayers={rosterPlayers}
                trainingAttendance={trainingAttendance}
                convocations={convocations}
                cohesionDays={cohesionDays}
                cohesionEvents={cohesionEvents}
                matchTypes={matchResults.matchTypes}
                playerStats={players}
              />
            </Fold>
          </div>
        </div>
      )}
      {section === 'players' && (
        <PlayerSeasonList players={players} rosterPlayers={rosterPlayers} entries={matchResults.entries} onOpenPlayer={onOpenPlayer} />
      )}
      {section === 'matches' && (
        <div className="flex flex-col gap-3">
          <TeamSwitch team={team} onChange={setTeam} />
          <TeamResultList entries={matchResults.entries} team={team} />
          <Fold title="Convocations et événements">
            <MatchCallupBreakdown
              convocations={convocations}
              matchResults={matchResults}
              cohesionDays={cohesionDays}
              invitedCount={rosterPlayers.length}
              dataErrors={matchDataErrors}
            />
          </Fold>
        </div>
      )}
    </div>
  )
}
