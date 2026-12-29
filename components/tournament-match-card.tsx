'use client'

import { useState } from 'react'
import { Menu } from '@base-ui/react/menu'
import { Ellipsis, Pencil, Radio, Share2, Trash2, Users } from 'lucide-react'
import { formatPlayingTime } from '@/lib/live-match-shared'
import { formatMatchScore } from '@/lib/tournament-display'
import type { TournamentMatchProgress } from '@/lib/tournaments-shared'

function liveButton(match: TournamentMatchProgress) {
  if (match.isLiveAwaitingValidation) return { label: 'Valider', title: 'Valider le direct', className: 'border-amber-300 bg-amber-300 text-[#172554]' }
  const green = 'border-emerald-500 bg-emerald-500 text-emerald-950'
  if (match.isLiveInProgress) return { label: 'Reprendre', title: 'Reprendre le direct', className: green }
  return { label: 'Direct', title: 'Lancer le direct', className: green }
}

const barButton = 'inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border px-2 text-[13px] font-black transition active:scale-95 disabled:opacity-50 motion-reduce:transition-none'
const plainButton = 'border-border bg-muted/50 hover:bg-muted'
const menuItem = 'flex min-h-11 cursor-pointer items-center gap-2 rounded-lg px-3 text-[13px] font-bold outline-none data-highlighted:bg-muted'

/**
 * Détail d'un match, déplié sous sa ligne : horaire, buteurs, composition et actions.
 * L'adversaire, le score, l'équipe et la phase sont déjà sur la ligne. Toucher la bulle la referme.
 */
