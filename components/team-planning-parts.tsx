import type { ReactNode } from 'react'
import { X } from 'lucide-react'
import { ClubCrest } from '@/components/club-crest'
import type { PlanningCardEvent } from '@/lib/team-planning-match-events'

/** Bandeau bleu aux couleurs du club en haut des fenêtres du planning. */
export function PlanningDialogHeader({
  titleId,
  title,
  headingLevel = 'h3',
  capitalize = false,
  children,
}: {
  titleId: string
  title: ReactNode
  headingLevel?: 'h2' | 'h3'
  capitalize?: boolean
  children: ReactNode
}) {
  const Heading = headingLevel
  return (
    <header className="flex shrink-0 items-center justify-between gap-3 bg-gradient-to-r from-[#172554] via-[#1e3a8a] to-[#172554] px-4 py-3 text-white">
      <div className="flex min-w-0 items-center gap-2.5">
        <ClubCrest className="size-9 shrink-0 ring-2 ring-[#d4af37]" />
        <div className="min-w-0">
          <p className="text-[9px] font-black uppercase tracking-widest text-[#d4af37]">ES Genech · U11</p>
          <Heading id={titleId} className={`truncate text-sm font-black sm:text-base ${capitalize ? 'capitalize' : ''}`}>
            {title}
          </Heading>
        </div>
      </div>
      {children}
    </header>
  )
}

export function PlanningDialogCloseButton({
  label,
  onClick,
  disabled = false,
}: {
  label: string
  onClick: () => void
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      aria-label={label}
      className="inline-flex size-10 shrink-0 items-center justify-center rounded-full border border-white/20 bg-white/10 transition hover:bg-white/20 disabled:opacity-50"
    >
      <X aria-hidden="true" className="size-5" />
    </button>
  )
}

/** Bouton « Résultat 2–1 » qui déplie le libellé du résultat (victoire, défaite…). */
export function PlanningMatchResult({
  event,
  expanded,
  onToggle,
  compact = false,
}: {
  event: PlanningCardEvent & { matchResult: NonNullable<PlanningCardEvent['matchResult']> }
  expanded: boolean
  onToggle: () => void
  compact?: boolean
}) {
  const detailsId = `planning-match-result-${event.id}`
  return (
    <div className={compact ? 'relative z-10 mt-2' : 'mt-2'}>
      <button
        type="button"
        aria-expanded={expanded}
        aria-controls={detailsId}
        onClick={onToggle}
        className={`inline-flex items-center gap-2 rounded-lg border border-[#d4af37]/50 bg-[#d4af37]/15 text-xs font-bold text-[#725200] transition hover:bg-[#d4af37]/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:text-amber-200 ${compact ? 'min-h-8 px-2.5' : 'min-h-9 px-3'}`}
      >
        <span>Résultat</span>
        <span className="font-black tabular-nums">
          {event.matchResult.goalsFor}–{event.matchResult.goalsAgainst}
        </span>
      </button>
      {expanded && (
        <p id={detailsId} className="mt-1 text-sm font-bold text-foreground">
          {event.matchResult.resultLabel}
        </p>
      )}
    </div>
  )
}

export function hasMatchResult(
  event: PlanningCardEvent,
): event is PlanningCardEvent & { matchResult: NonNullable<PlanningCardEvent['matchResult']> } {
  return Boolean(event.matchResult)
}
