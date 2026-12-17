'use client'

import { CalendarPlus, ChevronLeft, ChevronRight, RefreshCw } from 'lucide-react'
import {
  EVENT_FILTERS,
  EVENT_MARKER_COLORS,
  PLAN_BUTTON_CLASS,
  PLANNING_VIEWS,
  TYPE_LABELS,
} from '@/components/team-planning-styles'
import type { PlanningPeriodView } from '@/lib/team-planning-calendar'
import { PLANNING_EVENT_TYPES, type PlanningEvent } from '@/lib/team-planning-shared'

export function PlanEventButton({ onClick, placement }: { onClick: () => void; placement: 'mobile' | 'desktop' }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Planifier un événement au planning"
      title="Planifier un événement"
      className={`${PLAN_BUTTON_CLASS} ${placement === 'mobile' ? 'inline-flex sm:hidden' : 'hidden sm:inline-flex'}`}
    >
      <CalendarPlus
        aria-hidden="true"
        className={`size-4 transition-transform duration-200 group-hover:rotate-[-8deg] ${placement === 'desktop' ? 'sm:size-[18px]' : ''}`}
      />
      <span>Planifier</span>
      <span aria-hidden="true" className="transition-transform duration-200 group-hover:animate-bounce">⚽</span>
    </button>
  )
}

export function PlanningToolbar({
  canManage,
  selectedTypes,
  loading,
  onToggleTypes,
  onShowAllTypes,
  onPlan,
  onRefresh,
}: {
  canManage: boolean
  selectedTypes: PlanningEvent['type'][]
  loading: boolean
  onToggleTypes: (types: readonly PlanningEvent['type'][]) => void
  onShowAllTypes: () => void
  onPlan: () => void
  onRefresh: () => void
}) {
  return (
    <div className="flex min-w-0 flex-nowrap items-center gap-1.5 overflow-x-auto overscroll-x-contain py-0.5">
      <div className="flex shrink-0 items-center gap-1" role="group" aria-label="Filtrer les événements">
        {EVENT_FILTERS.map((filter) => {
          const selected = filter.types.every((type) => selectedTypes.includes(type))
          return (
            <button
              key={filter.id}
              type="button"
              aria-label={`Afficher ou masquer ${filter.accessibleLabel ?? filter.label}`}
              aria-pressed={selected}
              onClick={() => onToggleTypes(filter.types)}
              className={`inline-flex min-h-9 shrink-0 items-center justify-center gap-0.5 whitespace-nowrap rounded-xl border px-1 text-[10px] font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:min-h-10 md:gap-1 md:px-2 md:text-xs ${
                selected
                  ? 'border-blue-300 bg-gradient-to-r from-blue-50 to-sky-100 text-[#1e3a8a] shadow-sm ring-1 ring-[#d4af37]/40 dark:border-blue-700 dark:from-blue-950/70 dark:to-slate-900 dark:text-sky-100'
                  : 'border-border/70 bg-background/50 text-muted-foreground hover:border-blue-300 hover:bg-blue-50/70 dark:hover:bg-blue-950/30'
              }`}
            >
              <span aria-hidden="true" className="text-xs leading-none md:text-sm">{filter.emoji}</span>
              {filter.label}
            </button>
          )
        })}
        {selectedTypes.length !== PLANNING_EVENT_TYPES.length && (
          <button
            type="button"
            onClick={onShowAllTypes}
            className="min-h-9 shrink-0 px-1.5 text-[11px] font-bold text-primary underline-offset-2 hover:underline md:text-xs"
          >
            Tout
          </button>
        )}
      </div>

      <div className="ml-auto flex shrink-0 items-center gap-1.5 pl-1">
        {canManage && <PlanEventButton onClick={onPlan} placement="desktop" />}
        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          aria-label="Actualiser le planning"
          title="Actualiser le planning"
          className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl border border-border/70 bg-background/70 text-muted-foreground transition hover:bg-background hover:text-foreground disabled:opacity-50"
        >
          <RefreshCw aria-hidden="true" className={`size-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>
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
      className="flex min-w-0 gap-1 overflow-x-auto overscroll-x-contain rounded-2xl border border-border/70 bg-muted/30 p-1.5 shadow-sm"
      role="group"
      aria-label="Affichage du planning"
    >
      {PLANNING_VIEWS.map((option) => (
        <button
          key={option.id}
          type="button"
          aria-pressed={view === option.id}
          onClick={() => onChange(option.id)}
          className={`min-h-10 shrink-0 flex-1 whitespace-nowrap rounded-xl px-2.5 text-xs font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:px-4 sm:text-sm md:min-h-11 md:text-base ${
            view === option.id
              ? 'bg-primary text-primary-foreground shadow-sm'
              : 'text-muted-foreground hover:bg-background hover:text-foreground'
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}

export function PlanningLegend() {
  return (
    <div
      className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-border/60 bg-card/70 px-3 py-2 text-[11px] font-semibold text-muted-foreground sm:gap-x-4 sm:text-xs"
      aria-label="Légende des couleurs des événements"
    >
      <span className="font-bold text-foreground">Légende</span>
      {PLANNING_EVENT_TYPES.map((type) => (
        <span key={type} className="inline-flex items-center gap-1.5 whitespace-nowrap">
          <span aria-hidden="true" className={`size-2.5 rounded-sm ${EVENT_MARKER_COLORS[type]}`} />
          {TYPE_LABELS[type]}
        </span>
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
  const buttonClass = 'inline-flex size-9 items-center justify-center rounded-lg border border-border hover:bg-muted md:size-10'
  return (
    <div className="flex items-center justify-center gap-2">
      <button type="button" aria-label="Période précédente" onClick={() => onShift(-1)} className={buttonClass}>
        <ChevronLeft aria-hidden="true" className="size-4 md:size-5" />
      </button>
      <p className="min-w-36 text-center text-sm font-bold capitalize md:text-base">{label}</p>
      <button type="button" aria-label="Période suivante" onClick={() => onShift(1)} className={buttonClass}>
        <ChevronRight aria-hidden="true" className="size-4 md:size-5" />
      </button>
    </div>
  )
}