export function TournamentMatchCard({
  match,
  saving,
  shortPlayerName,
  onClose,
  onEditLineup,
  onOpenLive,
  onEdit,
  onRemove,
}: {
  match: TournamentMatchProgress
  saving: boolean
  shortPlayerName: (number: number) => string
  onClose: () => void
  onEditLineup: () => void
  onOpenLive: () => void
  onEdit: () => void
  onRemove: () => void
}) {
  const [shareStatus, setShareStatus] = useState('')
  const scorers = match.players.filter((p) => p.goals > 0)
  const assisters = match.players.filter((p) => p.assists > 0)
  // Seuls les matchs créés dans le tournoi (colonne 0) ont ces actions ; les autres viennent du calendrier Matchs.
  const isStandalone = match.slotColumn === 0
  const isLiveStarted = match.isLiveInProgress || match.isLiveAwaitingValidation
  const isLiveDone = match.mode === 'live' && !isLiveStarted
  const canEditLineup = !isLiveDone && !isLiveStarted
  // Un match qui a déjà un score ne propose plus le direct, sauf s'il reste à terminer.
  const canOpenLive = isLiveStarted || (!isLiveDone && match.goalsFor === null)
  const hasLineup = match.starters.length > 0
  const live = liveButton(match)
  const names = (numbers: number[]) => numbers.map(shortPlayerName).join(' · ')
  const groups = [
    { key: 'goals' as const, icon: '⚽', label: 'Buteurs', players: scorers, className: 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-200' },
    { key: 'assists' as const, icon: '🅰️', label: 'Passeurs', players: assisters, className: 'bg-sky-500/15 text-sky-800 dark:text-sky-200' },
  ]

  /** Menu de partage du téléphone ; à défaut, le message est copié. */
  const share = async () => {
    const goals = scorers.map((p) => `${shortPlayerName(p.number)}${p.goals > 1 ? ` ×${p.goals}` : ''}`).join(', ')
    const score = match.goalsFor === null ? 'vs' : formatMatchScore(match)
    const text = `ESG ${score} ${match.opponent || 'Adversaire'}${goals ? `\n⚽ ${goals}` : ''}`
    setShareStatus('')
    try {
      if (navigator.share) await navigator.share({ text })
      else {
        await navigator.clipboard.writeText(text)
        setShareStatus('Message copié.')
      }
    } catch (error) {
      // Fermer le menu de partage sans rien envoyer n'est pas une erreur.
      if (!(error instanceof Error && error.name === 'AbortError')) setShareStatus('Partage impossible.')
    }
  }

  return (
    <div
      onClick={(event) => {
        const target = event.target as HTMLElement
        // Le menu « ⋯ » est affiché hors de la bulle : ses touchers remontent ici sans devoir la fermer.
        if (!event.currentTarget.contains(target) || target.closest('button, [data-actions]')) return
        onClose()
      }}
      className="cursor-pointer rounded-2xl border border-white/40 bg-background/95 p-3 text-foreground backdrop-blur-xl"
    >
      <p className="text-xs font-bold text-muted-foreground">
        {match.kickoffTime ? `${match.kickoffTime} · ` : ''}
        {match.periods} × {match.minutesPerPeriod} min
        {match.mode === 'live' && !match.isLiveInProgress ? ` · validé en direct (${formatPlayingTime(match.elapsedSeconds)})` : ''}
      </p>

      {groups.map((group) => group.players.length > 0 && (
        <div key={group.key} className="mt-2 flex flex-wrap items-center gap-1.5">
          <span className="w-20 shrink-0 text-xs font-black">
            <span aria-hidden="true">{group.icon} </span>
            {group.label}
          </span>
          {group.players.map((p) => (
            <span key={p.number} className={`rounded-full px-2.5 py-1 text-xs font-extrabold ${group.className}`}>
              {shortPlayerName(p.number)}{p[group.key] > 1 ? ` ×${p[group.key]}` : ''}
            </span>
          ))}
        </div>
      ))}

      {match.starters.length === 0 && match.substitutes.length === 0 ? (
        match.playedPlayers.length > 0 && (
          <p className="mt-2 text-[13px] leading-relaxed">
            {names(match.playedPlayers)}
            <span className="text-muted-foreground"> · titulaires non renseignés</span>
          </p>
        )
      ) : (
        <p className="mt-2 text-[13px] leading-relaxed">
          <span className="sr-only">Titulaires : </span>
          <span className="font-semibold">{match.starters.length ? names(match.starters) : 'Titulaires non renseignés'}</span>
          <span className="block text-muted-foreground">Remp. {match.substitutes.length ? names(match.substitutes) : 'aucun'}</span>
        </p>
      )}

      {isStandalone && (
        <div data-actions className="mt-3 flex gap-1.5">
          {canEditLineup && (
            <button
              type="button"
              disabled={saving}
              onClick={onEditLineup}
              aria-label={hasLineup ? 'Modifier la compo' : 'Faire la compo'}
              className={`${barButton} ${hasLineup ? plainButton : 'border-[#172554] bg-[#172554] text-amber-300 hover:bg-blue-900'}`}
            >
              <Users aria-hidden="true" className="size-4" />
              Compo
            </button>
          )}
          {canOpenLive && (
            <button type="button" disabled={saving} onClick={onOpenLive} aria-label={live.title} className={`${barButton} ${live.className}`}>
              <Radio aria-hidden="true" className="size-4" />
              {live.label}
            </button>
          )}
          <button type="button" disabled={saving} onClick={onEdit} aria-label="Résultat / Modifier" className={`${barButton} ${plainButton}`}>
            <Pencil aria-hidden="true" className="size-4" />
            Résultat
          </button>
          <Menu.Root>
            <Menu.Trigger disabled={saving} aria-label={`Autres actions, match ${match.matchNumber}`} className={`${barButton} ${plainButton} max-w-11`}>
              <Ellipsis aria-hidden="true" className="size-4" />
            </Menu.Trigger>
            <Menu.Portal>
              <Menu.Positioner side="top" align="end" sideOffset={6} className="z-50">
                <Menu.Popup className="min-w-52 rounded-xl border border-border bg-background p-1 text-foreground shadow-xl outline-none">
                  <Menu.Item onClick={() => void share()} className={menuItem}>
                    <Share2 aria-hidden="true" className="size-4" />
                    Partager le résultat
                  </Menu.Item>
                  <Menu.Item onClick={onRemove} className={`${menuItem} text-destructive`}>
                    <Trash2 aria-hidden="true" className="size-4" />
                    Supprimer le match
                  </Menu.Item>
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>
        </div>
      )}
      <p aria-live="polite" className="text-center text-xs font-bold text-muted-foreground">{shareStatus}</p>
    </div>
  )
}
