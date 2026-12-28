'use client'

import { useEffect, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Minus, Plus } from 'lucide-react'

const OVERLAY_LAYERS = {
  base: 'fixed inset-0 z-[100] flex items-end justify-center bg-[#07102a]/75 p-2 backdrop-blur-sm sm:items-center sm:p-4',
  top: 'fixed inset-0 z-[110] flex items-end justify-center bg-[#07102a]/75 p-2 backdrop-blur-sm sm:items-center sm:p-4',
}

/** Fond sombre plein écran des fenêtres du tournoi ; un clic à côté ferme la fenêtre, sauf pendant un enregistrement. */
export function TournamentDialogOverlay({
  labelledBy,
  saving,
  onClose,
  layer = 'base',
  children,
}: {
  labelledBy: string
  saving: boolean
  onClose: () => void
  layer?: keyof typeof OVERLAY_LAYERS
  children: ReactNode
}) {
  // Rendue dans le corps de la page : sinon les boutons flottants (flèche du haut) passent devant.
  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={labelledBy}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !saving) onClose()
      }}
      className={OVERLAY_LAYERS[layer]}
    >
      {children}
    </div>,
    document.body,
  )
}

/** Ferme la fenêtre avec la touche Échap, sauf pendant un enregistrement. */
export function useCloseOnEscape(onClose: () => void, saving: boolean) {
  useEffect(() => {
    const onEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !saving) onClose()
    }
    window.addEventListener('keydown', onEscape)
    return () => window.removeEventListener('keydown', onEscape)
  }, [onClose, saving])
}

/** Boutons − et + autour d'un compteur (buts, passes). */
export function StatStepper({
  label,
  value,
  playerName,
  removeLabel,
  addLabel,
  addClassName,
  onChange,
}: {
  label: string
  value: number
  playerName: string
  removeLabel: string
  addLabel: string
  addClassName: string
  onChange: (delta: number) => void
}) {
  return (
    <div className="flex items-center gap-1">
      <span className="text-[10px] font-bold text-muted-foreground">{label}</span>
      <button
        type="button"
        disabled={value <= 0}
        onClick={() => onChange(-1)}
        className="grid size-7 place-items-center rounded border border-border bg-muted disabled:opacity-30"
        aria-label={`${removeLabel} à ${playerName}`}
      >
        <Minus aria-hidden="true" className="size-3" />
      </button>
      <span className="w-5 text-center font-mono font-black tabular-nums">{value}</span>
      <button
        type="button"
        onClick={() => onChange(1)}
        className={`grid size-7 place-items-center rounded border border-border ${addClassName}`}
        aria-label={`${addLabel} à ${playerName}`}
      >
        <Plus aria-hidden="true" className="size-3" />
      </button>
    </div>
  )
}
