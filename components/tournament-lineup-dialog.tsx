'use client'

import { useMemo, useState } from 'react'
import { Check, LoaderCircle, Radio, Users, X } from 'lucide-react'
import { TournamentDialogOverlay, useCloseOnEscape } from '@/components/tournament-dialog-parts'
import type { PublicPlayer } from '@/lib/players'
import { playerFullName, sortNumbersByFirstName, type TournamentItem } from '@/lib/tournament-display'
import { formatPlayingTime } from '@/lib/live-match-shared'
import { cycleLineup, hasPlayingTime, initialLineup, needsPlayingTime } from '@/lib/tournament-day'
import { requiredSquad, type TournamentMatchProgress } from '@/lib/tournaments-shared'

/** Joueurs d'un match (titulaires et banc), à enregistrer pour plus tard ou à lancer en direct. */
export function TournamentLineupDialog({
  tournament,
  match,
  players,
  previousLineup,
  saving,
  onClose,
  onSave,
  onLaunch,
}: {
  tournament: TournamentItem
  match: TournamentMatchProgress
  players: PublicPlayer[]
  previousLineup: { starters: number[]; substitutes: number[] } | null
  saving: boolean
  onClose: () => void
  onSave: (starters: number[], substitutes: number[]) => Promise<void>
  onLaunch: (starters: number[], substitutes: number[]) => Promise<void>
}) {
  const { playersOnPitch } = tournament
  // Avec deux équipes, personne n'est placé d'office : on choisit les titulaires et le banc de ce match.
  const shared = tournament.team === 'both'
  const convokedPlayers = useMemo(() => requiredSquad(tournament), [tournament])
  const playerMap = useMemo(() => new Map(players.map((p) => [p.number, p])), [players])
  const totals = useMemo(() => new Map(tournament.playerTotals.map((total) => [total.number, total])), [tournament])
  const showPlayingTime = hasPlayingTime(tournament)
  const [showAllRoster, setShowAllRoster] = useState(tournament.convokedPlayers.length === 0)
  const [lineup, setLineup] = useState(() => initialLineup(match, convokedPlayers, playersOnPitch))
  const { starters: selectedStarters, substitutes } = lineup
  const [error, setError] = useState('')
  useCloseOnEscape(onClose, saving)

  const squadNumbers = useMemo(() => {
    const base = new Set<number>([...tournament.convokedPlayers, ...lineup.starters, ...lineup.substitutes])
    if (showAllRoster) {
      for (const p of players) base.add(p.number)
    }
    return sortNumbersByFirstName(base, playerMap)
  }, [lineup, playerMap, players, showAllRoster, tournament.convokedPlayers])

  const togglePlayer = (number: number) => {
    setError('')
    setLineup((current) => cycleLineup(current, number, playersOnPitch, convokedPlayers.includes(number)))
  }

  const applyPrevious = () => {
    if (!previousLineup) return
    setError('')
    setLineup(previousLineup)
  }

  const submit = async (action: typeof onSave) => {
    if (selectedStarters.length === 0) {
      setError('Sélectionne au moins 1 titulaire.')
      return
    }
    try {
      await action(selectedStarters, substitutes)
    } catch (confirmError) {
      setError(confirmError instanceof Error ? confirmError.message : 'Impossible d’enregistrer la composition.')
    }
  }

  return (
    <TournamentDialogOverlay labelledBy="tournament-lineup-dialog-title" saving={saving} onClose={onClose}>
      <section className="flex max-h-[92dvh] w-full max-w-xl flex-col overflow-hidden rounded-3xl border border-border bg-card shadow-2xl">
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-border bg-[#172554] px-4 py-3 text-white sm:px-5">
          <div>
            <p className="text-[10px] font-black uppercase tracking-[0.16em] text-amber-300">
              {shared ? `Équipe ${match.team === 'E1' ? '1' : '2'} · ` : ''}{match.stage || `Match ${match.matchNumber}`} · {match.periods} × {match.minutesPerPeriod} min
            </p>
            <h3 id="tournament-lineup-dialog-title" className="text-lg font-black">
              Qui joue contre {match.opponent || 'Adversaire'} ?
            </h3>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            aria-label="Fermer"
            className="grid size-10 shrink-0 place-items-center rounded-full border border-white/20 bg-white/10 text-white hover:bg-white/20 disabled:opacity-50"
          >
            <X aria-hidden="true" className="size-4" />
          </button>
        </header>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-muted/50 p-3 text-xs">
            <div className="flex items-center gap-2 font-bold">
              <Users aria-hidden="true" className="size-4 text-sky-600 dark:text-sky-300" />
              <span>
                Titulaires : <strong>{selectedStarters.length}</strong> / {playersOnPitch} · Banc : <strong>{substitutes.length}</strong>
              </span>
            </div>
            {previousLineup && previousLineup.starters.length > 0 && (
              <button
                type="button"
                onClick={applyPrevious}
                className="rounded-lg border border-sky-600/30 bg-sky-500/10 px-2.5 py-1 text-xs font-black text-sky-800 hover:bg-sky-500/20 dark:text-sky-200"
              >
                Reprendre la compo précédente
              </button>
            )}
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between gap-2">
              <p className="text-xs font-black">
                {shared
                  ? 'Touche un joueur : titulaire, puis banc, puis retiré'
                  : 'Touche un joueur pour passer de titulaire à banc'}
              </p>
              {tournament.convokedPlayers.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowAllRoster((v) => !v)}
                  className="text-xs font-bold text-blue-700 underline dark:text-blue-300"
                >
                  {showAllRoster ? 'Seulement les convoqués' : '+ Ajouter un joueur'}
                </button>
              )}
            </div>
            {showPlayingTime && (
              <p className="mb-2 text-[11px] text-muted-foreground">Sous chaque nom : temps joué sur le tournoi (min:s).</p>
            )}
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {squadNumbers.map((number) => {
                const isStarter = selectedStarters.includes(number)
                const isSub = substitutes.includes(number)
                const total = totals.get(number)
                return (
                  <button
                    key={number}
                    type="button"
                    onClick={() => togglePlayer(number)}
                    className={`flex min-h-12 items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-xs font-bold transition ${
                      isStarter
                        ? 'border-emerald-600 bg-emerald-500 text-emerald-950'
                        : isSub
                          ? 'border-amber-400 bg-amber-300 text-[#1c1400]'
                          : 'border-border bg-background text-muted-foreground hover:bg-muted'
                    }`}
                  >
                    <span className="min-w-0">
                      <span className="block truncate">{playerFullName(playerMap.get(number), number)}</span>
                      {showPlayingTime && (
                        <span className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] font-semibold tabular-nums">
                          {formatPlayingTime((total?.minutes ?? 0) * 60)}
                          {total && needsPlayingTime(total) && (
                            <span className="rounded-full border border-amber-600 bg-amber-100 px-1.5 text-[9px] font-black uppercase text-amber-900">
                              À faire jouer
                            </span>
                          )}
                        </span>
                      )}
                    </span>
                    <span className="shrink-0 text-[10px] font-black uppercase">{isStarter ? 'Titulaire' : isSub ? 'Banc' : ''}</span>
                  </button>
                )
              })}
            </div>
          </div>

          {error && (
            <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs font-bold text-destructive">
              {error}
            </p>
          )}
        </div>

        <footer className="flex shrink-0 flex-wrap justify-end gap-2 border-t border-border bg-muted/30 p-4">
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="min-h-10 rounded-xl border border-border px-4 text-xs font-bold hover:bg-muted disabled:opacity-50"
          >
            Annuler
          </button>
          <button
            type="button"
            disabled={saving || selectedStarters.length === 0}
            onClick={() => void submit(onSave)}
            className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-[#172554] px-4 text-sm font-black text-amber-300 hover:bg-blue-900 disabled:opacity-50"
          >
            <Check aria-hidden="true" className="size-4" />
            Enregistrer la compo
          </button>
          <button
            type="button"
            disabled={saving || selectedStarters.length === 0}
            onClick={() => void submit(onLaunch)}
            className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-emerald-500 px-4 text-sm font-black text-emerald-950 hover:bg-emerald-400 disabled:opacity-50"
          >
            {saving ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : <Radio aria-hidden="true" className="size-4" />}
            Lancer le direct
          </button>
        </footer>
      </section>
    </TournamentDialogOverlay>
  )
}
