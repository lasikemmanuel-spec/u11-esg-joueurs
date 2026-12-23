'use client'

import { useState } from 'react'
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react'
import { WEEKDAY_INITIALS } from '@/components/team-planning-styles'
import { MATCH_SEASON_END, MATCH_SEASON_START } from '@/lib/match-season'
import { getPlanningMonthCalendarDays, shiftPlanningPeriod } from '@/lib/team-planning-calendar'
import { formatDate, formatMonthName } from '@/lib/team-planning-display'
import { isTrainingEntryClosed } from '@/lib/training-attendance-shared'
import { getAdjacentTrainingDates, type TrainingDayState } from '@/lib/training-history'

const DAY_STATES: Record<TrainingDayState | 'upcoming', { label: string; className: string }> = {
  recorded: { label: 'Saisie', className: 'bg-emerald-600 text-white' },
  todo: { label: 'À saisir', className: 'bg-amber-300 text-amber-950' },
  upcoming: { label: 'À venir', className: 'bg-sky-100 text-sky-900' },
  cancelled: { label: 'Annulée', className: 'bg-slate-300 text-slate-700 line-through' },
}

const ARROW_CLASS = 'inline-flex size-11 shrink-0 items-center justify-center rounded-xl bg-white/10 text-white outline-none transition hover:bg-white/20 focus-visible:ring-2 focus-visible:ring-amber-300 disabled:opacity-30'

/** Date de la séance : flèches d'une séance à l'autre, et calendrier du mois à déplier. */
export function TrainingDatePicker({
  date,
  days,
  disabled,
  onChange,
}: {
  date: string
  days: Map<string, TrainingDayState>
  disabled: boolean
  /** Renvoie false si le changement de date est refusé. */
  onChange: (date: string) => boolean
}) {
  /** Mois affiché ; null quand le calendrier est replié. */
  const [openMonth, setOpenMonth] = useState<string | null>(null)
  const { previous, next } = getAdjacentTrainingDates(days, date)
  // Une séance à venir n'est pas « à saisir » : elle ne peut pas encore l'être.
  const displayState = (day: string) => {
    const state = days.get(day)
    return state === 'todo' && isTrainingEntryClosed(day) ? 'upcoming' : state
  }
  const state = displayState(date)

  const select = (nextDate: string) => {
    if (nextDate === date || onChange(nextDate)) setOpenMonth(null)
  }

  return (
    <div>
      <div className="flex items-center gap-2">
        <button type="button" aria-label="Séance précédente" title="Séance précédente" disabled={disabled || !previous} onClick={() => previous && select(previous)} className={ARROW_CLASS}>
          <ChevronLeft aria-hidden="true" className="size-5" />
        </button>
        <button
          type="button"
          disabled={disabled || !date}
          aria-expanded={openMonth !== null}
          onClick={() => setOpenMonth((current) => current ? null : `${date.slice(0, 7)}-01`)}
          className="flex min-h-12 min-w-0 flex-1 items-center justify-center gap-2 rounded-xl border border-white/20 bg-white/10 px-2 text-white outline-none transition hover:bg-white/20 focus-visible:ring-2 focus-visible:ring-amber-300"
        >
          <CalendarDays aria-hidden="true" className="size-5 shrink-0 text-amber-300" />
          <span className="min-w-0 text-left leading-tight">
            <span className="block text-sm font-black first-letter:uppercase sm:text-base">{date && formatDate(date, { weekday: 'short', month: 'short' })}</span>
            <span className="block text-[11px] font-semibold text-white/75">
              {state ? `Séance ${DAY_STATES[state].label.toLocaleLowerCase('fr-FR')}` : 'Aucune séance prévue'}
            </span>
          </span>
          <ChevronDown aria-hidden="true" className={`size-4 shrink-0 transition-transform ${openMonth ? 'rotate-180' : ''}`} />
        </button>
        <button type="button" aria-label="Séance suivante" title="Séance suivante" disabled={disabled || !next} onClick={() => next && select(next)} className={ARROW_CLASS}>
          <ChevronRight aria-hidden="true" className="size-5" />
        </button>
      </div>

      {openMonth && (
        <div className="mx-auto mt-3 max-w-md rounded-xl bg-white p-2.5 text-slate-900">
          <div className="flex items-center justify-between">
            <button type="button" aria-label="Mois précédent" disabled={openMonth <= MATCH_SEASON_START} onClick={() => setOpenMonth(shiftPlanningPeriod('month', openMonth, -1))} className="inline-flex size-11 items-center justify-center rounded-lg hover:bg-slate-100 disabled:opacity-30">
              <ChevronLeft aria-hidden="true" className="size-5" />
            </button>
            <p aria-live="polite" className="text-sm font-black first-letter:uppercase">{formatMonthName(openMonth)}</p>
            <button type="button" aria-label="Mois suivant" disabled={openMonth.slice(0, 7) >= MATCH_SEASON_END.slice(0, 7)} onClick={() => setOpenMonth(shiftPlanningPeriod('month', openMonth, 1))} className="inline-flex size-11 items-center justify-center rounded-lg hover:bg-slate-100 disabled:opacity-30">
              <ChevronRight aria-hidden="true" className="size-5" />
            </button>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center">
            {WEEKDAY_INITIALS.map((weekday, index) => (
              <span key={index} aria-hidden="true" className="py-1 text-[11px] font-bold text-slate-500">{weekday}</span>
            ))}
            {getPlanningMonthCalendarDays(openMonth).map((day) => {
              if (day.slice(0, 7) !== openMonth.slice(0, 7)) return <span key={day} aria-hidden="true" />
              const dayState = displayState(day)
              return (
                <button
                  key={day}
                  type="button"
                  aria-pressed={day === date}
                  aria-label={`${formatDate(day)}${dayState ? `, séance ${DAY_STATES[dayState].label.toLocaleLowerCase('fr-FR')}` : ''}`}
                  onClick={() => select(day)}
                  className={`h-10 rounded-lg text-sm tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-sky-600 ${dayState ? `font-black ${DAY_STATES[dayState].className}` : 'text-slate-600 hover:bg-slate-100'} ${day === date ? 'ring-2 ring-[#14234e] ring-offset-1' : ''}`}
                >
                  {Number(day.slice(8))}
                </button>
              )
            })}
          </div>
          <ul className="mt-2 flex flex-wrap justify-center gap-x-4 gap-y-1 text-[11px] font-semibold text-slate-700">
            {Object.values(DAY_STATES).map((item) => (
              <li key={item.label} className="flex items-center gap-1.5">
                <span aria-hidden="true" className={`size-3 rounded ${item.className}`} />{item.label}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
