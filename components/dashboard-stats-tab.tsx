'use client'

import dynamic from 'next/dynamic'
import { TeamStatsSummary } from '@/components/team-stats-summary'
import type { CohesionDay } from '@/lib/cohesion'
import type { Convocation } from '@/lib/convocations'
import type { TeamMatchResults } from '@/lib/match-results'
import type { PublicPlayer } from '@/lib/players'
import type { PlayerStats as PlayerStat } from '@/lib/stats'
import type { PlanningEvent } from '@/lib/team-planning-shared'
import type { TrainingAttendanceSession } from '@/lib/training-attendance'

export type StatsSection = 'players' | 'playingTime' | 'dynamics' | 'matches' | 'midSeason'

const SECTIONS: { key: StatsSection; label: string }[] = [
  { key: 'players', label: 'Joueurs' },
  { key: 'playingTime', label: 'Temps de jeu' },
  { key: 'dynamics', label: 'Forme & Équipes' },
  { key: 'matches', label: 'Événements & Convocations' },
  { key: 'midSeason', label: 'Focus mi-saison' },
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
const SeasonPlayingTime = dynamic(() => import('@/components/season-playing-time').then((module) => module.SeasonPlayingTime), {
  loading: () => <p role="status" className="p-4 text-sm text-muted-foreground">Chargement du temps de jeu…</p>,
})
const PlayerStats = dynamic(() => import('@/components/player-stats').then((module) => module.PlayerStats), {
  loading: () => <p role="status" className="p-4 text-sm text-muted-foreground">Chargement des statistiques joueurs…</p>,
})

/** Onglet « Statistiques U11 » et ses cinq rubriques. */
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
  return (
    <div className="flex flex-col gap-4">
      <nav aria-label="Statistiques" className="grid grid-cols-2 gap-2 sm:flex rounded-xl border border-accent/50 bg-muted/50 p-1.5">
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
      {section === 'players' && (
        <div className="flex flex-col gap-4">
          <TeamStatsSummary
            stats={{ players, teamTrainingRate }}
            matchResults={matchResults}
            trainingAttendance={trainingAttendance}
            convocations={convocations}
            rosterPlayers={rosterPlayers}
            onOpenPlayer={onOpenPlayer}
          />
          <PlayerStats players={players} />
        </div>
      )}
      {section === 'playingTime' && (
        <SeasonPlayingTime entries={matchResults.entries} rosterPlayers={rosterPlayers} onOpenPlayer={onOpenPlayer} />
      )}
      {section === 'dynamics' && <TeamFormDynamics matchResults={matchResults} />}
      {section === 'matches' && (
        <MatchCallupBreakdown
          convocations={convocations}
          matchResults={matchResults}
          cohesionDays={cohesionDays}
          invitedCount={rosterPlayers.length}
          dataErrors={matchDataErrors}
        />
      )}
      {section === 'midSeason' && (
        <MidSeasonReport
          rosterPlayers={rosterPlayers}
          trainingAttendance={trainingAttendance}
          convocations={convocations}
          cohesionDays={cohesionDays}
          cohesionEvents={cohesionEvents}
          matchTypes={matchResults.matchTypes}
          playerStats={players}
        />
      )}
    </div>
  )
}
