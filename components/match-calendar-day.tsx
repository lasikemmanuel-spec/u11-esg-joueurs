import type { ReactNode } from 'react'
import { Check, ChevronDown, Trash2, UsersRound } from 'lucide-react'
import { ClubCrest } from '@/components/club-crest'
import { formatMatchDate, type MatchDay } from '@/lib/match-calendar'

/** Une journée du calendrier : bandeau dépliable, bouton des convocations et suppression de la journée. */
export function MatchCalendarDay({
  day,
  expanded,
  canScheduleCallup,
  callupOpen,
  convocationsComplete,
  canDelete,
  deleting,
  busy,
  onToggle,
  onToggleCallup,
  onDelete,
  callupPanel,
  children,
}: {
  day: MatchDay
  expanded: boolean
  canScheduleCallup: boolean
  callupOpen: boolean
  convocationsComplete: boolean
  canDelete: boolean
  deleting: boolean
  busy: boolean
  onToggle: () => void
  onToggleCallup: () => void
  onDelete: () => void
  callupPanel: ReactNode
  children: ReactNode
}) {
  const { date, matches } = day
  const contentId = `match-day-${date}`
  return (
    <article className="overflow-visible rounded-2xl border border-[#172554]/15 bg-background shadow-sm">
      <header className={`flex flex-col gap-2 border-b border-[#d4af37]/50 bg-gradient-to-r from-[#172554] via-[#1e3a8a] to-[#172554] px-4 py-3 ${expanded ? 'rounded-t-2xl' : 'rounded-2xl'}`}>
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={contentId}
          onClick={onToggle}
          className="flex w-full min-w-0 items-center gap-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#d4af37]"
        >
          <ChevronDown aria-hidden="true" className={`size-4 shrink-0 text-[#d4af37] transition-transform ${expanded ? '' : '-rotate-90'}`} />
          <ClubCrest className="size-8 shrink-0 rounded-full ring-2 ring-[#d4af37]/80 shadow-sm" />
          <span className="min-w-0">
            <span className="block text-sm font-black capitalize text-white sm:text-base">
              {formatMatchDate(date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
            </span>
          </span>
        </button>
        <div className="flex w-full min-w-0 flex-nowrap items-center gap-1.5 sm:gap-2">
          <span className="inline-flex min-h-8 shrink-0 items-center gap-1.5 rounded-full border border-white/15 bg-white/10 py-1 pl-1 pr-2.5 text-[11px] font-semibold text-white/85">
            <span className="inline-flex size-6 items-center justify-center rounded-full bg-[#d4af37] text-[10px] font-black text-blue-950">
              {matches.length}
            </span>
            rencontre{matches.length === 1 ? '' : 's'}
          </span>
          {canScheduleCallup && (
            <button
              type="button"
              aria-expanded={callupOpen}
              onClick={onToggleCallup}
              className="inline-flex min-h-9 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-full border border-[#ffe27a]/80 bg-[#d4af37] px-2 text-[11px] font-extrabold text-blue-950 shadow-sm transition hover:bg-amber-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#172554] sm:min-h-10 sm:flex-none sm:gap-2 sm:rounded-xl sm:px-3.5 sm:text-xs"
            >
              {convocationsComplete ? <Check aria-hidden="true" className="size-4" /> : <UsersRound aria-hidden="true" className="size-4" />}
              <span className="truncate">Convocations</span>
            </button>
          )}
          {canDelete && (
            <button
              type="button"
              disabled={busy}
              onClick={onDelete}
              aria-label="Supprimer la journée"
              title="Supprimer la journée"
              className="ml-auto inline-flex size-9 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/5 text-white/70 transition hover:border-red-200/40 hover:bg-red-500/15 hover:text-white disabled:opacity-50 sm:size-10 sm:rounded-xl"
            >
              <Trash2 aria-hidden="true" className="size-3.5" />
              <span className="sr-only">{deleting ? 'Suppression…' : 'Supprimer la journée'}</span>
            </button>
          )}
        </div>
      </header>
      {expanded && <div id={contentId} className="grid gap-3 p-3 sm:grid-cols-2">{children}</div>}
      {callupOpen && canScheduleCallup && (
        <div id={`callup-panel-${date}`} className="scroll-mt-4 p-2 pt-0 sm:p-3 sm:pt-0">
          {callupPanel}
        </div>
      )}
    </article>
  )
}
