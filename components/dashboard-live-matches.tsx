'use client'

import dynamic from 'next/dynamic'
import { Radio, Trophy, type LucideIcon } from 'lucide-react'
import type { ActiveLiveMatches } from '@/components/use-active-live-matches'
import { livePhaseLabel, toTournamentLiveTarget, tournamentTargetToMatchEntry } from '@/lib/dashboard-live-matches'
import type { PublicPlayer } from '@/lib/players'

const EMPTY_PLAYER_NUMBERS: number[] = []

const LiveMatchConsole = dynamic(() => import('@/components/live-match-console').then((module) => module.LiveMatchConsole), {
  loading: () => <p role="status" className="p-4 text-sm text-muted-foreground">Chargement du match en direct…</p>,
})

/** Raccourci flottant vers un direct lancé, aux couleurs de l'équipe. */
function LiveShortcut({
  team,
  icon: Icon,
  title,
  subtitle,
  ariaLabel,
  onClick,
}: {
  team: 'E1' | 'E2'
  icon: LucideIcon
  title: string
  subtitle: string
  ariaLabel: string
  onClick: () => void
}) {
  const isE1 = team === 'E1'
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel}
      className={[
        'inline-flex min-h-11 max-w-full items-center gap-2 rounded-full border px-3 py-2 text-left text-white shadow-xl transition hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white',
        isE1
          ? 'border-sky-300/70 bg-gradient-to-r from-[#172554] to-blue-900'
          : 'border-amber-300/70 bg-gradient-to-r from-[#422006] to-amber-800',
      ].join(' ')}
    >
      <span className={[
        'flex size-7 shrink-0 items-center justify-center rounded-full',
        isE1 ? 'bg-sky-300/20 text-sky-200' : 'bg-amber-300/20 text-amber-200',
      ].join(' ')}>
        <Icon aria-hidden="true" className="size-4" />
      </span>
      <span className="min-w-0">
        <span className="block text-[10px] font-black uppercase tracking-wide">{title}</span>
        <span className="block max-w-52 truncate text-[10px] font-semibold text-white/75">{subtitle}</span>
      </span>
    </button>
  )
}

/** Raccourcis des directs lancés, message d'erreur de chargement et direct ouvert. */
export function DashboardLiveMatches({
  live,
  players,
  showError,
  onSheetMatchFinalized,
}: {
  live: ActiveLiveMatches
  players: PublicPlayer[]
  showError: boolean
  onSheetMatchFinalized: () => void
}) {
  const { sheetMatchToOpen, tournamentToOpen } = live

  return (
    <>
      {(live.sheetMatches.length > 0 || live.tournamentMatches.length > 0) && (
        <div className="ios-viewport-bottom fixed bottom-[calc(5.5rem+env(safe-area-inset-bottom))] right-3 z-40 flex max-w-[calc(100vw-1.5rem)] flex-col items-end gap-2 xl:bottom-6">
          {live.tournamentMatches.map((item) => {
            const phaseLabel = livePhaseLabel(item.phase)
            return (
              <LiveShortcut
                key={`live-tournament-${item.matchId}`}
                team={item.team}
                icon={Trophy}
                title={`Tournoi · ${item.stage || `Match ${item.matchNumber}`}`}
                subtitle={`${item.opponent || 'Adversaire'} · ${phaseLabel}`}
                ariaLabel={`${phaseLabel} · Tournoi ${item.tournamentName} contre ${item.opponent || 'adversaire'}`}
                onClick={() => live.openTournament(toTournamentLiveTarget(item))}
              />
            )
          })}
          {live.sheetMatches.map(({ match, phase }) => {
            const phaseLabel = livePhaseLabel(phase)
            const teamNumber = match.team === 'E1' ? '1' : '2'
            return (
              <LiveShortcut
                key={`live-${match.team}-${match.slotColumn}-${match.date}`}
                team={match.team}
                icon={Radio}
                title={`Direct · Équipe ${teamNumber}`}
                subtitle={`${match.opponent || 'Adversaire'} · ${phaseLabel}`}
                ariaLabel={`${phaseLabel} · Équipe ${teamNumber} contre ${match.opponent || 'adversaire'}`}
                onClick={() => live.openSheetMatch(match)}
              />
            )
          })}
        </div>
      )}
      {live.error && showError && !sheetMatchToOpen && !tournamentToOpen && (
        <p role="status" className="ios-viewport-bottom fixed right-3 bottom-[calc(9rem+env(safe-area-inset-bottom))] z-40 max-w-[calc(100vw-1.5rem)] rounded-lg bg-rose-950 px-3 py-2 text-xs font-semibold text-white shadow-lg xl:bottom-20">
          {live.error}
        </p>
      )}
      {tournamentToOpen && (
        <LiveMatchConsole
          match={tournamentTargetToMatchEntry(tournamentToOpen)}
          players={players}
          starters={tournamentToOpen.starters}
          substitutes={tournamentToOpen.substitutes}
          tournamentTarget={tournamentToOpen}
          onClose={live.closeTournament}
          onFinalized={() => live.finalizeTournament(tournamentToOpen.matchId)}
        />
      )}
      {sheetMatchToOpen && (
        <LiveMatchConsole
          match={sheetMatchToOpen}
          players={players}
          starters={EMPTY_PLAYER_NUMBERS}
          substitutes={EMPTY_PLAYER_NUMBERS}
          onClose={live.closeSheetMatch}
          onFinalized={() => {
            live.finalizeSheetMatch(sheetMatchToOpen)
            onSheetMatchFinalized()
          }}
        />
      )}
    </>
  )
}
