'use client'

import { useMemo, useState } from 'react'
import { LoaderCircle, Search, X } from 'lucide-react'
import { TournamentDialogOverlay } from '@/components/tournament-dialog-parts'
import type { PublicPlayer } from '@/lib/players'
import { comparePlayersByName, teamLabel, type TournamentItem } from '@/lib/tournament-display'
import { FIRST_GUEST_NUMBER, normalizePlayerTeams, withGuests, type PlayerTeams, type TournamentGuest } from '@/lib/tournaments-shared'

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
  onSave: (numbers: number[], playerTeams: PlayerTeams, guests: TournamentGuest[]) => Promise<void>
}) {
  const [selected, setSelected] = useState(() => new Set(tournament.convokedPlayers))
  const [playerTeams, setPlayerTeams] = useState<PlayerTeams>(() => ({ ...tournament.playerTeams }))
  const splitTeams = tournament.team === 'both'
  const teamCount = (team: 'E1' | 'E2') => [...selected].filter((number) => playerTeams[number] === team || playerTeams[number] === 'both').length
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

  /** E1 et E2 se cochent séparément : un joueur peut dépanner dans les deux équipes. */
  const toggleTeam = (number: number, team: 'E1' | 'E2') => {
    const current = selected.has(number) ? playerTeams[number] : undefined
    const inE1 = team === 'E1' ? !(current === 'E1' || current === 'both') : current === 'E1' || current === 'both'
    const inE2 = team === 'E2' ? !(current === 'E2' || current === 'both') : current === 'E2' || current === 'both'
    setPlayerTeams((teams) => {
      const next = { ...teams }
      if (inE1 && inE2) next[number] = 'both'
      else if (inE1) next[number] = 'E1'
      else if (inE2) next[number] = 'E2'
      else delete next[number]
      return next
    })
    setSelected((numbers) => new Set(numbers).add(number))
  }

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
    void onSave([...selected], normalizePlayerTeams(playerTeams, [...selected]), guests).catch((error: unknown) =>
      setSaveError(error instanceof Error ? error.message : 'Impossible d’enregistrer la sélection.'))
  }

  return (
    <TournamentDialogOverlay labelledBy="tournament-convocations-title" saving={saving} onClose={onClose} layer="top">
      <section className="flex max-h-[88dvh] w-full max-w-lg flex-col overflow-hidden rounded-3xl border border-border bg-card shadow-2xl">
        <header className="flex items-center justify-between border-b border-border bg-muted/40 px-4 py-3">
          <div>
            <h2 id="tournament-convocations-title" className="text-base font-black">Joueurs convoqués</h2>
            <p className="text-xs text-muted-foreground">{tournament.name} · {selected.size} sélectionné{selected.size === 1 ? '' : 's'}{splitTeams ? ` · E1 : ${teamCount('E1')} · E2 : ${teamCount('E2')}` : ''}</p>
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
            <div key={player.number} className="flex min-h-11 items-center gap-2 border-b border-border/60 px-2 text-sm">
              <label className="flex min-h-11 flex-1 cursor-pointer items-center gap-3">
              <input
                type="checkbox"
                checked={selected.has(player.number)}
                onChange={() => togglePlayer(player.number)}
                className="size-5 accent-[#1e3a8a]"
              />
              <span className="flex-1 font-semibold">{player.firstName}</span>
              <span className="text-xs text-muted-foreground">{player.number >= FIRST_GUEST_NUMBER ? 'Ajouté' : `N° ${player.number}`}</span>
              </label>
              {splitTeams && (['E1', 'E2'] as const).map((team) => {
                const active = selected.has(player.number) && (playerTeams[player.number] === team || playerTeams[player.number] === 'both')
                return (
                  <button
                    key={team}
                    type="button"
                    aria-pressed={active}
                    aria-label={`${player.firstName} en ${teamLabel(team)}`}
                    onClick={() => toggleTeam(player.number, team)}
                    className={`min-h-9 min-w-10 rounded-lg border text-xs font-black ${active ? 'border-[#172554] bg-[#172554] text-amber-300' : 'border-border bg-background'}`}
                  >
                    {team}
                  </button>
                )
              })}
            </div>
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
