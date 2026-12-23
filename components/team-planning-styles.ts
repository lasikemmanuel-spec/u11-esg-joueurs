import type { NonPresentTrainingStatus } from '@/lib/training-attendance-metrics'
import type { PlanningPeriodView } from '@/lib/team-planning-calendar'
import type { PlanningEvent } from '@/lib/team-planning-shared'

export const TYPE_LABELS: Record<PlanningEvent['type'], string> = {
  training: 'Entraînement',
  match: 'Match',
  tournament: 'Tournoi',
  meeting: 'Réunion',
  cohesion: 'Journée de cohésion',
}

export const NON_PRESENT_STATUS_BADGES: Record<NonPresentTrainingStatus, { label: string; className: string }> = {
  AJ: {
    label: 'Absence justifiée',
    className: 'border-amber-300/70 bg-amber-500/15 text-amber-900 dark:text-amber-200',
  },
  AI: {
    label: 'Absence injustifiée',
    className: 'border-rose-300/70 bg-rose-500/15 text-rose-800 dark:text-rose-200',
  },
  B: {
    label: 'Blessé',
    className: 'border-sky-300/70 bg-sky-500/15 text-sky-800 dark:text-sky-200',
  },
  E: {
    label: 'Exempt',
    className: 'border-violet-300/70 bg-violet-500/15 text-violet-800 dark:text-violet-200',
  },
}

export const EVENT_COLORS: Record<PlanningEvent['type'], { card: string; badge: string }> = {
  training: {
    card: 'border-l-sky-600 bg-gradient-to-r from-sky-100/90 to-card dark:from-sky-950/45',
    badge: 'bg-sky-500/15 text-sky-800 dark:text-sky-200',
  },
  match: {
    card: 'border-l-amber-500 bg-gradient-to-r from-amber-100/90 to-card dark:from-amber-950/45',
    badge: 'bg-amber-500/20 text-amber-900 dark:text-amber-200',
  },
  tournament: {
    card: 'border-l-emerald-600 bg-gradient-to-r from-emerald-100/90 to-card dark:from-emerald-950/45',
    badge: 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-200',
  },
  meeting: {
    card: 'border-l-violet-600 bg-gradient-to-r from-violet-100/90 to-card dark:from-violet-950/45',
    badge: 'bg-violet-500/15 text-violet-800 dark:text-violet-200',
  },
  cohesion: {
    card: 'border-l-rose-600 bg-gradient-to-r from-rose-100/90 to-card dark:from-rose-950/45',
    badge: 'bg-rose-500/15 text-rose-800 dark:text-rose-200',
  },
}

export const EVENT_MARKER_COLORS: Record<PlanningEvent['type'], string> = {
  training: 'bg-sky-500',
  match: 'bg-orange-500',
  tournament: 'bg-emerald-500',
  meeting: 'bg-violet-500',
  cohesion: 'bg-rose-500',
}

export const PLANNING_VIEWS: { id: PlanningPeriodView; label: string }[] = [
  { id: 'week', label: 'Semaine' },
  { id: 'month', label: 'Mois' },
  { id: 'year', label: 'Année' },
]

export const WEEKDAY_LABELS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim']
export const WEEKDAY_INITIALS = ['L', 'M', 'M', 'J', 'V', 'S', 'D']

export type PlanningEventFilter = {
  id: string
  label: string
  accessibleLabel?: string
  emoji: string
  types: readonly PlanningEvent['type'][]
}

export const EVENT_FILTERS: PlanningEventFilter[] = [
  { id: 'training', label: 'Entraînement', emoji: '🏃', types: ['training'] },
  { id: 'match', label: 'Match', emoji: '⚽', types: ['match'] },
  { id: 'tournament', label: 'Tournoi', emoji: '🏆', types: ['tournament'] },
  {
    id: 'meeting-cohesion',
    label: 'Vie du club',
    accessibleLabel: 'Réunions et journées de cohésion',
    emoji: '🤝',
    types: ['meeting', 'cohesion'],
  },
]

export const STATUS_LABELS: Record<PlanningEvent['status'], string> = {
  confirmed: 'Confirmé',
  postponed: 'Reporté',
  cancelled: 'Annulé',
}

export const TOURNAMENT_FORMAT_LABELS: Record<'futsal' | 'football8', string> = {
  futsal: 'Futsal',
  football8: 'Foot à 8 extérieur',
}

export const EVENT_FORM_INPUT_CLASS = 'h-10 min-w-0 w-full rounded-lg border border-[#d4af37]/60 bg-background px-3 text-sm font-normal text-foreground outline-none focus-visible:ring-2 focus-visible:ring-[#d4af37]'
export const PLAN_BUTTON_CLASS = 'inline-flex min-h-10 shrink-0 items-center justify-center gap-1.5 rounded-full bg-[#f6d65c] px-4 text-sm font-bold text-blue-950 transition hover:bg-[#efca3c] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2'
