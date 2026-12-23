import { X } from 'lucide-react'
import type { Convocation } from '@/lib/convocations'
import { dateInputValue, formatMatchDate, getMatchSheetCalledPlayers } from '@/lib/match-calendar'
import { MATCH_RESULT_LABELS } from '@/lib/match-result-options'
import type { MatchSheetEntry } from '@/lib/match-results'

/** Feuille d'un match annulé ou gagné par forfait : la liste des convoqués. */
export function MatchCallupsSheetDialog({
  match,
  convocations,
  onClose,
}: {
  match: MatchSheetEntry
  convocations: Convocation[]
  onClose: () => void
}) {
  const isCancelled = match.resultLabel === MATCH_RESULT_LABELS.cancelled
  const calledPlayers = getMatchSheetCalledPlayers(convocations, match)
  return (
    <div className="fixed inset-0 z-[120] flex items-end justify-center bg-[#08132f]/70 p-0 backdrop-blur-sm sm:items-center sm:p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <section role="dialog" aria-modal="true" aria-labelledby="cancelled-callups-title" className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-[#d4af37]/50 bg-card p-4 shadow-2xl sm:rounded-3xl">
        <header className="flex items-start justify-between gap-3">
          <div>
            <h2 id="cancelled-callups-title" className="text-lg font-black text-[#172554] dark:text-white">{isCancelled ? 'Feuille du match annulé' : 'Feuille du match par forfait'}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{match.opponent} · {formatMatchDate(dateInputValue(match.date))} · ES Genech {match.team === 'E1' ? '1' : '2'}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Fermer la feuille" className="grid size-9 shrink-0 place-items-center rounded-full bg-muted"><X aria-hidden="true" className="size-4" /></button>
        </header>
        <p className="mt-4 rounded-xl bg-amber-100 px-3 py-2 text-sm font-bold text-amber-950">{isCancelled ? 'Match annulé' : 'Victoire par forfait'} · {calledPlayers.length} convoqué{calledPlayers.length === 1 ? '' : 's'}</p>
        {calledPlayers.length ? (
          <ul className="mt-3 divide-y divide-border rounded-xl border border-border px-3">
            {calledPlayers.map((player) => (
              <li key={player.name} className="flex items-center justify-between gap-2 py-2 text-sm font-semibold">
                <span>{player.name}</span>
                {player.absent && <span className="text-xs font-bold text-amber-700">Absent</span>}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 rounded-xl border border-border p-3 text-sm text-muted-foreground">Aucune convocation enregistrée pour ce match.</p>
        )}
      </section>
    </div>
  )
}
