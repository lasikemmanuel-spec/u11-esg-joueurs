import { Search, X } from 'lucide-react'

/** Recherche d'un joueur. Le texte en 16 px évite le zoom automatique de Safari sur iPhone. */
export function PlayerSearchInput({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <div className="relative">
      <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted-foreground" />
      <input
        type="text"
        inputMode="search"
        enterKeyHint="search"
        autoComplete="off"
        aria-label="Rechercher un joueur"
        placeholder="Rechercher un joueur…"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-12 w-full rounded-xl border border-border bg-background px-11 text-base text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
      />
      {value && (
        <button type="button" aria-label="Effacer la recherche" onClick={() => onChange('')} className="absolute top-0.5 right-0.5 inline-flex size-11 items-center justify-center rounded-lg text-muted-foreground hover:text-foreground">
          <X aria-hidden="true" className="size-5" />
        </button>
      )}
    </div>
  )
}
