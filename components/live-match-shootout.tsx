'use client'

import { useState } from 'react'
import type { PublicPlayer } from '@/lib/players'
import { getLiveShootoutScore, type LiveMatchSession, type LiveShot } from '@/lib/live-match-shared'

/** Séance de tirs au but d'un match de tournoi terminé sur une égalité. */
export function LiveMatchShootout({
  session,
  players,
  saving,
  onSave,
}: {
  session: LiveMatchSession
  players: PublicPlayer[]
  saving: boolean
  onSave: (next: LiveMatchSession) => Promise<boolean>
}) {
  const shots = session.shootout ?? []
  const [open, setOpen] = useState(shots.length > 0)
  const [shooter, setShooter] = useState<number | null>(null)
  const score = getLiveShootoutScore(session)
  const [chosenSide, setChosenSide] = useState<LiveShot['side'] | null>(null)
  // Une fois la séance lancée, le premier tir enregistré dit qui a commencé.
  const firstSide = shots[0]?.side ?? chosenSide
  const otherSide = firstSide === 'for' ? 'against' : 'for'
  const side = shots.length % 2 === 0 ? firstSide : otherSide
  const ourTurn = side === 'for'
  const squad = [...session.starters, ...session.substitutes]
  const nameOf = (number: number) => players.find((player) => player.number === number)?.firstName ?? `N° ${number}`

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="min-h-12 rounded-xl border-2 border-amber-300 text-sm font-black text-amber-200">
        Saisir les tirs au but
      </button>
    )
  }

  const shoot = async (scored: boolean) => {
    if (!side) return
    const shot = { id: crypto.randomUUID(), side, scored, ...(ourTurn && shooter !== null ? { playerNumber: shooter } : {}) }
    if (await onSave({ ...session, shootout: [...shots, shot] })) setShooter(null)
  }

  return (
    <section className="rounded-2xl border border-amber-300/30 bg-amber-300/[0.08] p-4">
      <h3 className="text-lg font-black">Tirs au but : ESG {score.goalsFor} – {score.goalsAgainst}</h3>
      {shots.length === 0 && (
        <div className="mt-3">
          <p className="text-sm text-white/70">Qui tire en premier ?</p>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {(['for', 'against'] as const).map((option) => (
              <button
                key={option}
                type="button"
                disabled={saving}
                onClick={() => setChosenSide(option)}
                aria-pressed={firstSide === option}
                className={`min-h-12 rounded-xl text-sm font-black ${firstSide === option ? 'bg-amber-300 text-amber-950' : 'bg-white text-[#0b1434]'}`}
              >
                {option === 'for' ? 'ESG' : 'Adversaire'}
              </button>
            ))}
          </div>
        </div>
      )}
      {side && (
        <>
        <p className="mt-1 text-sm text-white/70">{ourTurn ? 'Qui tire pour l’ESG ?' : 'Tir adverse.'}</p>
        {ourTurn && (
          <div className="mt-3 grid grid-cols-3 gap-2">
            {squad.map((number) => (
              <button
                key={number}
                type="button"
                onClick={() => setShooter(number)}
                aria-pressed={shooter === number}
                className={`min-h-12 truncate rounded-xl px-1 text-sm font-black ${
                  shooter === number ? 'bg-amber-300 text-amber-950'
                    : shots.some((shot) => shot.playerNumber === number) ? 'bg-white/10 text-white/60'
                      : 'bg-white text-[#0b1434]'
                }`}
              >
                {nameOf(number)}
              </button>
            ))}
          </div>
        )}
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button type="button" disabled={saving || (ourTurn && shooter === null)} onClick={() => void shoot(true)} className="min-h-14 rounded-xl bg-emerald-400 font-black text-emerald-950 disabled:opacity-40">Marqué</button>
          <button type="button" disabled={saving || (ourTurn && shooter === null)} onClick={() => void shoot(false)} className="min-h-14 rounded-xl border border-rose-300/40 bg-rose-500/20 font-black text-rose-100 disabled:opacity-40">{ourTurn ? 'Raté' : 'Arrêté / raté'}</button>
        </div>
        </>
      )}
      {shots.length > 0 && (
        <>
          <ol className="mt-3 flex flex-col gap-1 text-sm">
            {shots.map((shot, index) => (
              <li key={shot.id} className="rounded-lg bg-white/[0.06] px-3 py-1.5">
                {index + 1} · {shot.side === 'against' ? 'Adverse' : shot.playerNumber === undefined ? 'ESG' : nameOf(shot.playerNumber)} : {shot.scored ? 'marqué' : 'raté'}
              </li>
            ))}
          </ol>
          <button type="button" disabled={saving} onClick={() => void onSave({ ...session, shootout: shots.slice(0, -1) })} className="mt-2 min-h-11 w-full rounded-xl border border-white/15 text-sm font-bold">
            Annuler le dernier tir
          </button>
        </>
      )}
    </section>
  )
}
