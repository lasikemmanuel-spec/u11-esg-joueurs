'use client'

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { LoaderCircle, Plus, RefreshCw, Trash2, Trophy } from 'lucide-react'
import type { PublicPlayer } from '@/lib/players'
import type { TournamentDashboardData } from '@/lib/tournaments-shared'

type Props = { players: PublicPlayer[]; onOpenMatches: () => void }

function todayKey() {
  const date = new Date()
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset())
  return date.toISOString().slice(0, 10)
}

function displayDate(value: string) {
  const parts = value.split('-').map(Number)
  if (parts.length !== 3 || parts.some(Number.isNaN)) return value
  return new Date(parts[0], parts[1] - 1, parts[2], 12).toLocaleDateString('fr-FR', {
    day: 'numeric', month: 'short', year: 'numeric',
  })
}

function teamLabel(team: 'E1' | 'E2') {
  return team === 'E1' ? 'Équipe 1' : 'Équipe 2'
}

export function TournamentManager({ players, onOpenMatches }: Props) {
  const [data, setData] = useState<TournamentDashboardData | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [importingAgendaId, setImportingAgendaId] = useState('')
  const [agendaFeedback, setAgendaFeedback] = useState<{ eventId: string; kind: 'success' | 'error'; message: string } | null>(null)
  const [error, setError] = useState('')
  const [name, setName] = useState('')
  const [surface, setSurface] = useState<'indoor' | 'outdoor'>('indoor')
  const [team, setTeam] = useState<'E1' | 'E2'>('E1')
  const [startDate, setStartDate] = useState(todayKey)
  const [endDate, setEndDate] = useState(todayKey)
  const [periods, setPeriods] = useState<2 | 3>(2)
  const [minutesPerPeriod, setMinutesPerPeriod] = useState('10')
  const [addToAgenda, setAddToAgenda] = useState(true)
  const [meetingTime, setMeetingTime] = useState('08:30')
  const [startTime, setStartTime] = useState('09:00')
  const [endTime, setEndTime] = useState('17:00')
  const [location, setLocation] = useState('')
  const [selectedNewMatches, setSelectedNewMatches] = useState<string[]>([])
  const [selectedMatchesByTournament, setSelectedMatchesByTournament] = useState<Record<string, string[]>>({})

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const response = await fetch('/api/educators/tournaments', { cache: 'no-store' })
      const result = await response.json() as TournamentDashboardData & { error?: string }
      if (!response.ok) throw new Error(result.error ?? 'Impossible de charger les tournois.')
      setData(result)
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Impossible de charger les tournois.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { void load() }, [load])

  const playerName = useMemo(() => new Map(players.map((player) => [
    player.number,
    `${player.firstName} ${player.lastName}`,
  ])), [players])

  const toggleSelection = (key: string, selected: string[], update: (next: string[]) => void) => {
    update(selected.includes(key) ? selected.filter((item) => item !== key) : [...selected, key])
  }

  const create = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (addToAgenda && (!location.trim() || (startDate === endDate && endTime <= startTime))) {
      setError(!location.trim()
        ? 'Indique le lieu du tournoi pour l’ajouter à l’agenda.'
        : 'L’heure de fin doit être après l’heure de début pour un tournoi sur une seule journée.')
      return
    }
    setSaving(true)
    setError('')
    try {
      const response = await fetch('/api/educators/tournaments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'create', name, surface, team, startDate, endDate, periods,
          minutesPerPeriod: Number(minutesPerPeriod),
        }),
      })
      const result = await response.json() as { error?: string; tournament?: { id: string } }
      if (!response.ok || !result.tournament) throw new Error(result.error ?? 'Impossible de créer le tournoi.')
      if (addToAgenda) {
        const agendaResponse = await fetch('/api/team-planning', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            input: {
              date: startDate,
              endDate,
              type: 'tournament',
              tournamentFormat: surface === 'indoor' ? 'futsal' : 'football8',
              team,
              title: name.trim(),
              meetingTime,
              startTime,
              endTime,
              location: location.trim(),
              notes: `${periods} périodes de ${minutesPerPeriod} min · ${surface === 'indoor' ? '5 joueurs + 3 remplaçants maximum' : '8 joueurs + 4 remplaçants maximum'}`,
              status: 'confirmed',
            },
          }),
        })
        const agendaResult = await agendaResponse.json() as { error?: string }
        if (!agendaResponse.ok) {
          throw new Error(`Tournoi créé, mais l’ajout à l’agenda a échoué : ${agendaResult.error ?? 'vérifie les horaires et le lieu dans l’onglet Agenda.'}`)
        }
      }
      if (selectedNewMatches.length > 0) {
        const matches = data?.availableMatches.filter((match) =>
          selectedNewMatches.includes(`${match.date}|${match.team}|${match.slotColumn}`),
        ) ?? []
        const linkResponse = await fetch('/api/educators/tournaments', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'addMatches', tournamentId: result.tournament.id, matches }),
        })
        const linkResult = await linkResponse.json() as { error?: string }
        if (!linkResponse.ok) throw new Error(linkResult.error ?? 'Le tournoi est créé, mais les matchs n’ont pas pu être liés.')
      }
      setName('')
      setSelectedNewMatches([])
      await load()
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Impossible de créer le tournoi.')
      await load()
    } finally {
      setSaving(false)
    }
  }

  const addMatches = async (tournamentId: string) => {
    const selected = selectedMatchesByTournament[tournamentId] ?? []
    if (!selected.length || !data) return
    setSaving(true)
    setError('')
    try {
      const tournament = data.tournaments.find((item) => item.id === tournamentId)
      const matches = data.availableMatches.filter((match) =>
        selected.includes(`${match.date}|${match.team}|${match.slotColumn}`),
      )
      const response = await fetch('/api/educators/tournaments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'addMatches', tournamentId, matches }),
      })
      const result = await response.json() as { error?: string }
      if (!response.ok) throw new Error(result.error ?? 'Impossible d’ajouter ces matchs.')
      setSelectedMatchesByTournament((current) => ({ ...current, [tournamentId]: [] }))
      await load()
      if (!tournament) return
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Impossible d’ajouter ces matchs.')
    } finally {
      setSaving(false)
    }
  }

  const importAgendaTournament = async (eventId: string) => {
    setImportingAgendaId(eventId)
    setAgendaFeedback(null)
    setSaving(true)
    setError('')
    try {
      const response = await fetch('/api/educators/tournaments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'importAgenda', eventId }),
      })
      const result = await response.json() as { error?: string; tournaments?: Array<{ team: 'E1' | 'E2' }> }
      if (!response.ok) throw new Error(result.error ?? 'Impossible d’ajouter le tournoi depuis l’Agenda.')
      await load()
      const count = result.tournaments?.length ?? 1
      setAgendaFeedback({
        eventId,
        kind: 'success',
        message: count === 2
          ? 'Tournoi ajouté au suivi pour les équipes 1 et 2. Tu le retrouveras dans l’historique plus bas.'
          : 'Tournoi ajouté au suivi. Tu le retrouveras dans l’historique plus bas.',
      })
    } catch (importError) {
      const message = importError instanceof Error ? importError.message : 'Impossible d’ajouter le tournoi depuis l’Agenda.'
      setAgendaFeedback({ eventId, kind: 'error', message })
      await load()
    } finally {
      setImportingAgendaId('')
      setSaving(false)
    }
  }

  const removeTournament = async (tournament: TournamentDashboardData['tournaments'][number]) => {
    const team = teamLabel(tournament.team)
    const matchWarning = tournament.matches.length
      ? ` Ses ${tournament.matches.length} association(s) de match seront aussi supprimées; les feuilles de match resteront dans l’onglet Matchs.`
      : ''
    if (!window.confirm(`Supprimer « ${tournament.name} » pour ${team} ?${matchWarning}`)) return

    setSaving(true)
    setError('')
    try {
      const response = await fetch('/api/educators/tournaments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'delete', tournamentId: tournament.id }),
      })
      const result = await response.json() as { error?: string }
      if (!response.ok) throw new Error(result.error ?? 'Impossible de supprimer ce tournoi.')
      await load()
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'Impossible de supprimer ce tournoi.')
    } finally {
      setSaving(false)
    }
  }

  const createableMatches = (data?.availableMatches ?? []).filter((match) =>
    match.team === team && match.date >= startDate && match.date <= endDate,
  )

  return (
    <section className="space-y-5" aria-labelledby="tournaments-title">
      <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#d4af37]/40 bg-gradient-to-r from-[#172554] to-[#1e3a8a] p-4 text-white shadow-sm sm:p-5">
        <div className="flex items-center gap-3">
          <span className="grid size-11 place-items-center rounded-xl bg-amber-300/15 text-amber-300"><Trophy aria-hidden="true" /></span>
          <div>
            <p className="text-[10px] font-black uppercase tracking-[0.18em] text-amber-300">ES Genech · U11</p>
            <h2 id="tournaments-title" className="text-xl font-black">Tournois</h2>
          </div>
        </div>
        <button type="button" onClick={() => void load()} disabled={loading || saving} className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-white/20 bg-white/10 px-3 text-xs font-bold hover:bg-white/15 disabled:opacity-50">
          {loading ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : <RefreshCw aria-hidden="true" className="size-4" />}
          Actualiser
        </button>
      </header>

      <section className="rounded-2xl border border-sky-500/25 bg-sky-500/5 p-4 sm:p-5" aria-labelledby="tournament-how-title">
        <h3 id="tournament-how-title" className="text-sm font-black">Comment suivre un tournoi ?</h3>
        <ol className="mt-2 grid gap-2 text-xs leading-relaxed text-muted-foreground sm:grid-cols-2 lg:grid-cols-4">
          <li><strong className="text-foreground">1. Prépare les rencontres</strong><br />Dans Matchs, renseigne chaque adversaire à la date du tournoi.</li>
          <li><strong className="text-foreground">2. Associe-les ici</strong><br />Coche les rencontres prévues dans la carte du tournoi.</li>
          <li><strong className="text-foreground">3. Prépare l’équipe</strong><br />Choisis titulaires et remplaçants dans la feuille du match.</li>
          <li><strong className="text-foreground">4. Lance le direct</strong><br />Saisis buts, passeurs et changements : le temps de jeu se calcule automatiquement.</li>
        </ol>
        <button type="button" onClick={onOpenMatches} className="mt-3 min-h-10 rounded-lg bg-[#172554] px-4 text-xs font-black text-white hover:bg-blue-900">Ouvrir les matchs à préparer</button>
      </section>

      {agendaFeedback && (
        <div role={agendaFeedback.kind === 'error' ? 'alert' : 'status'} className={`fixed inset-x-3 bottom-[calc(6rem+env(safe-area-inset-bottom))] z-[120] mx-auto flex max-w-xl items-center justify-between gap-3 rounded-xl border p-3 text-sm font-bold shadow-xl ${agendaFeedback.kind === 'error' ? 'border-destructive/30 bg-background text-destructive' : 'border-emerald-500/30 bg-background text-emerald-800 dark:text-emerald-200'}`}>
          <span>{agendaFeedback.message}</span>
          <button type="button" onClick={() => setAgendaFeedback(null)} className="shrink-0 rounded-lg px-2 py-1 text-xs underline">Fermer</button>
        </div>
      )}

      {error && <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm font-semibold text-destructive">{error}</p>}

      {data?.agendaTournaments.length ? (
        <section className="rounded-2xl border border-emerald-500/30 bg-emerald-500/5 p-4 sm:p-5" aria-labelledby="agenda-tournaments-title">
          <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
            <div>
              <p className="text-[10px] font-black uppercase tracking-wide text-emerald-700 dark:text-emerald-300">Déjà planifiés</p>
              <h3 id="agenda-tournaments-title" className="text-base font-black">Tournois présents dans l’Agenda</h3>
            </div>
            <p className="text-xs text-muted-foreground">Ajoute Aniche, Rongy ou un autre tournoi au suivi des matchs.</p>
          </div>
          <ul className="grid gap-2 sm:grid-cols-2">
            {data.agendaTournaments.map((event) => (
              <li key={event.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-3">
                <div>
                  <p className="text-sm font-black">{event.title}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">{event.team === 'both' ? 'Équipes 1 et 2' : event.team === 'E1' ? 'Équipe 1' : 'Équipe 2'} · {event.tournamentFormat === 'football8' ? 'Extérieur · 8 joueurs' : event.tournamentFormat === 'futsal' ? 'Salle · 5 joueurs' : 'Format à préciser'} · {displayDate(event.date)}{event.endDate !== event.date ? ` – ${displayDate(event.endDate)}` : ''}</p>
                </div>
                <button type="button" onClick={() => void importAgendaTournament(event.id)} disabled={saving} className="inline-flex min-h-9 items-center gap-2 rounded-lg bg-emerald-700 px-3 text-xs font-black text-white hover:bg-emerald-800 disabled:opacity-60">
                  {importingAgendaId === event.id && <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />}
                  {importingAgendaId === event.id ? 'Ajout en cours…' : 'Ajouter au suivi'}
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <form onSubmit={(event) => void create(event)} className="rounded-2xl border border-border bg-card p-4 shadow-sm sm:p-5">
        <h3 className="text-base font-black">Créer un tournoi</h3>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="grid gap-1 text-xs font-bold sm:col-span-2">
            Nom du tournoi
            <input required maxLength={100} value={name} onChange={(event) => setName(event.target.value)} placeholder="Ex. Tournoi en salle de Genech" className="h-10 rounded-lg border border-border bg-background px-3 text-sm font-normal" />
          </label>
          <label className="grid gap-1 text-xs font-bold">
            Équipe
            <select value={team} onChange={(event) => setTeam(event.target.value as 'E1' | 'E2')} className="h-10 rounded-lg border border-border bg-background px-3 text-sm font-semibold"><option value="E1">Équipe 1</option><option value="E2">Équipe 2</option></select>
          </label>
          <label className="grid gap-1 text-xs font-bold">
            Terrain
            <select value={surface} onChange={(event) => {
              const next = event.target.value as 'indoor' | 'outdoor'
              setSurface(next)
              setMinutesPerPeriod(next === 'indoor' ? '10' : '25')
            }} className="h-10 rounded-lg border border-border bg-background px-3 text-sm font-semibold"><option value="indoor">Salle · 5 sur le terrain</option><option value="outdoor">Extérieur · 8 sur le terrain</option></select>
          </label>
          <label className="grid gap-1 text-xs font-bold">
            Date de début
            <input required type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} className="h-10 rounded-lg border border-border bg-background px-3 text-sm font-normal" />
          </label>
          <label className="grid gap-1 text-xs font-bold">
            Date de fin
            <input required type="date" min={startDate} value={endDate} onChange={(event) => setEndDate(event.target.value)} className="h-10 rounded-lg border border-border bg-background px-3 text-sm font-normal" />
          </label>
          <label className="grid gap-1 text-xs font-bold">
            Périodes
            <select value={periods} onChange={(event) => setPeriods(Number(event.target.value) as 2 | 3)} className="h-10 rounded-lg border border-border bg-background px-3 text-sm font-semibold"><option value={2}>2 périodes</option><option value={3}>3 périodes</option></select>
          </label>
          <label className="grid gap-1 text-xs font-bold">
            Minutes par période
            <input required type="number" min={1} max={60} value={minutesPerPeriod} onChange={(event) => setMinutesPerPeriod(event.target.value)} className="h-10 rounded-lg border border-border bg-background px-3 text-sm font-normal" />
          </label>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">Les matchs, compositions et statistiques restent liés à leurs feuilles d’origine. Sélectionne les rencontres déjà prévues ou ajoute-les après la création.</p>
        <fieldset className="mt-4 rounded-xl border border-border p-3">
          <legend className="px-1 text-xs font-black">Agenda</legend>
          <label className="flex min-h-9 items-center gap-2 text-xs font-semibold">
            <input type="checkbox" checked={addToAgenda} onChange={(event) => setAddToAgenda(event.target.checked)} className="size-4 accent-[#1e3a8a]" />
            Ajouter aussi le tournoi à l’agenda
          </label>
          {addToAgenda && (
            <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <label className="grid gap-1 text-xs font-bold">Lieu<input required maxLength={160} value={location} onChange={(event) => setLocation(event.target.value)} placeholder="Gymnase ou adresse" className="h-10 rounded-lg border border-border bg-background px-3 text-sm font-normal" /></label>
              <label className="grid gap-1 text-xs font-bold">Rendez-vous<input type="time" required value={meetingTime} onChange={(event) => setMeetingTime(event.target.value)} className="h-10 rounded-lg border border-border bg-background px-3 text-sm font-normal" /></label>
              <label className="grid gap-1 text-xs font-bold">Début<input type="time" required value={startTime} onChange={(event) => setStartTime(event.target.value)} className="h-10 rounded-lg border border-border bg-background px-3 text-sm font-normal" /></label>
              <label className="grid gap-1 text-xs font-bold">Fin<input type="time" required value={endTime} onChange={(event) => setEndTime(event.target.value)} className="h-10 rounded-lg border border-border bg-background px-3 text-sm font-normal" /></label>
            </div>
          )}
          <p className="mt-2 text-[10px] text-muted-foreground">L’événement sera visible dans l’onglet Agenda, avec les dates, le format, le lieu et les horaires saisis ici.</p>
        </fieldset>
        {createableMatches.length > 0 && (
          <fieldset className="mt-4 rounded-xl border border-border p-3">
            <legend className="px-1 text-xs font-black">Matchs du calendrier dans la période</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {createableMatches.map((match) => {
                const key = `${match.date}|${match.team}|${match.slotColumn}`
                return (
                  <label key={key} className="flex min-h-10 items-center gap-2 rounded-lg bg-muted/50 px-3 text-xs">
                    <input type="checkbox" checked={selectedNewMatches.includes(key)} onChange={() => toggleSelection(key, selectedNewMatches, setSelectedNewMatches)} className="size-4 accent-[#1e3a8a]" />
                    <span><strong>{displayDate(match.date)}</strong> · {match.team} · {match.opponent || 'Adversaire'}</span>
                  </label>
                )
              })}
            </div>
          </fieldset>
        )}
        <button type="submit" disabled={saving} className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-lg bg-amber-300 px-4 text-sm font-black text-[#172554] hover:bg-amber-200 disabled:opacity-50">
          {saving ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : <Plus aria-hidden="true" className="size-4" />}
          Créer le tournoi
        </button>
      </form>

      {loading && !data ? (
        <p role="status" className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">Chargement des tournois…</p>
      ) : data?.tournaments.length ? (
        <div className="space-y-4">
          {data.tournaments.map((tournament) => {
            const linkedKeys = new Set(tournament.matches.map((match) => `${match.date}|${match.team}|${match.slotColumn}`))
            const addable = data.availableMatches.filter((match) =>
              match.team === tournament.team && match.date >= tournament.startDate && match.date <= tournament.endDate &&
              !linkedKeys.has(`${match.date}|${match.team}|${match.slotColumn}`),
            )
            return (
              <article key={tournament.id} className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
                <header className="flex flex-wrap items-start justify-between gap-3 border-b border-border bg-muted/30 p-4">
                  <div>
                    <h3 className="text-lg font-black">{tournament.name}</h3>
                    <p className="mt-1 text-xs font-semibold text-muted-foreground">
                      {tournament.team === 'E1' ? 'Équipe 1' : 'Équipe 2'} · {tournament.surface === 'indoor' ? 'Salle · 5 sur le terrain' : 'Extérieur · 8 sur le terrain'} · {tournament.periods} × {tournament.minutesPerPeriod} min · {displayDate(tournament.startDate)}{tournament.endDate !== tournament.startDate ? ` – ${displayDate(tournament.endDate)}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="rounded-full border border-amber-400/40 bg-amber-300/15 px-3 py-1 text-xs font-black text-amber-800 dark:text-amber-200">{tournament.matches.length} match{tournament.matches.length === 1 ? '' : 's'}</span>
                    <button type="button" onClick={() => void removeTournament(tournament)} disabled={saving} aria-label={`Supprimer ${tournament.name} · ${teamLabel(tournament.team)}`} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-destructive/30 px-2.5 text-xs font-bold text-destructive hover:bg-destructive/10 disabled:opacity-50">
                      <Trash2 aria-hidden="true" className="size-3.5" /> Supprimer
                    </button>
                  </div>
                </header>

                <div className="grid gap-4 p-4 xl:grid-cols-[minmax(0,1.3fr)_minmax(280px,0.7fr)]">
                  <div>
                    <h4 className="mb-2 text-sm font-black">Historique des rencontres</h4>
                    {tournament.matches.length === 0 ? (
                      <div className="rounded-lg bg-muted/40 p-3 text-xs text-muted-foreground">
                        <p>Aucune rencontre n’est encore reliée à ce tournoi. Renseigne d’abord les adversaires dans Matchs, puis reviens ici pour les associer.</p>
                        <button type="button" onClick={onOpenMatches} className="mt-2 font-black text-blue-800 underline underline-offset-2 dark:text-blue-300">Aller aux matchs</button>
                      </div>
                    ) : (
                      <ol className="space-y-2">
                        {tournament.matches.map((match) => (
                          <li key={`${match.date}|${match.team}|${match.slotColumn}`} className="rounded-xl border border-border bg-background p-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <p className="text-xs font-black">Match {match.matchNumber} · {displayDate(match.date)} · {match.opponent || 'Adversaire'}</p>
                              <p className="text-xs font-black tabular-nums">{match.goalsFor !== null && match.goalsAgainst !== null ? `${match.goalsFor} – ${match.goalsAgainst}` : 'À jouer'}</p>
                            </div>
                            <div className="mt-2 grid gap-2 sm:grid-cols-2">
                              <p className="rounded-lg bg-sky-500/10 px-2.5 py-2 text-[11px] leading-relaxed"><strong className="text-sky-700 dark:text-sky-300">Titulaires :</strong> {match.starters.length ? match.starters.map((number) => playerName.get(number) ?? `N°${number}`).join(', ') : 'non renseignés'}</p>
                              <p className="rounded-lg bg-amber-500/10 px-2.5 py-2 text-[11px] leading-relaxed"><strong className="text-amber-800 dark:text-amber-200">Remplaçants :</strong> {match.substitutes.length ? match.substitutes.map((number) => playerName.get(number) ?? `N°${number}`).join(', ') : 'aucun enregistré'}</p>
                            </div>
                            <p className="mt-2 text-[10px] text-muted-foreground">{Math.round(match.elapsedSeconds / 60)} min jouées · {match.players.reduce((sum, player) => sum + player.goals, 0)} buts suivis · {match.players.reduce((sum, player) => sum + player.assists, 0)} passes décisives suivies</p>
                          </li>
                        ))}
                      </ol>
                    )}
                    {addable.length > 0 && (
                      <fieldset className="mt-3 rounded-xl border border-border p-3">
                        <legend className="px-1 text-xs font-black">Ajouter des matchs prévus</legend>
                        <p className="mb-2 text-[10px] text-muted-foreground">Sélectionne les feuilles de match déjà créées dans Matchs pour les rattacher à ce tournoi.</p>
                        <div className="grid gap-2 sm:grid-cols-2">
                          {addable.map((match) => {
                            const key = `${match.date}|${match.team}|${match.slotColumn}`
                            const selected = selectedMatchesByTournament[tournament.id] ?? []
                            return <label key={key} className="flex min-h-9 items-center gap-2 rounded-lg bg-muted/50 px-2.5 text-[11px]"><input type="checkbox" checked={selected.includes(key)} onChange={() => toggleSelection(key, selected, (next) => setSelectedMatchesByTournament((current) => ({ ...current, [tournament.id]: next })))} className="size-4 accent-[#1e3a8a]" /><span>{displayDate(match.date)} · {match.opponent || 'Adversaire'}</span></label>
                          })}
                        </div>
                        <button type="button" onClick={() => void addMatches(tournament.id)} disabled={saving || !(selectedMatchesByTournament[tournament.id]?.length)} className="mt-3 min-h-9 rounded-lg bg-[#172554] px-3 text-xs font-black text-white disabled:opacity-40">Associer les matchs sélectionnés</button>
                      </fieldset>
                    )}
                  </div>

                  <div>
                    <h4 className="mb-2 text-sm font-black">Temps de jeu cumulé</h4>
                    {tournament.playerTotals.length === 0 ? (
                      <p className="rounded-lg bg-muted/40 p-3 text-xs text-muted-foreground">Les minutes apparaîtront au fur et à mesure des matchs en direct.</p>
                    ) : (
                      <div className="overflow-hidden rounded-xl border border-border">
                        <div className="grid grid-cols-[minmax(0,1fr)_auto_auto_auto] gap-2 bg-muted/50 px-3 py-2 text-[9px] font-black uppercase text-muted-foreground"><span>Joueur</span><span>Min</span><span>B</span><span>P</span></div>
                        <div className="divide-y divide-border">
                          {tournament.playerTotals.map((player) => {
                            const difference = Math.round(player.minutes - player.targetMinutes)
                            return (
                              <div key={player.number} className="grid grid-cols-[minmax(0,1fr)_auto_auto_auto] items-center gap-2 px-3 py-2 text-xs">
                                <span className="min-w-0 truncate font-bold" title={playerName.get(player.number)}>{playerName.get(player.number) ?? `N°${player.number}`}<small className={`ml-1.5 font-bold ${difference < -1 ? 'text-amber-700 dark:text-amber-300' : difference > 1 ? 'text-sky-700 dark:text-sky-300' : 'text-emerald-700 dark:text-emerald-300'}`}>{difference > 0 ? '+' : ''}{difference}′</small></span>
                                <span className="font-mono font-black tabular-nums">{player.minutes}′<small className="ml-1 text-muted-foreground">/{Math.round(player.targetMinutes)}′</small></span>
                                <span className="w-4 text-center tabular-nums">{player.goals}</span>
                                <span className="w-4 text-center tabular-nums">{player.assists}</span>
                              </div>
                            )
                          })}
                        </div>
                        <p className="border-t border-border bg-muted/30 px-3 py-2 text-[10px] text-muted-foreground">Écart à la cible équitable cumulée · buts et passes enregistrés pendant le direct</p>
                      </div>
                    )}
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      ) : !loading ? (
        <div className="rounded-2xl border border-dashed border-border p-8 text-center">
          <Trophy aria-hidden="true" className="mx-auto size-8 text-amber-500" />
          <p className="mt-2 text-sm font-black">Aucun tournoi enregistré</p>
          <p className="mt-1 text-xs text-muted-foreground">Crée le tournoi, prépare les adversaires dans Matchs, puis associe ces rencontres ici pour activer le suivi en direct.</p>
        </div>
      ) : null}
    </section>
  )
}
