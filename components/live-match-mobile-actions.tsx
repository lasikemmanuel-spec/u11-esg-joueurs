'use client'

import { ArrowLeftRight } from 'lucide-react'

/** Barre d'actions fixe en bas de l'écran sur téléphone. */
export function LiveMatchMobileActions({
  showActions,
  saving,
  onGoalFor,
  onGoalAgainst,
  onSubstitution,
}: {
  showActions: boolean
  saving: boolean
  onGoalFor: () => void
  onGoalAgainst: () => void
  onSubstitution: () => void
}) {
  return (
    <div className="ios-viewport-bottom fixed inset-x-0 bottom-0 z-[95] border-t border-white/10 bg-[#101c41]/95 px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2 backdrop-blur-xl sm:hidden">
      <div className="mx-auto grid max-w-md grid-cols-3 gap-1.5">
        {showActions && (
          <>
            <button
              type="button"
              disabled={saving}
              onClick={onGoalFor}
              className="min-h-11 rounded-xl bg-emerald-400 px-1.5 text-xs font-black text-emerald-950 shadow-lg disabled:opacity-50"
            >
              + But ESG
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={onGoalAgainst}
              className="min-h-11 rounded-xl border border-rose-300/40 bg-rose-500/20 px-1.5 text-xs font-black text-rose-100 disabled:opacity-50"
            >
              + Adverse
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={onSubstitution}
              className="inline-flex min-h-11 items-center justify-center gap-1 rounded-xl border border-amber-300/40 bg-amber-400/15 px-1.5 text-xs font-black text-amber-100 disabled:opacity-50"
            >
              <ArrowLeftRight aria-hidden="true" className="size-4" />
              Changement
            </button>
          </>
        )}
      </div>
    </div>
  )
}
