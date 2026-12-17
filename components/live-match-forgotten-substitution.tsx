'use client'

import type { ReactNode } from 'react'
import { X } from 'lucide-react'

/** Fenêtre d'ajout d'un remplacement oublié, avant de valider la feuille de match. */
export function LiveMatchForgottenSubstitutionDialog({
  saving,
  onClose,
  children,
}: {
  saving: boolean
  onClose: () => void
  children: ReactNode
}) {
  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-[#07102a]/85 p-2 backdrop-blur-sm sm:p-5"
      onClick={(event) => {
        if (event.target === event.currentTarget && !saving) {
          onClose()
        }
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="forgotten-substitution-title"
        className="flex max-h-[94dvh] w-full max-w-xl flex-col overflow-hidden rounded-3xl border border-white/15 bg-[#101c41] shadow-2xl"
      >
        <header className="flex items-start justify-between gap-4 border-b border-white/10 px-4 py-4 sm:px-6">
          <div>
            <h2 id="forgotten-substitution-title" className="text-lg font-black">
              Ajouter un remplacement oublié
            </h2>
            <p className="mt-1 text-xs text-white/55">Avant de valider la feuille de match</p>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            aria-label="Fermer"
            className="grid size-10 shrink-0 place-items-center rounded-full border border-white/15 bg-white/10 text-white disabled:opacity-50"
          >
            <X aria-hidden="true" className="size-5" />
          </button>
        </header>
        <div className="overflow-y-auto p-4 sm:p-6">
          {children}
        </div>
      </section>
    </div>
  )
}
