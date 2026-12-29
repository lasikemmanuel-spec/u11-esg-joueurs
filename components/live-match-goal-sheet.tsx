'use client'

import { useEffect, useId } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'

/** Panneau bas d'écran : le buteur puis le passeur, au même endroit sous le pouce. */
export function LiveMatchGoalSheet({
  title,
  skipLabel,
  players,
  saving,
  onPick,
  onSkip,
  onClose,
}: {
  title: string
  skipLabel: string
  players: { number: number; name: string }[]
  saving: boolean
  onPick: (number: number) => void
  onSkip: () => void
  onClose: () => void
}) {
  const titleId = useId()

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.stopImmediatePropagation()
      onClose()
    }
    // En phase de capture : Échap ferme le panneau sans fermer le direct.
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [onClose])

  if (typeof document === 'undefined') return null

  return createPortal(
    <div className="fixed inset-0 z-[110] flex items-end justify-center bg-[#07102a]/70">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="ios-viewport-bottom flex max-h-[85dvh] w-full max-w-md flex-col gap-2 overflow-y-auto rounded-t-3xl border-t border-white/20 bg-[#101c41] px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 text-white shadow-2xl"
      >
        <header className="flex items-center justify-between gap-3">
          <h4 id={titleId} className="text-base font-black">{title}</h4>
          <button type="button" onClick={onClose} aria-label="Fermer" className="flex size-11 shrink-0 items-center justify-center rounded-full bg-white/10">
            <X aria-hidden="true" className="size-5" />
          </button>
        </header>
        <div className="grid grid-cols-3 gap-2">
          {players.map((player) => (
            <button
              key={player.number}
              type="button"
              disabled={saving}
              onClick={() => onPick(player.number)}
              className="min-h-16 min-w-0 truncate rounded-2xl bg-white px-1 text-base font-black text-[#0b1434] transition active:scale-95 disabled:opacity-60"
            >
              {player.name}
            </button>
          ))}
        </div>
        <button type="button" disabled={saving} onClick={onSkip} className="min-h-14 shrink-0 rounded-2xl border-2 border-amber-300 text-base font-black text-amber-200 disabled:opacity-60">
          {skipLabel}
        </button>
      </section>
    </div>,
    document.querySelector('[data-live-console]') ?? document.body,
  )
}
