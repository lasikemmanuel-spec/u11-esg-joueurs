'use client'

import { useState } from 'react'
import dynamic from 'next/dynamic'
import { ChevronLeft } from 'lucide-react'
import type { TeamMatchResults } from '@/lib/match-results'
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
 * ouvert depuis ce calendrier. Quitter l'onglet referme l'entraînement.
 */
export function DashboardPlanningTab({
  canManage,
  canTakeAttendance,
  matchResults,
  rosterPlayers,
  trainingAttendance,
  trainingAttendanceError,
  onPrepareCancellation,
}: {
  canManage: boolean
  canTakeAttendance: boolean
  matchResults: TeamMatchResults
  rosterPlayers: PublicPlayer[]
  trainingAttendance: TrainingAttendanceSession[]
  trainingAttendanceError: boolean
  onPrepareCancellation: (date: string) => void
}) {
  const [trainingFocusDate, setTrainingFocusDate] = useState<string | null>(null)

  if (!trainingFocusDate) {
    return (
      <TeamPlanning
        canManage={canManage}
        matches={matchResults.entries}
        players={rosterPlayers}
        trainingAttendance={trainingAttendance}
        onOpenTraining={setTrainingFocusDate}
      />
    )
  }

  return (
    <div className="flex flex-col gap-3">
      <button
        type="button"
        onClick={() => setTrainingFocusDate(null)}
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
          initialDate={trainingFocusDate}
          onPrepareCancellation={onPrepareCancellation}
        />
      )}
    </div>
  )
}
