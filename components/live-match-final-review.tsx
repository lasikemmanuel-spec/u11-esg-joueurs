'use client'

import { useState } from 'react'
import { ArrowLeftRight, Check, Save } from 'lucide-react'
import { LiveMatchTimeField } from '@/components/live-match-time-field'
import type { PublicPlayer } from '@/lib/players'
import { formatPlayingTime, type LiveMatchSummary } from '@/lib/live-match-shared'
import { playerName } from '@/lib/live-match-console-helpers'

/** Récapitulatif de fin de match à vérifier avant de remplir la feuille. */
export function LiveMatchFinalReview({
  summary,
  summaryError,
  players,
  completed,
  showReview,
  saving,
  isTournament,
  onToggleReview,
  onOpenForgottenSubstitution,
  onFinalize,
  timeCorrections,
  keeperSeconds,
  onCorrectTime,
}: {
  summary: LiveMatchSummary
  summaryError: string
  players: PublicPlayer[]
  completed: boolean
  showReview: boolean
  saving: boolean
  isTournament: boolean
  onToggleReview: () => void
  onOpenForgottenSubstitution: () => void
  onFinalize: () => void
  timeCorrections: Record<string, number>
  keeperSeconds: Map<number, number>
  /** Temps forcé à la main ; null revient au temps calculé. */
  onCorrectTime: (number: number, seconds: number | null) => void
}) {
  const [editing, setEditing] = useState<{ number: number; seconds: number } | null>(null)

  return (
      <section className="rounded-2xl border border-amber-300/30 bg-amber-300/[0.08] p-4">
        <h3 className="text-lg font-black">Récapitulatif à valider</h3>
        <p className="mt-1 text-sm text-white/70">Score final : {summary.goalsFor} – {summary.goalsAgainst} {completed ? '' : ' · touche un temps pour le corriger.'}</p>
        <div className="mt-3 overflow-hidden rounded-xl border border-white/10">
          <div className="grid grid-cols-[1fr_auto_auto_auto] gap-2 bg-white/10 px-3 py-2 text-[10px] font-black uppercase text-white/65">
            <span>Joueur</span><span className="w-14 text-right">Temps</span><span>BUT</span><span>PASSE</span>
          </div>
          {summary.players.map((player) => {
            const seconds = player.seconds ?? player.minutes * 60
            const time = player.seconds !== undefined || isTournament ? formatPlayingTime(seconds) : player.minutes
            const corrected = timeCorrections[player.number] !== undefined
            return (
              <div key={player.number} className="border-t border-white/10 px-3 py-2 text-sm">
                <div className="grid grid-cols-[1fr_auto_auto_auto] items-center gap-2">
                  <span className="min-w-0 truncate">
                    {playerName(players, player.number)}
                    {corrected && <small className="ml-1.5 text-amber-300">corrigé</small>}
                    {keeperSeconds.has(player.number) && <small className="ml-1.5 text-yellow-200">GB {formatPlayingTime(keeperSeconds.get(player.number) ?? 0)}</small>}
                  </span>
                  {completed ? (
                    <span className="w-14 text-right font-bold tabular-nums">{time}</span>
                  ) : (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => setEditing({ number: player.number, seconds })}
                      aria-label={`Corriger le temps de ${playerName(players, player.number)}`}
                      className="min-h-9 w-14 rounded-lg border border-white/15 bg-white/10 text-right font-bold tabular-nums pr-2"
                    >
                      {time}
                    </button>
                  )}
                  <span className="w-10 text-right font-bold tabular-nums">{player.goals}</span>
                  <span className="w-10 text-right font-bold tabular-nums">{player.assists}</span>
                </div>
                {!completed && editing?.number === player.number && (
                  <div className="mt-2 flex flex-wrap items-center justify-end gap-2">
                    <LiveMatchTimeField
                      label="Temps joué"
                      value={editing.seconds}
                      disabled={saving}
                      onChange={(next) => setEditing({ number: player.number, seconds: Math.min(summary.elapsedSeconds, next) })}
                    />
                    <button type="button" disabled={saving} onClick={() => { onCorrectTime(player.number, editing.seconds); setEditing(null) }} className="min-h-11 rounded-lg bg-emerald-400 px-3 text-xs font-black text-emerald-950">OK</button>
                    {corrected && (
                      <button type="button" disabled={saving} onClick={() => { onCorrectTime(player.number, null); setEditing(null) }} className="min-h-11 rounded-lg border border-white/15 px-3 text-xs font-bold">Temps calculé</button>
                    )}
                    <button type="button" onClick={() => setEditing(null)} className="min-h-11 px-2 text-xs font-bold text-white/60">Annuler</button>
                  </div>
                )}
              </div>
            )
          })}
        </div>
        {completed ? (
          <p role="status" className="mt-3 flex items-center gap-2 font-bold text-emerald-300"><Check aria-hidden="true" className="size-4" />Résultat et statistiques enregistrés dans la feuille.</p>
        ) : (
          <>
            <button
              type="button"
              onClick={onToggleReview}
              className="mt-3 min-h-10 text-xs font-bold text-amber-200 underline underline-offset-2"
            >
              {showReview ? 'Masquer la confirmation' : 'Je vérifie le récapitulatif'}
            </button>
            {showReview && (
              <>
                <button
                  type="button"
                  disabled={saving}
                  onClick={onOpenForgottenSubstitution}
                  className="mt-3 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/10 px-4 text-sm font-bold text-white disabled:opacity-50"
                >
                  <ArrowLeftRight aria-hidden="true" className="size-4" />
                  Ajouter un remplacement oublié
                </button>
                <button type="button" disabled={saving} onClick={onFinalize} className="mt-2 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-amber-300 px-4 text-sm font-black text-amber-950 disabled:opacity-50">
                  <Save aria-hidden="true" className="size-4" />
                  {saving ? 'Enregistrement…' : isTournament ? 'Valider et enregistrer dans le tournoi' : 'Valider et remplir la feuille'}
                </button>
              </>
            )}
            {summaryError && (
              <p role="alert" className="rounded-xl border border-rose-300/30 bg-rose-400/10 px-3 py-2 text-sm text-rose-100">
                {summaryError}
              </p>
            )}
          </>
        )}
      </section>
  )
}
