import { Flag, Pause, Play, RotateCcw } from 'lucide-react'
import { canStartLiveClock, getStartButtonLabel } from '@/lib/live-match-controls'
import type { LiveMatchFormat, LiveMatchSession } from '@/lib/live-match-shared'

const OVERTIME_ALERT = 'animate-pulse bg-rose-500 text-white shadow-lg shadow-rose-500/30'

/**
 * Boutons du chronomètre. Une fois le temps réglementaire atteint, le bouton qui arrête
 * la période (fin de période, sinon fin du match) clignote.
 */
export function LiveMatchControlButtons({
  session,
  format,
  saving,
  isPeriodOvertime,
  canEndCurrentPeriod,
  onStart,
  onPause,
  onEndPeriod,
  onFinish,
  onReset,
}: {
  session: LiveMatchSession
  format: LiveMatchFormat
  saving: boolean
  isPeriodOvertime: boolean
  canEndCurrentPeriod: boolean
  onStart: () => void
  onPause: () => void
  onEndPeriod: () => void
  onFinish: () => void
  onReset: () => void
}) {
  return (
    <div className="mt-4 flex flex-wrap justify-center gap-2">
      {canStartLiveClock(session) ? (
        <button
          type="button"
          disabled={saving}
          onClick={onStart}
          className="inline-flex min-h-11 items-center gap-2 rounded-full bg-emerald-400 px-5 text-sm font-black text-emerald-950 disabled:opacity-50"
        >
          <Play aria-hidden="true" className="size-4" />
          {getStartButtonLabel(session.phase, format.periods)}
        </button>
      ) : session.runningSince ? (
        <button type="button" disabled={saving} onClick={onPause} className="inline-flex min-h-11 items-center gap-2 rounded-full bg-amber-300 px-5 text-sm font-black text-amber-950 disabled:opacity-50">
          <Pause aria-hidden="true" className="size-4" />
          Pause
        </button>
      ) : null}
      {canEndCurrentPeriod && (
        <button
          type="button"
          disabled={saving}
          onClick={onEndPeriod}
          className={`inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-sm font-black disabled:opacity-50 ${
            isPeriodOvertime ? OVERTIME_ALERT : 'border border-amber-300/35 bg-amber-400/15 text-amber-100'
          }`}
        >
          <Flag aria-hidden="true" className="size-4" />
          {session.phase === 'firstHalf' ? 'Fin de période 1' : 'Fin de période 2'}
        </button>
      )}
      {session.phase !== 'ready' && session.phase !== 'finished' && (
        <button
          type="button"
          disabled={saving}
          onClick={onFinish}
          className={`inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-sm font-bold disabled:opacity-50 ${
            isPeriodOvertime && !canEndCurrentPeriod ? `${OVERTIME_ALERT} font-black` : 'border border-white/20 bg-white/10'
          }`}
        >
          <Flag aria-hidden="true" className="size-4" />
          Terminer
        </button>
      )}
      {(session.completed || session.phase !== 'ready') && (
        <button type="button" disabled={saving} onClick={onReset} className="inline-flex min-h-11 items-center gap-2 rounded-full border border-rose-200/25 bg-rose-300/10 px-4 text-sm font-bold text-rose-100 disabled:opacity-50">
          <RotateCcw aria-hidden="true" className="size-4" />
          Réinitialiser
        </button>
      )}
    </div>
  )
}
