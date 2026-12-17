'use client'

import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { ClipboardCheck, UsersRound } from 'lucide-react'
import { PlanningDialogCloseButton, PlanningDialogHeader } from '@/components/team-planning-parts'
import { NON_PRESENT_STATUS_BADGES } from '@/components/team-planning-styles'
import { formatDate } from '@/lib/team-planning-display'
import type { TrainingSessionAttendanceDetails } from '@/lib/training-attendance-metrics'

export type TrainingAttendanceToView = {
  date: string
  title: string
  canEdit: boolean
  details: TrainingSessionAttendanceDetails
}

/** Liste des présents et des absents d'un entraînement, affichée par-dessus le planning. */
export function TrainingAttendanceDialog({
  attendance,
  onClose,
  onEdit,
}: {
  attendance: TrainingAttendanceToView
  onClose: () => void
  onEdit: (date: string) => void
}) {
  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [onClose])

  if (typeof document === 'undefined') return null
  const { details } = attendance
  const otherCount = details.otherPlayers.length + details.missingPlayers.length

  return createPortal(
    <div
      className="fixed inset-0 z-[130] flex items-end justify-center bg-[#08132f]/65 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="training-attendance-details-title"
        className="flex max-h-[82dvh] w-full max-w-xl flex-col overflow-hidden rounded-t-3xl border-x border-t border-[#d4af37]/60 bg-card shadow-2xl sm:max-h-[90dvh] sm:rounded-3xl sm:border"
      >
        <PlanningDialogHeader
          titleId="training-attendance-details-title"
          headingLevel="h2"
          capitalize
          title={`${attendance.title} · ${formatDate(attendance.date, {
            weekday: 'long',
            day: 'numeric',
            month: 'long',
            year: 'numeric',
          })}`}
        >
          <PlanningDialogCloseButton label="Fermer la liste des présences" onClick={onClose} />
        </PlanningDialogHeader>

        <div className="min-h-0 overflow-y-auto p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3.5 py-2.5">
            <p className="inline-flex items-center gap-2 text-sm font-black text-emerald-900 dark:text-emerald-200">
              <UsersRound aria-hidden="true" className="size-4 shrink-0" />
              {details.present} présent{details.present === 1 ? '' : 's'} sur {details.total} joueurs
            </p>
            {details.total > 0 && (
              <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-extrabold tabular-nums text-emerald-800 dark:text-emerald-200">
                {Math.round((details.present / details.total) * 100)}%
              </span>
            )}
          </div>

          <section className="mt-4">
            <h3 className="text-sm font-extrabold text-foreground">
              Joueurs présents ({details.present})
            </h3>
            {details.presentPlayers.length > 0 ? (
              <ul className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {details.presentPlayers.map((player) => (
                  <li
                    key={player.number}
                    className="flex items-center gap-2.5 rounded-xl border border-emerald-500/25 bg-emerald-500/5 px-3 py-2 text-sm shadow-xs"
                  >
                    <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-[#14234e] to-[#26478c] text-xs font-black tabular-nums text-amber-300 ring-1 ring-amber-300/40">
                      {player.number}
                    </span>
                    <span className="min-w-0 flex-1 truncate font-semibold text-foreground">
                      {player.firstName} <span className="font-bold uppercase">{player.lastName}</span>
                    </span>
                    {player.position && (
                      <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">
                        {player.position}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 rounded-lg bg-muted/50 px-3 py-2 text-sm text-muted-foreground">
                Aucun joueur présent enregistré.
              </p>
            )}
          </section>

          {otherCount > 0 && (
            <details className="mt-4 rounded-xl border border-border/70 bg-muted/30 p-3">
              <summary className="cursor-pointer text-sm font-bold text-foreground">
                Absents &amp; autres statuts ({otherCount})
              </summary>
              <ul className="mt-2.5 grid gap-1.5 sm:grid-cols-2">
                {details.otherPlayers.map(({ player, status }) => (
                  <li key={player.number} className="flex min-w-0 items-center justify-between gap-2 rounded-lg border border-border/50 bg-card px-3 py-2 text-xs">
                    <span className="min-w-0 truncate font-semibold text-foreground">
                      {player.firstName} <span className="uppercase">{player.lastName}</span>
                    </span>
                    <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-bold ${NON_PRESENT_STATUS_BADGES[status].className}`}>
                      {NON_PRESENT_STATUS_BADGES[status].label}
                    </span>
                  </li>
                ))}
                {details.missingPlayers.map((player) => (
                  <li key={player.number} className="flex min-w-0 items-center justify-between gap-2 rounded-lg border border-border/50 bg-card px-3 py-2 text-xs">
                    <span className="min-w-0 truncate font-semibold text-foreground">
                      {player.firstName} <span className="uppercase">{player.lastName}</span>
                    </span>
                    <span className="shrink-0 rounded-full border border-border bg-muted px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">
                      Non renseigné
                    </span>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>

        <footer className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-border/60 bg-background/95 px-4 py-3">
          {attendance.canEdit && (
            <button
              type="button"
              onClick={() => onEdit(attendance.date)}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-primary px-4 text-xs font-bold text-primary-foreground transition hover:opacity-90 sm:text-sm"
            >
              <ClipboardCheck aria-hidden="true" className="size-4" />
              Modifier les présences
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-10 items-center justify-center rounded-xl border border-border px-4 text-xs font-bold text-foreground transition hover:bg-muted sm:text-sm"
          >
            Fermer
          </button>
        </footer>
      </section>
    </div>,
    document.body,
  )
}
