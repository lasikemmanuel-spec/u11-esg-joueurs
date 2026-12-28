'use client'

import { useMemo, useState } from 'react'
import { LoaderCircle, Search, X } from 'lucide-react'
import { TournamentDialogOverlay } from '@/components/tournament-dialog-parts'
import type { PublicPlayer } from '@/lib/players'
import { comparePlayersByName, type TournamentItem } from '@/lib/tournament-display'
import { FIRST_GUEST_NUMBER, withGuests, type TournamentGuest } from '@/lib/tournaments-shared'

/** Choix des joueurs convoqués pour un tournoi déjà créé. */
export function TournamentConvocationDialog({
  tournament,
  players,
  saving,
  onClose,
  onSave,
}: {
  tournament: TournamentItem
  players: PublicPlayer[]
  saving: boolean
  onClose: () => void
  onSave: (numbers: number[], guests: TournamentGuest[]) => Promise<void>
}) {
  const [selected, setSelected] = useState(() => new Set(tournament.convokedPlayers))
  const [guests, setGuests] = useState<TournamentGuest[]>(() => tournament.guests ?? [])
  const [guestName, setGuestName] = useState('')
  const [query, setQuery] = useState('')
  const [saveError, setSaveError] = useState('')
  const filteredPlayers = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase('fr-FR')
    return withGuests(players, guests)
      .filter((player) => `${player.firstName} ${player.lastName}`.toLocaleLowerCase('fr-FR').includes(normalizedQuery))
      .sort(comparePlayersByName)
  }, [guests, players, query])

  const togglePlayer = (number: number) => setSelected((current) => {
    const next = new Set(current)
    if (next.has(number)) next.delete(number)
    else next.add(number)
    return next
  })

  const addGuest = () => {
    const name = guestName.trim()
    if (!name) return
    // Tiré au hasard pour rester distinct des joueurs ajoutés aux autres tournois.
    const number = FIRST_GUEST_NUMBER + Math.floor(Math.random() * 1_000_000)
    setGuests((current) => [...current, { number, name }])
    setSelected((current) => new Set(current).add(number))
    setGuestName('')
    setQuery('')
  }

  const save = () => {
    setSaveError('')
    void onSave([...selected], guests).catch((error: unknown) =>
      setSaveError(error instanceof Error ? error.message : 'Impossible d’enregistrer la sélection.'))
  }

  return (
    <TournamentDialogOverlay labelledBy="tournament-convocations-title" saving={saving} onClose={onClose} layer="top">
      <section className="flex max-h-[88dvh] w-full max-w-lg flex-col overflow-hidden rounded-3xl border border-border bg-card shadow-2xl">
        <header className="flex items-center justify-between border-b border-border bg-muted/40 px-4 py-3">
          <div>
            <h2 id="tournament-convocations-title" className="text-base font-black">Joueurs convoqués</h2>
            <p className="text-xs text-muted-foreground">{tournament.name} · {selected.size} sélectionné{selected.size === 1 ? '' : 's'}</p>
          </div>
          <button type="button" onClick={onClose} disabled={saving} aria-label="Fermer" className="grid size-9 place-items-center rounded-full border border-border bg-background disabled:opacity-50">
            <X aria-hidden="true" className="size-4" />
          </button>
        </header>
        <label className="relative m-3">
          <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Rechercher un joueur" aria-label="Rechercher un joueur" className="h-11 w-full rounded-xl border border-border bg-background pl-9 pr-3 text-sm" />
        </label>
        <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-3">
          {filteredPlayers.map((player) => (
            <label key={player.number} className="flex min-h-11 cursor-pointer items-center gap-3 border-b border-border/60 px-2 text-sm">
              <input
                type="checkbox"
                checked={selected.has(player.number)}
                onChange={() => togglePlayer(player.number)}
                className="size-5 accent-[#1e3a8a]"
              />
              <span className="flex-1 font-semibold">{player.firstName}</span>
              <span className="text-xs text-muted-foreground">{player.number >= FIRST_GUEST_NUMBER ? 'Ajouté' : `N° ${player.number}`}</span>
            </label>
          ))}
          {filteredPlayers.length === 0 && <p className="p-4 text-center text-sm text-muted-foreground">Aucun joueur trouvé.</p>}
        </div>
        <div className="flex gap-2 border-t border-border p-3">
          <input
            value={guestName}
            onChange={(event) => setGuestName(event.target.value)}
            onKeyDown={(event) => { if (event.key === 'Enter') addGuest() }}
            maxLength={40}
            placeholder="Joueur absent de la liste"
            aria-label="Prénom du joueur à ajouter"
            className="h-11 min-w-0 flex-1 rounded-xl border border-border bg-background px-3 text-sm"
          />
          <button type="button" onClick={addGuest} disabled={!guestName.trim() || saving} className="min-h-11 rounded-xl border border-border px-4 text-sm font-bold disabled:opacity-50">
            Ajouter
          </button>
        </div>
        <footer className="flex justify-end gap-2 border-t border-border p-3">
          <button type="button" onClick={onClose} disabled={saving} className="min-h-10 rounded-xl border border-border px-4 text-sm font-bold">Annuler</button>
          <button type="button" onClick={save} disabled={saving} className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-[#172554] px-4 text-sm font-black text-white disabled:opacity-50">
            {saving && <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />}
            Enregistrer
          </button>
        </footer>
        {saveError && <p role="alert" className="border-t border-destructive/30 bg-destructive/10 px-4 py-2 text-xs font-bold text-destructive">{saveError}</p>}
      </section>
    </TournamentDialogOverlay>
  )
}
