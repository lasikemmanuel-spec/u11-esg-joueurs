'use client'

import {
  EVENT_COLORS,
  EVENT_MARKER_COLORS,
  EVENT_SHORT_LABELS,
  TYPE_LABELS,
  WEEKDAY_INITIALS,
  WEEKDAY_LABELS,
} from '@/components/team-planning-styles'
import {
  getPlanningMonthCalendarDays,
  getPlanningMonthStarts,
  getPlanningPeriodRange,
} from '@/lib/team-planning-calendar'
import {
  describeCalendarDay,
  formatMonthName,
  getEventsOnDate,
  orderMonthsFromCurrent,
} from '@/lib/team-planning-display'
import type { PlanningCardEvent } from '@/lib/team-planning-match-events'
import { planningEventOverlapsDateRange } from '@/lib/team-planning-shared'

function dayOfMonth(dateKey: string) {
  return new Date(`${dateKey}T12:00:00`).getDate()
}

/** Vue « Mois » : grille de 7 colonnes avec les événements de chaque jour. */
export function PlanningMonthCalendar({
  monthStart,
  events,
  today,
  selectedDate,
  onSelectDate,
}: {
  monthStart: string
  events: PlanningCardEvent[]
  today: string
  selectedDate: string | null
  onSelectDate: (date: string) => void
}) {
  return (
    <section
      aria-label={`Calendrier du mois de ${formatMonthName(monthStart)}`}
      className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm"
    >
      <div className="grid grid-cols-7 border-b border-border bg-muted/40">
        {WEEKDAY_LABELS.map((weekday) => (
          <span key={weekday} className="py-2 text-center text-[10px] font-bold uppercase text-muted-foreground sm:text-xs">
            {weekday}
          </span>
        ))}
      </div>
      <div className="grid grid-cols-7">
        {getPlanningMonthCalendarDays(monthStart).map((dateKey) => {
          const isInMonth = dateKey.slice(0, 7) === monthStart.slice(0, 7)
          const dateEvents = isInMonth ? getEventsOnDate(events, dateKey) : []
          const { ariaLabel, title } = describeCalendarDay(dateKey, dateEvents)
          const isSelected = selectedDate === dateKey
          return (
            <button
              key={dateKey}
              type="button"
              disabled={!isInMonth}
              aria-label={ariaLabel}
              aria-pressed={isSelected}
              title={title}
              onClick={() => onSelectDate(dateKey)}
              className={`min-h-[4.25rem] w-full border-b border-r border-border/70 p-1 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:min-h-24 sm:p-1.5 ${isInMonth ? 'hover:bg-muted' : 'cursor-default bg-muted/20 text-muted-foreground/50'} ${isSelected ? 'ring-2 ring-inset ring-primary' : ''}`}
            >
              <div className="flex justify-center sm:justify-start">
                <time
                  dateTime={dateKey}
                  className={`flex size-6 items-center justify-center rounded-full text-xs font-semibold tabular-nums sm:size-7 sm:text-sm ${dateKey === today ? 'bg-primary font-black text-primary-foreground' : ''}`}
                >
                  {dayOfMonth(dateKey)}
                </time>
              </div>
              <div className="mt-1 hidden space-y-0.5 sm:block">
                {dateEvents.slice(0, 2).map((event) => (
                  <div
                    key={event.id}
                    title={event.title}
                    className={`truncate rounded px-1 py-0.5 text-[10px] font-semibold ${EVENT_COLORS[event.type].badge}`}
                  >
                    {event.title}
                  </div>
                ))}
                {dateEvents.length > 2 && (
                  <span className="block px-1 text-[9px] font-semibold text-muted-foreground">
                    +{dateEvents.length - 2} autres
                  </span>
                )}
              </div>
              <div className="mt-1 flex flex-col gap-0.5 sm:hidden">
                {dateEvents.slice(0, 2).map((event) => (
                  <span
                    key={event.id}
                    title={`${TYPE_LABELS[event.type]} : ${event.title}`}
                    className={`block truncate rounded px-0.5 py-0.5 text-center text-[8px] font-bold leading-tight ${EVENT_COLORS[event.type].badge}`}
                  >
                    {EVENT_SHORT_LABELS[event.type]}
                  </span>
                ))}
                {dateEvents.length > 2 && (
                  <span className="text-center text-[8px] font-bold leading-tight text-muted-foreground">
                    +{dateEvents.length - 2}
                  </span>
                )}
              </div>
              {dateEvents.length > 0 && (
                <span className="sr-only">
                  {dateEvents.length} événement{dateEvents.length === 1 ? '' : 's'} : {dateEvents.map((event) => event.title).join(', ')}
                </span>
              )}
            </button>
          )
        })}
      </div>
    </section>
  )
}

