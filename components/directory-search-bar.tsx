import type { ReactNode } from 'react'
import { ContactRound, History, KeyRound, Plus, Search, UsersRound, type LucideIcon } from 'lucide-react'
import { getDirectoryViews, type DirectoryView, type EducatorRole } from '@/lib/educator-roster'

const VIEW_TABS: Record<DirectoryView, { label: string; Icon: LucideIcon }> = {
  players: { label: 'Joueurs', Icon: UsersRound },
  educators: { label: 'Éducateurs', Icon: ContactRound },
  accounts: { label: 'Comptes', Icon: KeyRound },
  audit: { label: 'Historique', Icon: History },
}

/** Recherche commune joueurs / éducateurs, onglets de l'annuaire et bouton d'ajout. */
export function DirectorySearchBar({
  role,
  query,
  view,
  showAddProfile,
  toolbar,
  alert,
  onQueryChange,
  onViewChange,
  onAddProfile,
}: {
  role: EducatorRole
  query: string
  view: DirectoryView
  showAddProfile: boolean
  toolbar: ReactNode
  alert: ReactNode
  onQueryChange: (query: string) => void
  onViewChange: (view: DirectoryView) => void
  onAddProfile: () => void
}) {
  const views = getDirectoryViews(role)
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-accent/50 bg-card p-3 shadow-sm">
      <div className="flex flex-nowrap items-center justify-between gap-2">
        <label htmlFor="directory-search" className="min-w-0 text-xs font-semibold text-primary sm:text-sm">Recherche joueur / éducateur</label>
        <div className="flex shrink-0 items-center gap-1.5">
          {toolbar}
          {showAddProfile && (
            <button
              type="button"
              onClick={onAddProfile}
              aria-label="Ajouter un profil"
              title="Ajouter un profil"
              className="inline-flex size-9 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-gradient-to-r from-[#172554] via-[#1e3a8a] to-[#172554] text-sm font-bold text-amber-300 shadow-sm border border-amber-400/30 transition hover:brightness-110 sm:w-auto sm:px-3"
            >
              <Plus aria-hidden="true" className="size-4" />
              <span className="hidden sm:inline">Ajouter</span>
            </button>
          )}
        </div>
      </div>
      {alert}
      <div className="relative">
        <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <input
          id="directory-search"
          type="search"
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          placeholder="Nom, prénom ou n° de licence…"
          className="h-11 w-full rounded-lg border border-accent/50 bg-background pr-3 pl-10 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
      </div>
      {!query.trim() && (
        <nav aria-label="Choisir un annuaire" className={`grid ${views.length === 4 ? 'grid-cols-4' : 'grid-cols-2'} gap-2 rounded-lg bg-muted/70 p-1`}>
          {views.map((key) => {
            const { label, Icon } = VIEW_TABS[key]
            const isActive = view === key
            return (
              <button
                key={key}
                type="button"
                aria-pressed={isActive}
                onClick={() => onViewChange(key)}
                className={[
                  'inline-flex min-h-10 items-center justify-center gap-2 rounded-md px-3 py-2 text-sm font-semibold transition-all duration-200',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d4af37] focus-visible:ring-offset-2',
                  isActive
                    ? 'bg-gradient-to-r from-[#172554] via-[#1e3a8a] to-[#172554] text-amber-300 font-extrabold shadow-md border border-amber-400/40'
                    : 'text-muted-foreground hover:bg-card hover:text-[#172554]',
                ].join(' ')}
              >
                <Icon aria-hidden="true" className="size-4" />
                {label}
              </button>
            )
          })}
        </nav>
      )}
    </div>
  )
}
