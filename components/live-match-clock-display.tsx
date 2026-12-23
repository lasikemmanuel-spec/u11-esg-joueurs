import { Volume2, VolumeX } from 'lucide-react'
import { formatClock } from '@/lib/live-match-console-helpers'

/** Chronomètre du match, bip toutes les 30 s et alerte de temps réglementaire dépassé. */
export function LiveMatchClockDisplay({
  elapsedSeconds,
  isPeriodOvertime,
  overtimeSeconds,
  showSoundToggle,
  soundEnabled,
  onToggleSound,
}: {
  elapsedSeconds: number
  isPeriodOvertime: boolean
  overtimeSeconds: number
  showSoundToggle: boolean
  soundEnabled: boolean
  onToggleSound: () => void
}) {
  return (
    <div className="mt-3 flex flex-col items-center gap-1.5">
      <div className="flex items-center justify-center gap-2">
        <p className={`font-mono text-4xl font-black tabular-nums ${isPeriodOvertime ? 'text-rose-300' : 'text-amber-300'}`}>
          {formatClock(elapsedSeconds)}
        </p>
        {showSoundToggle && (
          <button
            type="button"
            onClick={onToggleSound}
            title={soundEnabled ? 'Couper le bip toutes les 30 s' : 'Activer le bip toutes les 30 s'}
            aria-label={soundEnabled ? 'Couper le bip toutes les 30 secondes' : 'Activer le bip toutes les 30 secondes'}
            className={`inline-flex size-8 items-center justify-center rounded-full border text-xs transition ${
              soundEnabled
                ? 'border-amber-300/35 bg-amber-400/15 text-amber-200'
                : 'border-white/15 bg-white/5 text-white/45'
            }`}
          >
            {soundEnabled ? <Volume2 aria-hidden="true" className="size-4" /> : <VolumeX aria-hidden="true" className="size-4" />}
          </button>
        )}
      </div>
      {isPeriodOvertime && (
        <p role="status" className="rounded-full border border-rose-300/40 bg-rose-500/20 px-3 py-1 text-[11px] font-bold text-rose-100">
          Temps réglementaire atteint (+{formatClock(overtimeSeconds)}) · Arrêt manuel
        </p>
      )}
    </div>
  )
}
