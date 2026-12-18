'use client'

import { displayDate, type CalendarMatch } from '@/lib/tournament-display'
import { tournamentMatchKey } from '@/lib/tournaments-shared'

/** Matchs du calendrier Matchs qu'on peut rattacher au tournoi. */
export function TournamentCalendarMatches({
  matches,
  selectedKeys,
  saving,
  onSelectionChange,
  onAttach,
  onOpenMatches,
}: {
  matches: CalendarMatch[]
  selectedKeys: string[]
  saving: boolean
  onSelectionChange: (keys: string[]) => void
  onAttach: () => void
  onOpenMatches: () => void
}) {
  if (matches.length === 0) return null

  return (
    <details className="mt-3 rounded-xl border border-border p-3 text-xs">
      <summary className="cursor-pointer font-bold text-muted-foreground">
        Rattacher un match du calendrier Matchs ({matches.length})
      </summary>
      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        {matches.map((match) => {
          const key = tournamentMatchKey(match)
          const checked = selectedKeys.includes(key)
          return (
            <label key={key} className="flex min-h-9 items-center gap-2 rounded-lg bg-muted/50 px-2.5 text-[11px]">
              <input
                type="checkbox"
                checked={checked}
                onChange={() => onSelectionChange(checked ? selectedKeys.filter((item) => item !== key) : [...selectedKeys, key])}
                className="size-4 accent-[#1e3a8a]"
              />
              <span>{displayDate(match.date)} · {match.opponent || 'Adversaire'}</span>
            </label>
          )
        })}
      </div>
      <div className="mt-2 flex items-center gap-2">
        <button
          type="button"
          onClick={onAttach}
          disabled={saving || selectedKeys.length === 0}
          className="min-h-8 rounded-lg bg-[#172554] px-3 text-xs font-black text-white disabled:opacity-40"
        >
          Associer
        </button>
        <button type="button" onClick={onOpenMatches} className="text-[11px] font-bold underline">
          Ouvrir Matchs
        </button>
      </div>
    </details>
  )
}
