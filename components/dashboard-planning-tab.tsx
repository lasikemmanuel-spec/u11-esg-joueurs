'use client'

import { useState } from 'react'
import dynamic from 'next/dynamic'
import { ChevronLeft, ChevronRight, ClipboardList } from 'lucide-react'
import type { TrainingAttendanceView } from '@/components/training-attendance-manager'
import type { TeamMatchResults } from '@/lib/match-results'
import type { PlanningEvent } from '@/lib/team-planning-shared'
import type { PublicPlayer } from '@/lib/players'
import type { TrainingAttendanceSession } from '@/lib/training-attendance'

const TeamPlanning = dynamic(() => import('@/components/team-planning').then((module) => module.TeamPlanning), {
  loading: () => <p role="status" className="p-4 text-sm text-muted-foreground">Chargement du planning…</p>,
})
const TrainingAttendanceManager = dynamic(() => import('@/components/training-attendance-manager').then((module) => module.TrainingAttendanceManager), {
  loading: () => <p role="status" className="p-4 text-sm text-muted-foreground">Chargement des présences…</p>,
})

/**
 * Onglet « Planning » : le calendrier de l'équipe, ou les présences d'un entraînement
 * ouvert depuis ce calendrier et leur historique. Quitter l'onglet referme l'entraînement.
 */
export function DashboardPlanningTab({
  canManage,
  canTakeAttendance,
  matchResults,
  tournamentEvents,
  rosterPlayers,
  trainingAttendance,
  trainingAttendanceError,
  onPrepareCancellation,
}: {
  canManage: boolean
  canTakeAttendance: boolean
  matchResults: TeamMatchResults
  tournamentEvents: PlanningEvent[]
  rosterPlayers: PublicPlayer[]
  trainingAttendance: TrainingAttendanceSession[]
  trainingAttendanceError: boolean
  onPrepareCancellation: (date: string) => void
}) {
  const [training, setTraining] = useState<{ date: string | null; view: TrainingAttendanceView } | null>(null)

  if (!training) {
    return (
      <div className="planning-surface flex flex-col gap-3 rounded-2xl bg-card p-3 sm:p-5">
        {canTakeAttendance && (
          <button
            type="button"
            onClick={() => setTraining({ date: null, view: 'history' })}
            className="mx-auto flex min-h-16 w-full items-center gap-3 rounded-2xl bg-primary px-3 py-2.5 text-left text-primary-foreground shadow-md transition hover:bg-primary/90 active:scale-[0.99] md:max-w-2xl 2xl:max-w-3xl"
          >
            <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary-foreground/15">
              <ClipboardList aria-hidden="true" className="size-6" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-base font-black">Gestion entraînement</span>
              <span className="block text-xs font-medium opacity-85">Présences et historique des séances</span>
            </span>
            <ChevronRight aria-hidden="true" className="size-6 shrink-0" />
          </button>
        )}
        <TeamPlanning
          canManage={canManage}
          matches={matchResults.entries}
          tournamentEvents={tournamentEvents}
          players={rosterPlayers}
          trainingAttendance={trainingAttendance}
          onOpenTraining={(date) => setTraining({ date, view: 'entry' })}
        />
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-3">
      <button
        type="button"
        onClick={() => setTraining(null)}
        className="inline-flex min-h-10 w-fit items-center gap-1 rounded-lg border border-border px-3 text-sm font-semibold text-foreground transition hover:bg-muted"
      >
        <ChevronLeft aria-hidden="true" className="size-4" />
        Retour au planning
      </button>
      {canTakeAttendance && (
        <TrainingAttendanceManager
          players={rosterPlayers}
          sessions={trainingAttendance}
          loadError={trainingAttendanceError}
          initialDate={training.date}
          initialView={training.view}
          onPrepareCancellation={onPrepareCancellation}
        />
      )}
    </div>
  )
}
