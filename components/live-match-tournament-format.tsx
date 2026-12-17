'use client'

import { Minus, Plus } from 'lucide-react'
import type { LiveMatchFormat } from '@/lib/live-match-shared'

/** Réglage des périodes et minutes d'un match de tournoi, avant le coup d'envoi. */
export function TournamentFormatEditor({
  format,
  playersOnPitch,
  saving,
  onChange,
}: {
  format: LiveMatchFormat
  playersOnPitch: 5 | 8
  saving: boolean
  onChange: (format: LiveMatchFormat) => void
}) {
  return (
    <div className="mx-auto mt-3 flex max-w-xl flex-wrap items-end justify-center gap-3 rounded-2xl border border-white/10 bg-[#101c41]/70 p-3 text-left">
      <div>
        <p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-white/65">Périodes de ce match</p>
        <div className="grid grid-cols-3 gap-1 rounded-xl bg-black/25 p-1">
          {([1, 2, 3] as const).map((periods) => (
            <button
              key={periods}
              type="button"
              disabled={saving}
              aria-pressed={format.periods === periods}
              onClick={() => {
                onChange({
                    periods,
                    minutesPerPeriod: format.minutesPerPeriod,
                    playersOnPitch,
                })
              }}
              className={`min-h-9 rounded-lg px-2.5 text-xs font-black transition ${
                format.periods === periods
                  ? 'bg-emerald-400 text-emerald-950'
                  : 'text-white/75 hover:bg-white/10'
              }`}
            >
              {periods}
            </button>
          ))}
        </div>
      </div>
      <div>
        <label htmlFor="tournament-live-minutes" className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-white/65">
          Min / période
        </label>
        <div className="flex h-11 items-center gap-1 rounded-xl border border-white/10 bg-black/25 px-1">
          <button
            type="button"
            disabled={saving || format.minutesPerPeriod <= 1}
            onClick={() => {
              onChange({
                  periods: format.periods,
                  minutesPerPeriod: Math.max(1, format.minutesPerPeriod - 1),
                  playersOnPitch,
              })
            }}
            aria-label="Diminuer les minutes par période"
            className="grid size-8 place-items-center rounded-lg text-white/80 hover:bg-white/10 disabled:opacity-30"
          >
            <Minus aria-hidden="true" className="size-4" />
          </button>
          <input
            id="tournament-live-minutes"
            type="number"
            min={1}
            max={60}
            value={format.minutesPerPeriod}
            disabled={saving}
            onChange={(event) => {
              const minutes = Math.min(60, Math.max(1, Number(event.target.value) || 1))
              onChange({
                  periods: format.periods,
                  minutesPerPeriod: minutes,
                  playersOnPitch,
              })
            }}
            className="h-full w-12 bg-transparent text-center font-mono text-base font-black text-white outline-none"
          />
          <button
            type="button"
            disabled={saving || format.minutesPerPeriod >= 60}
            onClick={() => {
              onChange({
                  periods: format.periods,
                  minutesPerPeriod: Math.min(60, format.minutesPerPeriod + 1),
                  playersOnPitch,
              })
            }}
            aria-label="Augmenter les minutes par période"
            className="grid size-8 place-items-center rounded-lg text-white/80 hover:bg-white/10 disabled:opacity-30"
          >
            <Plus aria-hidden="true" className="size-4" />
          </button>
        </div>
      </div>
    </div>
  )
}
