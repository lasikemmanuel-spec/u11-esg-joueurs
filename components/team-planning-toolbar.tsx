'use client'

import { CalendarPlus, ChevronLeft, ChevronRight, RefreshCw } from 'lucide-react'
import {
  EVENT_FILTERS,
  EVENT_MARKER_COLORS,
  PLAN_BUTTON_CLASS,
  PLANNING_VIEWS,
} from '@/components/team-planning-styles'
import type { PlanningPeriodView } from '@/lib/team-planning-calendar'
import { PLANNING_EVENT_TYPES, type PlanningEvent } from '@/lib/team-planning-shared'

export function PlanEventButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Planifier un événement au planning"
      title="Planifier un événement"
      className={PLAN_BUTTON_CLASS}
    >
      <CalendarPlus aria-hidden="true" className="size-4" />
      Planifier
    </button>
  )
}

export function PlanningRefreshButton({ loading, onClick }: { loading: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={loading}
      aria-label="Actualiser le planning"
      title="Actualiser le planning"
      className="inline-flex size-10 shrink-0 items-center justify-center rounded-full text-muted-foreground transition hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
    >
      <RefreshCw aria-hidden="true" className={`size-4 ${loading ? 'animate-spin' : ''}`} />
    </button>
  )
}

/** Filtres par type : leurs pastilles de couleur servent aussi de légende au calendrier. */
export function PlanningToolbar({
  selectedTypes,
  onToggleTypes,
  onShowAllTypes,
}: {
  selectedTypes: PlanningEvent['type'][]
  onToggleTypes: (types: readonly PlanningEvent['type'][]) => void
  onShowAllTypes: () => void
}) {
  return (
    <div className="grid grid-cols-4 gap-1.5" role="group" aria-label="Filtrer les événements">
      {EVENT_FILTERS.map((filter) => {
        const selected = filter.types.every((type) => selectedTypes.includes(type))
        return (
          <button
            key={filter.id}
            type="button"
            aria-label={`Afficher ou masquer ${filter.accessibleLabel ?? filter.label}`}
            aria-pressed={selected}
            onClick={() => onToggleTypes(filter.types)}
            className={`flex min-h-12 min-w-0 flex-col items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border px-0.5 text-[11px] font-semibold transition sm:text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
              selected ? 'border-border bg-card text-foreground' : 'border-transparent bg-muted/60 text-muted-foreground opacity-50'
            }`}
          >
            <span aria-hidden="true" className="flex gap-0.5">
              {filter.types.map((type) => (
                <span key={type} className={`h-1 rounded-full ${filter.types.length > 1 ? 'w-2.5' : 'w-5'} ${EVENT_MARKER_COLORS[type]}`} />
              ))}
            </span>
            {filter.label}
          </button>
        )
      })}
      {selectedTypes.length !== PLANNING_EVENT_TYPES.length && (
        <button
          type="button"
          onClick={onShowAllTypes}
          className="col-span-4 min-h-9 px-2 text-xs font-bold text-primary underline-offset-2 hover:underline"
        >
          Tout
        </button>
      )}
    </div>
  )
}

export function PlanningViewSwitch({
  view,
  onChange,
}: {
  view: PlanningPeriodView
  onChange: (view: PlanningPeriodView) => void
}) {
  return (
    <div
      className="flex min-w-0 gap-1 overflow-x-auto overscroll-x-contain rounded-xl bg-muted p-1"
      role="group"
      aria-label="Affichage du planning"
    >
      {PLANNING_VIEWS.map((option) => (
        <button
          key={option.id}
          type="button"
          aria-pressed={view === option.id}
          onClick={() => onChange(option.id)}
          className={`min-h-9 shrink-0 flex-1 whitespace-nowrap rounded-lg px-2.5 text-xs font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:px-4 sm:text-sm md:min-h-11 md:text-base ${
            view === option.id
              ? 'bg-card text-foreground shadow-sm'
              : 'text-muted-foreground hover:text-foreground'
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}

export function PlanningPeriodNav({
  label,
  onShift,
}: {
  label: string
  onShift: (direction: -1 | 1) => void
}) {
  const buttonClass = 'inline-flex size-10 items-center justify-center rounded-full text-muted-foreground transition hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
  return (
    <div className="flex items-center justify-between gap-2">
      <button type="button" aria-label="Période précédente" onClick={() => onShift(-1)} className={buttonClass}>
        <ChevronLeft aria-hidden="true" className="size-4 md:size-5" />
      </button>
      <p className="min-w-36 text-center text-base font-bold tabular-nums first-letter:uppercase md:text-lg">{label}</p>
      <button type="button" aria-label="Période suivante" onClick={() => onShift(1)} className={buttonClass}>
        <ChevronRight aria-hidden="true" className="size-4 md:size-5" />
      </button>
    </div>
  )
}