/** Vue « Année » : un mini-calendrier par mois de la saison, à partir du mois en cours. */
export function PlanningYearCalendar({
  startDate,
  endDate,
  events,
  today,
  selectedDate,
  onSelectDate,
  onOpenMonth,
}: {
  startDate: string
  endDate: string
  events: PlanningCardEvent[]
  today: string
  selectedDate: string | null
  onSelectDate: (date: string) => void
  onOpenMonth: (monthStart: string) => void
}) {
  const currentMonthStart = `${today.slice(0, 7)}-01`
  const monthStarts = orderMonthsFromCurrent(getPlanningMonthStarts(startDate, endDate), today)

  return (
    <section aria-label={`Calendrier de la saison ${startDate.slice(0, 4)}–${endDate.slice(0, 4)}`}>
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3 lg:grid-cols-4">
        {monthStarts.map((monthStart) => {
          const monthRange = getPlanningPeriodRange('month', monthStart)
          const monthEvents = events.filter((event) =>
            planningEventOverlapsDateRange(event.date, event.endDate, monthRange.startDate, monthRange.endDate),
          )
          const monthName = formatMonthName(monthStart).split(' ')[0]
          return (
            <article
              key={monthStart}
              className={`rounded-2xl border bg-card p-2 shadow-sm sm:p-3 ${monthStart === currentMonthStart ? 'border-primary ring-2 ring-primary/20' : 'border-border'}`}
            >
              <header className="flex items-baseline justify-between gap-1">
                <button
                  type="button"
                  aria-label={`Afficher le calendrier de ${formatMonthName(monthStart)}`}
                  onClick={() => onOpenMonth(monthStart)}
                  className="truncate text-sm font-black capitalize text-foreground hover:text-primary focus-visible:outline-none focus-visible:underline sm:text-base"
                >
                  {monthName}
                </button>
                <span className="shrink-0 text-[9px] font-semibold text-muted-foreground sm:text-[10px]">
                  {monthEvents.length} évén.
                </span>
              </header>
              <div className="mt-2 grid grid-cols-7 gap-x-0.5 text-center">
                {WEEKDAY_INITIALS.map((weekday, index) => (
                  <span key={`${monthStart}-weekday-${index}`} aria-hidden="true" className="text-[8px] font-bold text-muted-foreground sm:text-[9px]">
                    {weekday}
                  </span>
                ))}
                {getPlanningMonthCalendarDays(monthStart).map((dateKey) => {
                  const isInMonth = dateKey.slice(0, 7) === monthStart.slice(0, 7)
                  if (!isInMonth) {
                    return (
                      <span key={dateKey} aria-hidden="true" className="flex aspect-square items-center justify-center text-[9px] text-muted-foreground/30 sm:text-[10px]">
                        {dayOfMonth(dateKey)}
                      </span>
                    )
                  }
                  const dateEvents = getEventsOnDate(monthEvents, dateKey)
                  const { ariaLabel, title } = describeCalendarDay(dateKey, dateEvents)
                  const isSelected = selectedDate === dateKey
                  return (
                    <button
                      key={dateKey}
                      type="button"
                      aria-label={ariaLabel}
                      aria-pressed={isSelected}
                      title={title}
                      onClick={() => onSelectDate(dateKey)}
                      className={`flex aspect-square items-center justify-center rounded-md text-[9px] tabular-nums transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-[10px] ${dateEvents.length > 0 ? `font-bold text-white ${EVENT_MARKER_COLORS[dateEvents[0].type]}` : dateKey === today ? 'bg-primary/10 font-black text-primary' : 'text-foreground'} ${isSelected ? 'ring-2 ring-primary ring-offset-1' : 'hover:bg-muted'}`}
                    >
                      {dayOfMonth(dateKey)}
                    </button>
                  )
                })}
              </div>
            </article>
          )
        })}
      </div>
    </section>
  )
}
