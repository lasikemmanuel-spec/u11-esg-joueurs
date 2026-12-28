'use client'

import { formatPlayingTime } from '@/lib/live-match-shared'
import { Clock, Pencil, Radio, Trash2, Users } from 'lucide-react'
import { displayShortDate, formatMatchScore, teamLabel } from '@/lib/tournament-display'
import type { TournamentMatchProgress } from '@/lib/tournaments-shared'

function scoreClassName(match: TournamentMatchProgress) {
  if (match.isLiveInProgress || match.resultLabel.startsWith('Victoire')) return 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
  if (match.resultLabel.startsWith('Défaite')) return 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
  if (match.resultLabel === 'Nul') return 'bg-amber-400/20 text-amber-800 dark:text-amber-200'
  return 'bg-muted text-muted-foreground'
}

function liveButton(match: TournamentMatchProgress) {
  if (match.isLiveAwaitingValidation) return { label: 'Valider le direct', className: 'bg-amber-300 text-[#172554]' }
  if (match.isLiveInProgress) return { label: 'Reprendre le direct', className: 'bg-emerald-500 text-emerald-950' }
  return {
    label: 'Lancer le direct',
    className: 'border border-emerald-600/35 bg-emerald-500/10 text-emerald-800 hover:bg-emerald-500/20 dark:text-emerald-200',
  }
}

/** Un match du tournoi : phase, horaire, score, buteurs, composition et actions. */
export function TournamentMatchCard({
  match,
  showTeam,
  saving,
  shortPlayerName,
  onEditLineup,
  onOpenLive,
  onEdit,
  onRemove,
}: {
  match: TournamentMatchProgress
  showTeam: boolean
  saving: boolean
  shortPlayerName: (number: number) => string
  onEditLineup: () => void
  onOpenLive: () => void
  onEdit: () => void
  onRemove: () => void
}) {
  const scorers = match.players.filter((p) => p.goals > 0)
  const assisters = match.players.filter((p) => p.assists > 0)
  // Seuls les matchs créés dans le tournoi (colonne 0) ont ces actions ; les autres viennent du calendrier Matchs.
  const isStandalone = match.slotColumn === 0
  const isLiveDone = match.mode === 'live' && !match.isLiveInProgress && !match.isLiveAwaitingValidation
  const canEditLineup = !isLiveDone && !match.isLiveInProgress && !match.isLiveAwaitingValidation
  const hasLineup = match.starters.length > 0
  const live = liveButton(match)

  return (
    <li className="rounded-xl border border-border bg-background p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="rounded-md bg-[#172554]/10 px-2 py-0.5 text-[10px] font-black uppercase text-[#172554] dark:bg-sky-400/15 dark:text-sky-200">
              {match.stage || `Match ${match.matchNumber}`}
            </span>
            {showTeam && (
              <span className="rounded-md bg-sky-500/10 px-2 py-0.5 text-[10px] font-black text-sky-800 dark:text-sky-200">
                {teamLabel(match.team)}
              </span>
            )}
            <span className="text-[11px] font-semibold text-muted-foreground">
              Match {match.matchNumber} · {displayShortDate(match.date)}
              {match.kickoffTime ? ` · ${match.kickoffTime}` : ''}
            </span>
            <span className="inline-flex items-center gap-1 rounded-md bg-muted px-2 py-0.5 text-[10px] font-bold text-muted-foreground">
              <Clock aria-hidden="true" className="size-3" />
              {match.periods} × {match.minutesPerPeriod} min
            </span>
          </div>
          <p className="text-sm font-black">
            ESG vs {match.opponent || 'Adversaire'}
          </p>
        </div>

        <div className="text-right">
          <span className={`inline-block rounded-lg px-2.5 py-1 text-sm font-black tabular-nums ${scoreClassName(match)}`}>
            {formatMatchScore(match)}
          </span>
          {match.mode === 'live' && !match.isLiveInProgress && (
            <p className="mt-0.5 text-[10px] font-bold text-sky-700 dark:text-sky-300">
              Validé en direct ({formatPlayingTime(match.elapsedSeconds)})
            </p>
          )}
        </div>
      </div>

      {(scorers.length > 0 || assisters.length > 0) && (
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
          {scorers.length > 0 && (
            <span>
              <strong className="text-foreground">Buts :</strong>{' '}
              {scorers.map((p) => `${shortPlayerName(p.number)}${p.goals > 1 ? ` ×${p.goals}` : ''}`).join(', ')}
            </span>
          )}
          {assisters.length > 0 && (
            <span>
              <strong className="text-foreground">Passes :</strong>{' '}
              {assisters.map((p) => `${shortPlayerName(p.number)}${p.assists > 1 ? ` ×${p.assists}` : ''}`).join(', ')}
            </span>
          )}
        </div>
      )}

      {match.starters.length === 0 && match.substitutes.length === 0 && match.playedPlayers.length > 0 && (
        <p className="mt-2 rounded-lg bg-muted/60 px-2.5 py-1.5 text-[11px] leading-relaxed">
          <strong className="text-foreground">Joueurs :</strong>{' '}
          {match.playedPlayers.map(shortPlayerName).join(', ')}
          <span className="text-muted-foreground"> · titulaires non renseignés</span>
        </p>
      )}

      {(match.starters.length > 0 || match.substitutes.length > 0) && (
        <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
          <p className="rounded-lg bg-sky-500/10 px-2.5 py-1.5 text-[11px] leading-relaxed">
            <strong className="text-sky-700 dark:text-sky-300">Titulaires :</strong>{' '}
            {match.starters.length ? match.starters.map(shortPlayerName).join(', ') : 'non renseignés'}
          </p>
          <p className="rounded-lg bg-amber-500/10 px-2.5 py-1.5 text-[11px] leading-relaxed">
            <strong className="text-amber-800 dark:text-amber-200">Remplaçants :</strong>{' '}
            {match.substitutes.length ? match.substitutes.map(shortPlayerName).join(', ') : 'aucun'}
          </p>
        </div>
      )}

      {isStandalone && (
        <div className="mt-2.5 flex flex-wrap items-center gap-2 border-t border-border/60 pt-2.5">
          {canEditLineup && (
            <button
              type="button"
              disabled={saving}
              onClick={onEditLineup}
              className={`inline-flex min-h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-black transition disabled:opacity-50 ${
                hasLineup ? 'border border-border bg-muted/50 hover:bg-muted' : 'bg-[#172554] text-amber-300 hover:bg-blue-900'
              }`}
            >
              <Users aria-hidden="true" className="size-3.5" />
              {hasLineup ? 'Modifier la compo' : 'Faire la compo'}
            </button>
          )}
          {!isLiveDone && (
            <button
              type="button"
              disabled={saving}
              onClick={onOpenLive}
              className={`inline-flex min-h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-black transition disabled:opacity-50 ${live.className}`}
            >
              <Radio aria-hidden="true" className="size-3.5" />
              {live.label}
            </button>
          )}
          <button
            type="button"
            disabled={saving}
            onClick={onEdit}
            className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-border bg-muted/50 px-3 text-xs font-bold hover:bg-muted disabled:opacity-50"
          >
            <Pencil aria-hidden="true" className="size-3.5" />
            Résultat / Modifier
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={onRemove}
            aria-label={`Supprimer le match ${match.matchNumber}`}
            className="ml-auto inline-flex min-h-8 items-center gap-1 rounded-lg px-2 text-xs font-bold text-destructive hover:bg-destructive/10 disabled:opacity-50"
          >
            <Trash2 aria-hidden="true" className="size-3.5" />
          </button>
        </div>
      )}
    </li>
  )
}
