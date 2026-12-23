import { CalendarDays, ChevronDown, Sparkles } from 'lucide-react'
import { ClubCrest } from '@/components/club-crest'
import { MATCH_SEASON_MONTHS } from '@/lib/match-season'

export function MatchCalendarHeader({
  month,
  onMonthChange,
}: {
  month: string
  onMonthChange: (month: string) => void
}) {
  return (
    <header className="relative overflow-hidden bg-gradient-to-r from-[#172554] via-[#1e3a8a] to-[#172554] px-4 py-3 sm:px-5 sm:py-4">
      <Sparkles aria-hidden="true" className="absolute -right-3 -top-5 size-24 rotate-12 text-[#d4af37]/15" />
      <div className="relative flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <ClubCrest className="size-9 shrink-0 ring-2 ring-[#d4af37] sm:size-11" />
          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-[#d4af37]">ES Genech · U11</p>
            <h2 id="match-entry-title" className="text-sm font-black text-white sm:text-base">Calendrier &amp; résultats</h2>
          </div>
        </div>
        <div className="flex w-full min-w-0 items-center gap-2 sm:w-auto sm:shrink-0">
          <label className="relative flex min-h-10 min-w-0 flex-1 items-center rounded-xl border-2 border-[#d4af37] bg-white/10 shadow-sm transition hover:bg-white/15 focus-within:ring-2 focus-within:ring-[#d4af37]/60 sm:min-h-11 sm:flex-none">
            <CalendarDays aria-hidden="true" className="pointer-events-none absolute left-3 size-4 text-[#d4af37]" />
            <select
              aria-label="Mois"
              value={month}
              onChange={(event) => onMonthChange(event.target.value)}
              className="h-9 min-w-0 w-full appearance-none bg-transparent py-1 pl-9 pr-8 text-xs font-black text-white outline-none sm:h-10 sm:min-w-40 sm:w-auto sm:pr-9 sm:text-sm"
            >
              {MATCH_SEASON_MONTHS.map(({ value, label }) => (
                <option key={value} value={value} className="bg-[#172554] text-white">{label}</option>
              ))}
            </select>
            <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-3 size-4 text-[#d4af37]" />
          </label>
        </div>
      </div>
    </header>
  )
}

export function MatchEntryAccessNotice({
  enabled,
  signedIn,
  onConnect,
}: {
  enabled: boolean
  signedIn: boolean
  onConnect: () => void
}) {
  if (!enabled) {
    return (
      <p className="mt-3 rounded-lg bg-muted px-3 py-2 text-sm text-muted-foreground">
        La saisie est désactivée dans cet aperçu. Elle sera disponible sur le site officiel après connexion.
      </p>
    )
  }
  if (signedIn) return null
  return (
    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-muted px-3 py-2">
      <p className="text-sm text-muted-foreground">Connecte-toi dans l’espace éducateurs ci-dessous pour ajouter ou modifier les matchs.</p>
      <button
        type="button"
        onClick={onConnect}
        className="inline-flex min-h-9 shrink-0 items-center justify-center rounded-lg bg-primary px-3 text-sm font-bold text-primary-foreground"
      >
        Connexion
      </button>
    </div>
  )
}
