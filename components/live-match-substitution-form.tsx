'use client'

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ArrowLeftRight, Save, X } from 'lucide-react'
import type { PublicPlayer } from '@/lib/players'

export function SubstitutionEntryForm({
  title,
  badge,
  buttonLabel,
  elapsedSeconds,
  second,
  saving,
  playerOut,
  playerIn,
  pitchPlayers,
  benchPlayers,
  onSecondChange,
  onPlayerOutChange,
  onPlayerInChange,
  onSave,
  openRequest,
  onOpen,
  onClose,
}: {
  title?: string
  badge?: string
  buttonLabel: string
  elapsedSeconds: number
  /** Heure du chronomètre retenue pour le changement. */
  second: number
  saving: boolean
  playerOut: string
  playerIn: string
  pitchPlayers: PublicPlayer[]
  benchPlayers: PublicPlayer[]
  onSecondChange: (second: number) => void
  onPlayerOutChange: (number: string) => void
  onPlayerInChange: (number: string) => void
  onSave: () => void | Promise<void>
  openRequest?: number
  /** Fige le chronomètre au moment où l'éducateur ouvre la saisie. */
  onOpen: () => void
  /** Rend l'heure au chronomètre à la fermeture. */
  onClose: () => void
}) {
  const [open, setOpen] = useState(false)
  const closeButtonRef = useRef<HTMLButtonElement>(null)
  const minutes = Math.floor(second / 60)
  const seconds = second % 60

  const openForm = () => {
    onOpen()
    setOpen(true)
  }
  const closeForm = () => {
    onClose()
    setOpen(false)
  }

  useEffect(() => {
    if (!open) return
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeForm()
    }
    const frame = window.requestAnimationFrame(() => closeButtonRef.current?.focus())
    window.addEventListener('keydown', closeOnEscape)
    return () => {
      window.cancelAnimationFrame(frame)
      window.removeEventListener('keydown', closeOnEscape)
      document.body.style.overflow = previousOverflow
    }
  }, [open])

  useEffect(() => {
    if (openRequest) openForm()
  }, [openRequest])

  return (
    <>
      <button
        type="button"
        onClick={openForm}
        disabled={saving}
        className="flex min-h-14 w-full items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/[0.05] px-4 text-left text-sm font-black text-white transition hover:bg-white/[0.08] disabled:opacity-50"
      >
        <span className="inline-flex items-center gap-2">
          <ArrowLeftRight aria-hidden="true" className="size-5 text-amber-300" />
          {title ?? 'Remplacement'}
        </span>
        <span className="text-xs text-white/55">{badge ?? 'Entrées libres'}</span>
      </button>

      {open && typeof document !== 'undefined' && createPortal(
        <div
          role="dialog"
          aria-modal="true"
          aria-label={title ?? 'Remplacement'}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeForm()
          }}
          className="fixed inset-0 z-[150] flex items-end justify-center bg-[#07102a]/80 p-2 backdrop-blur-sm sm:items-center sm:p-5"
        >
          <section className="flex max-h-[92dvh] w-full max-w-xl flex-col overflow-hidden rounded-3xl border-2 border-white/15 bg-[#101c41] text-white shadow-2xl">
            <header className="flex shrink-0 items-center justify-between gap-3 border-b border-white/10 bg-[#14234e] px-4 py-3 sm:px-5 sm:py-4">
              <div>
                <p className="text-[10px] font-black uppercase tracking-[0.18em] text-amber-300">{badge ?? 'Entrées libres'}</p>
                <h3 className="mt-1 text-xl font-black">{title ?? 'Remplacement'}</h3>
              </div>
              <button
                ref={closeButtonRef}
                type="button"
                onClick={closeForm}
                aria-label="Fermer le remplacement"
                className="grid size-11 shrink-0 place-items-center rounded-full border border-white/20 bg-white/10 text-white transition hover:bg-white/20"
              >
                <X aria-hidden="true" className="size-5" />
              </button>
            </header>

            <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
              <p className="text-center text-base font-black">Chrono du changement</p>
              <div className="mt-2 flex items-center justify-center gap-2">
                <button
                  type="button"
                  disabled={saving || second <= 0}
                  onClick={() => onSecondChange(second - 10)}
                  aria-label="Retirer 10 secondes"
                  className="min-h-12 rounded-xl border border-white/20 bg-white/10 px-3 text-sm font-black disabled:opacity-30"
                >
                  −10 s
                </button>
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  value={minutes}
                  disabled={saving}
                  onChange={(event) => onSecondChange(Math.trunc(Number(event.target.value)) * 60 + seconds)}
                  aria-label="Minutes"
                  className="h-14 w-16 rounded-xl border border-white/15 bg-[#09142f] text-center text-2xl font-black text-white"
                />
                <span aria-hidden="true" className="text-2xl font-black">:</span>
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={59}
                  value={String(seconds).padStart(2, '0')}
                  disabled={saving}
                  onChange={(event) => onSecondChange(minutes * 60 + Math.min(59, Math.trunc(Number(event.target.value.slice(-2)))))}
                  aria-label="Secondes"
                  className="h-14 w-16 rounded-xl border border-white/15 bg-[#09142f] text-center text-2xl font-black text-white"
                />
                <button
                  type="button"
                  disabled={saving || second >= elapsedSeconds}
                  onClick={() => onSecondChange(second + 10)}
                  aria-label="Ajouter 10 secondes"
                  className="min-h-12 rounded-xl border border-white/20 bg-white/10 px-3 text-sm font-black disabled:opacity-30"
                >
                  +10 s
                </button>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-white/60">
                Les joueurs proposés correspondent à la situation sur le terrain à ce moment.
              </p>

              <div className="mt-4 space-y-5">
                <div>
                  <div className="mb-2 flex items-center justify-between gap-3">
                    <span className="text-base font-black">1. Joueur sortant</span>
                    {playerOut && (
                      <button type="button" disabled={saving} onClick={() => onPlayerOutChange('')} className="min-h-9 rounded-lg px-2 text-xs font-bold text-amber-300 underline">
                        Effacer
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {pitchPlayers.map((player) => {
                      const isSelected = playerOut === String(player.number)
                      return (
                <button
                  key={player.number}
                  type="button"
                  disabled={saving}
                  onClick={() => onPlayerOutChange(isSelected ? '' : String(player.number))}
                  className={`min-h-12 rounded-xl border px-3 py-2 text-sm font-black leading-tight transition disabled:opacity-50 ${
                    isSelected
                      ? 'border-rose-300 bg-rose-500/35 text-white ring-2 ring-rose-300'
                      : 'border-white/15 bg-white/[0.06] text-white/85 hover:bg-white/10'
                  }`}
                >
                  ↓ {player.firstName}
                </button>
                      )
                    })}
                  </div>
                </div>

                <div>
                  <div className="mb-2 flex items-center justify-between gap-3">
                    <span className="text-base font-black">2. Joueur entrant</span>
                    {playerIn && (
                      <button type="button" disabled={saving} onClick={() => onPlayerInChange('')} className="min-h-9 rounded-lg px-2 text-xs font-bold text-amber-300 underline">
                        Effacer
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {benchPlayers.length === 0 ? (
                      <p className="col-span-full rounded-xl border border-white/10 bg-white/[0.04] px-3 py-4 text-center text-sm text-white/50">
                        Aucun remplaçant sur le banc
                      </p>
                    ) : benchPlayers.map((player) => {
                const isSelected = playerIn === String(player.number)
                return (
                  <button
                    key={player.number}
                    type="button"
                    disabled={saving}
                    onClick={() => onPlayerInChange(isSelected ? '' : String(player.number))}
                    className={`min-h-12 rounded-xl border px-3 py-2 text-sm font-black leading-tight transition disabled:opacity-50 ${
                      isSelected
                        ? 'border-emerald-300 bg-emerald-500/35 text-white ring-2 ring-emerald-300'
                        : 'border-white/15 bg-white/[0.06] text-white/85 hover:bg-white/10'
                    }`}
                  >
                    ↑ {player.firstName}
                  </button>
                )
                    })}
                  </div>
                </div>
              </div>
            </div>

            <footer className="shrink-0 border-t border-white/10 bg-[#14234e] p-3 sm:p-4">
              <button
                type="button"
                disabled={saving || !playerOut || !playerIn}
                onClick={() => {
                  void Promise.resolve(onSave()).finally(closeForm)
                }}
                className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-400 px-4 text-base font-black text-emerald-950 shadow-lg disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Save aria-hidden="true" className="size-5" />
                Enregistrer le remplacement
              </button>
            </footer>
          </section>
        </div>,
        document.body,
      )}
    </>
  )
}
