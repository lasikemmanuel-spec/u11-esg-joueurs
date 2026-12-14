'use client'

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import {
  CalendarDays,
  ChevronDown,
  ChevronUp,
  Clock,
  LoaderCircle,
  Map as GoogleMapIcon,
  MapPin,
  Navigation,
  Pencil,
  Plus,
  Radio,
  RefreshCw,
  Trash2,
  Trophy,
  Users,
} from 'lucide-react'
import type { Convocation } from '@/lib/convocations'
import type { PublicPlayer } from '@/lib/players'
import {
  TournamentConvocationDialog,
  TournamentLineupDialog,
  TournamentMatchFormDialog,
} from '@/components/tournament-dialogs'
import type {
  TournamentDashboardData,
  TournamentLiveTarget,
  TournamentMatchProgress,
  TournamentPlayerMatchStat,
} from '@/lib/tournaments-shared'

type TournamentItem = TournamentDashboardData['tournaments'][number]

type Props = {
  players: PublicPlayer[]
  convocations?: Convocation[]
  liveRefreshToken?: number
  onOpenMatches: () => void
  onLaunchLive: (target: TournamentLiveTarget) => void
}

function todayKey() {
  const date = new Date()
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset())
  return date.toISOString().slice(0, 10)
}

function addDays(isoDate: string, days: number) {
  const date = new Date(`${isoDate}T12:00:00`)
  if (Number.isNaN(date.getTime())) return isoDate
  date.setDate(date.getDate() + days)
  return date.toISOString().slice(0, 10)
}

function displayDate(value: string) {
  const parts = value.split('-').map(Number)
  if (parts.length !== 3 || parts.some(Number.isNaN)) return value
  return new Date(parts[0], parts[1] - 1, parts[2], 12).toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

function displayShortDate(value: string) {
  const parts = value.split('-').map(Number)
  if (parts.length !== 3 || parts.some(Number.isNaN)) return value
  return new Date(parts[0], parts[1] - 1, parts[2], 12).toLocaleDateString('fr-FR', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  })
}

function normalizeDate(value: string) {
  const iso = value.trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/)
  if (iso) return `${iso[1]}-${iso[2].padStart(2, '0')}-${iso[3].padStart(2, '0')}`
  const french = value.trim().match(/^(\d{1,2})[/. -](\d{1,2})[/. -](\d{4})$/)
  if (french) return `${french[3]}-${french[2].padStart(2, '0')}-${french[1].padStart(2, '0')}`
  return ''
}

function teamLabel(team: 'E1' | 'E2' | 'both') {
  return team === 'E1' ? 'Équipe 1' : team === 'E2' ? 'Équipe 2' : 'Groupe U11 · E1 + E2'
}

export function TournamentManager({
  players,
  convocations = [],
  liveRefreshToken = 0,
  onOpenMatches,
  onLaunchLive,
}: Props) {
  const [data, setData] = useState<TournamentDashboardData | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  // Form state for create / edit tournament
  const [formOpen, setFormOpen] = useState(false)
  const [editingTournamentId, setEditingTournamentId] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [address, setAddress] = useState('')
  const [city, setCity] = useState('')
  const [surface, setSurface] = useState<'indoor' | 'outdoor'>('indoor')
  const [team, setTeam] = useState<'E1' | 'E2' | 'both'>('E1')
  const [startDate, setStartDate] = useState(todayKey)
  const [endDate, setEndDate] = useState(todayKey)
  const [periods, setPeriods] = useState<1 | 2 | 3>(1)
  const [minutesPerPeriod, setMinutesPerPeriod] = useState('10')
  const [convokedPlayers, setConvokedPlayers] = useState<number[]>([])
  const [finalRanking, setFinalRanking] = useState('')
  const [addToAgenda, setAddToAgenda] = useState(false)
  const [meetingTime, setMeetingTime] = useState('08:30')
  const [startTime, setStartTime] = useState('09:00')
  const [endTime, setEndTime] = useState('17:00')
  const [firstMatchId, setFirstMatchId] = useState('')
  const [firstMatchTime, setFirstMatchTime] = useState('')

  // Dialogs
  const [matchDialogState, setMatchDialogState] = useState<{
    tournament: TournamentItem
    match: TournamentMatchProgress | null
  } | null>(null)
  const [lineupDialogState, setLineupDialogState] = useState<{
    tournament: TournamentItem
    match: TournamentMatchProgress
  } | null>(null)
  const [convocationDialogTournament, setConvocationDialogTournament] = useState<TournamentItem | null>(null)
  const [selectedMatchesByTournament, setSelectedMatchesByTournament] = useState<Record<string, string[]>>({})
  const [openTournamentId, setOpenTournamentId] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const response = await fetch('/api/educators/tournaments', { cache: 'no-store' })
      const result = (await response.json()) as TournamentDashboardData & { error?: string }
      if (!response.ok) throw new Error(result.error ?? 'Impossible de charger les tournois.')
      setData(result)
      if (result.tournaments.length === 0) {
        setFormOpen(true)
      }
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Impossible de charger les tournois.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load, liveRefreshToken])

  const sortedPlayers = useMemo(
    () =>
      [...players].sort(
        (a, b) => a.firstName.localeCompare(b.firstName, 'fr-FR') || a.lastName.localeCompare(b.lastName, 'fr-FR'),
      ),
    [players],
  )

  const playerMap = useMemo(() => new Map(players.map((p) => [p.number, p])), [players])

  const playerName = useCallback(
    (number: number) => {
      const player = playerMap.get(number)
      return player ? `${player.firstName} ${player.lastName}` : `N°${number}`
    },
    [playerMap],
  )

  const shortPlayerName = useCallback(
    (number: number) => {
      const player = playerMap.get(number)
      return player ? `${player.firstName} ${player.lastName[0]}.` : `N°${number}`
    },
    [playerMap],
  )

  const resetForm = () => {
    setEditingTournamentId(null)
    setName('')
    setAddress('')
    setCity('')
    setSurface('indoor')
    setTeam('E1')
    const today = todayKey()
    setStartDate(today)
    setEndDate(today)
    setPeriods(1)
    setMinutesPerPeriod('10')
    setConvokedPlayers([])
    setFinalRanking('')
    setAddToAgenda(false)
    setFirstMatchId('')
    setFirstMatchTime('')
    setFormOpen(false)
  }

  const startCreate = () => {
    setEditingTournamentId(null)
    setName('')
    setAddress('')
    setCity('')
    setSurface('indoor')
    setTeam('E1')
    const today = todayKey()
    setStartDate(today)
    setEndDate(today)
    setPeriods(1)
    setMinutesPerPeriod('10')
    setConvokedPlayers([])
    setFinalRanking('')
    setAddToAgenda(false)
    setMeetingTime('08:30')
    setStartTime('09:00')
    setEndTime('17:00')
    setFirstMatchId('')
    setFirstMatchTime('')
    setFormOpen(true)
  }

  const startEdit = (tournament: TournamentItem) => {
    setEditingTournamentId(tournament.id)
    setName(tournament.name)
    setAddress(tournament.address)
    setCity(tournament.city)
    setSurface(tournament.surface)
    setTeam(tournament.team)
    setStartDate(tournament.startDate)
    setEndDate(tournament.endDate)
    setPeriods(tournament.periods)
    setMinutesPerPeriod(String(tournament.minutesPerPeriod))
    setConvokedPlayers(tournament.convokedPlayers)
    setFinalRanking(tournament.finalRanking)
    setAddToAgenda(false)
    setMeetingTime(tournament.meetingTime ?? '')
    setStartTime(tournament.startTime ?? '')
    setEndTime(tournament.endTime ?? '')
    const firstMatch = [...tournament.matches].sort((a, b) => a.date.localeCompare(b.date) || a.matchNumber - b.matchNumber)[0]
    setFirstMatchId(firstMatch?.id ?? '')
    setFirstMatchTime(firstMatch?.kickoffTime ?? '')
    setFormOpen(true)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const toggleConvokedPlayer = (number: number) => {
    setConvokedPlayers((current) =>
      current.includes(number) ? current.filter((item) => item !== number) : [...current, number],
    )
  }

  const importConvocationsForDate = () => {
    const calledNumbers: number[] = []
    for (const player of convocations) {
      const entry = player.matches.find((match) => {
        const key = normalizeDate(match.date)
        return key >= startDate && key <= endDate && (match.status === 'called' || match.status === 'present') && (!match.team || team === 'both' || match.team.includes(team))
      })
      if (entry) calledNumbers.push(player.number)
    }
    if (calledNumbers.length === 0) {
      setError(`Aucune convocation trouvée dans le calendrier pour ${teamLabel(team)} entre le ${displayDate(startDate)} et le ${displayDate(endDate)}.`)
      return
    }
    setError('')
    setConvokedPlayers((current) => [...new Set([...current, ...calledNumbers])])
  }

  const submitTournament = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const location = [address.trim(), city.trim()].filter(Boolean).join(', ')
    if (!editingTournamentId && addToAgenda && (!city.trim() || (startDate === endDate && endTime <= startTime))) {
      setError(
        !city.trim()
          ? 'Indique la ville du tournoi pour l’ajouter à l’agenda.'
          : 'L’heure de fin doit être après l’heure de début pour un tournoi sur une seule journée.',
      )
      return
    }

    setSaving(true)
    setError('')
    try {
      const payload = {
        action: editingTournamentId ? 'update' : 'create',
        ...(editingTournamentId ? { tournamentId: editingTournamentId } : {}),
        name: name.trim(),
        address: address.trim(),
        city: city.trim(),
        surface,
        team,
        startDate,
        endDate,
        periods,
        minutesPerPeriod: Number(minutesPerPeriod),
        convokedPlayers,
        finalRanking: finalRanking.trim(),
        meetingTime: editingTournamentId || addToAgenda ? meetingTime : '',
        ...(editingTournamentId ? { firstMatchId, firstMatchTime, agendaEventId: data?.tournaments.find((item) => item.id === editingTournamentId)?.agendaEventId ?? '' } : {}),
      }
      const response = await fetch('/api/educators/tournaments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const result = (await response.json()) as { error?: string; tournament?: { id: string } }
      if (!response.ok || !result.tournament) {
        throw new Error(result.error ?? 'Impossible d’enregistrer le tournoi.')
      }

      if (!editingTournamentId && addToAgenda) {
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
              notes: `${periods} période(s) de ${minutesPerPeriod} min · ${surface === 'indoor' ? '5 joueurs sur le terrain' : '8 joueurs sur le terrain'}`,
              status: 'confirmed',
            },
          }),
        })
        const agendaResult = (await agendaResponse.json()) as { error?: string }
        if (!agendaResponse.ok) {
          throw new Error(
            `Tournoi créé, mais l’ajout à l’agenda a échoué : ${agendaResult.error ?? 'vérifie les horaires et le lieu dans l’onglet Agenda.'}`,
          )
        }
      }

      resetForm()
      await load()
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Impossible d’enregistrer le tournoi.')
    } finally {
      setSaving(false)
    }
  }

  const saveTournamentMatch = async (
    tournamentId: string,
    payload: {
      matchId?: string
      team: 'E1' | 'E2'
      date: string
      stage: string
      kickoffTime: string
      opponent: string
      periods: 1 | 2 | 3
      minutesPerPeriod: number
      goalsFor: number | null
      goalsAgainst: number | null
      shootout: { goalsFor: number; goalsAgainst: number } | null
      playedPlayers: number[]
      players: TournamentPlayerMatchStat[]
      editStats?: boolean
    },
  ) => {
    setSaving(true)
    setError('')
    try {
      const isEdit = Boolean(payload.matchId)
      let matchId = payload.matchId
      if (!isEdit) {
        const addResponse = await fetch('/api/educators/tournaments', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'addMatch',
            tournamentId,
            team: payload.team,
            date: payload.date,
            stage: payload.stage,
            kickoffTime: payload.kickoffTime,
            opponent: payload.opponent,
            periods: payload.periods,
            minutesPerPeriod: payload.minutesPerPeriod,
          }),
        })
        const addResult = (await addResponse.json()) as { error?: string; match?: { id: string } }
        if (!addResponse.ok || !addResult.match) {
          throw new Error(addResult.error ?? 'Impossible d’ajouter le match.')
        }
        matchId = addResult.match.id
      }

      if (isEdit || (payload.goalsFor !== null && payload.goalsAgainst !== null)) {
        const updateResponse = await fetch('/api/educators/tournaments', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'updateMatch',
            tournamentId,
            matchId,
            date: payload.date,
            stage: payload.stage,
            kickoffTime: payload.kickoffTime,
            opponent: payload.opponent,
            periods: payload.periods,
            minutesPerPeriod: payload.minutesPerPeriod,
            goalsFor: payload.goalsFor,
            goalsAgainst: payload.goalsAgainst,
            shootout: payload.shootout,
            playedPlayers: payload.playedPlayers,
            players: payload.players,
            editStats: payload.editStats,
          }),
        })
        const updateResult = (await updateResponse.json()) as { error?: string }
        if (!updateResponse.ok) {
          throw new Error(updateResult.error ?? 'Impossible d’enregistrer le résultat du match.')
        }
      }

      setMatchDialogState(null)
      await load()
    } finally {
      setSaving(false)
    }
  }

  const saveTournamentConvocations = async (numbers: number[]) => {
    if (!convocationDialogTournament) return
    setSaving(true)
    setError('')
    try {
      const response = await fetch('/api/educators/tournaments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'updateConvocations',
          tournamentId: convocationDialogTournament.id,
          convokedPlayers: numbers,
        }),
      })
      const result = await response.json() as { error?: string }
      if (!response.ok) throw new Error(result.error ?? 'Impossible d’enregistrer la sélection.')
      setConvocationDialogTournament(null)
      await load()
    } catch (saveError) {
      throw new Error(saveError instanceof Error ? saveError.message : 'Impossible d’enregistrer la sélection.')
    } finally {
      setSaving(false)
    }
  }

  const removeMatch = async (tournament: TournamentItem, match: TournamentMatchProgress) => {
    if (!window.confirm(`Supprimer le match ${match.matchNumber} (${match.stage || 'Match'} vs ${match.opponent || 'adversaire'}) ?`)) {
      return
    }
    setSaving(true)
    setError('')
    try {
      const response = await fetch('/api/educators/tournaments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'deleteMatch', tournamentId: tournament.id, matchId: match.id }),
      })
      const result = (await response.json()) as { error?: string }
      if (!response.ok) throw new Error(result.error ?? 'Impossible de supprimer le match.')
      await load()
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'Impossible de supprimer le match.')
    } finally {
      setSaving(false)
    }
  }

  const openLiveForMatch = (tournament: TournamentItem, match: TournamentMatchProgress) => {
    if (match.isLiveInProgress || match.isLiveAwaitingValidation) {
      onLaunchLive({
        tournamentId: tournament.id,
        matchId: match.id,
        tournamentName: tournament.name,
        stage: match.stage,
        location: tournament.location,
        surface: tournament.surface,
        playersOnPitch: tournament.playersOnPitch,
        periods: match.periods,
        minutesPerPeriod: match.minutesPerPeriod,
        matchNumber: match.matchNumber,
        date: match.date,
        team: match.team,
        opponent: match.opponent,
        kickoffTime: match.kickoffTime,
        starters: match.starters,
        substitutes: match.substitutes,
      })
      return
    }
    setLineupDialogState({ tournament, match })
  }

  const confirmLineupAndLaunchLive = async (
    tournament: TournamentItem,
    match: TournamentMatchProgress,
    starters: number[],
    substitutes: number[],
  ) => {
    setSaving(true)
    try {
      const response = await fetch('/api/educators/tournaments/live', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'setLineup',
          tournamentId: tournament.id,
          matchId: match.id,
          starters,
          substitutes,
        }),
      })
      const result = (await response.json()) as { error?: string }
      if (!response.ok) throw new Error(result.error ?? 'Impossible d’enregistrer la composition.')
      setLineupDialogState(null)
      onLaunchLive({
        tournamentId: tournament.id,
        matchId: match.id,
        tournamentName: tournament.name,
        stage: match.stage,
        location: tournament.location,
        surface: tournament.surface,
        playersOnPitch: tournament.playersOnPitch,
        periods: match.periods,
        minutesPerPeriod: match.minutesPerPeriod,
        matchNumber: match.matchNumber,
        date: match.date,
        team: match.team,
        opponent: match.opponent,
        kickoffTime: match.kickoffTime,
        starters,
        substitutes,
      })
    } finally {
      setSaving(false)
    }
  }

  const removeTournament = async (tournament: TournamentItem) => {
    const teamName = teamLabel(tournament.team)
    const matchWarning = tournament.matches.length
      ? ` Ses ${tournament.matches.length} match(s) enregistré(s) dans ce tournoi seront aussi supprimés.`
      : ''
    if (!window.confirm(`Supprimer « ${tournament.name} » pour ${teamName} ?${matchWarning}`)) return

    setSaving(true)
    setError('')
    try {
      const response = await fetch('/api/educators/tournaments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'delete', tournamentId: tournament.id }),
      })
      const result = (await response.json()) as { error?: string }
      if (!response.ok) throw new Error(result.error ?? 'Impossible de supprimer ce tournoi.')
      if (editingTournamentId === tournament.id) resetForm()
      await load()
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'Impossible de supprimer ce tournoi.')
    } finally {
      setSaving(false)
    }
  }

  const addLegacyMatches = async (tournamentId: string) => {
    const selected = selectedMatchesByTournament[tournamentId] ?? []
    if (!selected.length || !data) return
    setSaving(true)
    setError('')
    try {
      const matches = data.availableMatches.filter((match) =>
        selected.includes(`${match.date}|${match.team}|${match.slotColumn}`),
      )
      const response = await fetch('/api/educators/tournaments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'addMatches', tournamentId, matches }),
      })
      const result = (await response.json()) as { error?: string }
      if (!response.ok) throw new Error(result.error ?? 'Impossible d’ajouter ces matchs.')
      setSelectedMatchesByTournament((current) => ({ ...current, [tournamentId]: [] }))
      await load()
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Impossible d’ajouter ces matchs.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="space-y-5" aria-labelledby="tournaments-title">
      <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#d4af37]/40 bg-gradient-to-r from-[#172554] to-[#1e3a8a] p-4 text-white shadow-sm sm:p-5">
        <div className="flex items-center gap-3">
          <span className="grid size-11 place-items-center rounded-xl bg-amber-300/15 text-amber-300">
            <Trophy aria-hidden="true" />
          </span>
          <div>
            <p className="text-[10px] font-black uppercase tracking-[0.18em] text-amber-300">ES Genech · U11</p>
            <h2 id="tournaments-title" className="text-xl font-black">Tournois</h2>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => (formOpen && !editingTournamentId ? setFormOpen(false) : startCreate())}
            disabled={saving}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-amber-300 px-3 text-xs font-black text-[#172554] hover:bg-amber-200 disabled:opacity-50"
          >
            {formOpen && !editingTournamentId ? <ChevronUp aria-hidden="true" className="size-4" /> : <Plus aria-hidden="true" className="size-4" />}
            {formOpen && !editingTournamentId ? 'Fermer le formulaire' : 'Nouveau tournoi'}
          </button>
          <button
            type="button"
            onClick={() => void load()}
            disabled={loading || saving}
            className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-white/20 bg-white/10 px-3 text-xs font-bold hover:bg-white/15 disabled:opacity-50"
          >
            {loading ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : <RefreshCw aria-hidden="true" className="size-4" />}
            Actualiser
          </button>
        </div>
      </header>

      {error && (
        <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm font-semibold text-destructive">
          {error}
        </p>
      )}

      {formOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="tournament-form-title"
          onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) resetForm() }}
          className="fixed inset-0 z-[100] flex items-end justify-center bg-[#07102a]/75 p-2 backdrop-blur-sm sm:items-center sm:p-4"
        >
        <form onSubmit={(event) => void submitTournament(event)} className="max-h-[92dvh] w-full max-w-4xl min-w-0 overflow-y-auto rounded-3xl border border-border bg-card p-4 shadow-2xl sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 id="tournament-form-title" className="text-base font-black">
              {editingTournamentId ? 'Modifier le tournoi' : 'Créer un tournoi'}
            </h3>
            <button
              type="button"
              onClick={resetForm}
              className="text-xs font-bold text-muted-foreground underline hover:text-foreground"
            >
              Annuler
            </button>
          </div>
          {error && <p role="alert" className="mt-3 rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm font-semibold text-destructive">{error}</p>}

          <div className="mt-3 grid min-w-0 gap-3 sm:grid-cols-2">
            <label className="grid min-w-0 gap-1 text-xs font-bold sm:col-span-2">
              Nom du tournoi
              <input
                required
                maxLength={100}
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Ex. Tournoi de Genech"
                className="h-10 w-full min-w-0 rounded-lg border border-border bg-background px-3 text-sm font-normal"
              />
            </label>
            <label className="grid min-w-0 gap-1 text-xs font-bold sm:col-span-2">
              Adresse <span className="font-normal text-muted-foreground">(facultative)</span>
              <input
                maxLength={140}
                value={address}
                onChange={(event) => setAddress(event.target.value)}
                placeholder="N° et rue, complexe sportif…"
                className="h-10 w-full min-w-0 rounded-lg border border-border bg-background px-3 text-sm font-normal"
              />
            </label>
            <label className="grid min-w-0 gap-1 text-xs font-bold sm:col-span-2">
              Ville
              <input
                required
                maxLength={80}
                value={city}
                onChange={(event) => setCity(event.target.value)}
                placeholder="Ex. Genech"
                className="h-10 w-full min-w-0 rounded-lg border border-border bg-background px-3 text-sm font-normal"
              />
            </label>

            <label className="grid gap-1 text-xs font-bold">
              Nombre d’équipes dans le tournoi
              <select
                value={team === 'both' ? '2' : '1'}
                onChange={(event) => {
                  if (event.target.value === '2') setTeam('both')
                  else setTeam((current) => current === 'E2' ? 'E2' : 'E1')
                }}
                className="h-10 w-full min-w-0 rounded-lg border border-border bg-background px-3 text-sm font-semibold"
              >
                <option value="1">1 équipe</option>
                <option value="2">2 équipes</option>
              </select>
            </label>
            {team === 'both' && (
              <p className="flex min-h-10 items-center rounded-lg border border-sky-500/25 bg-sky-500/10 px-3 text-sm font-bold text-sky-900 dark:text-sky-100">
                Équipes : Équipe 1 + Équipe 2
              </p>
            )}
            <label className="grid gap-1 text-xs font-bold">
              Terrain
              <select
                value={surface}
                onChange={(event) => {
                  const next = event.target.value as 'indoor' | 'outdoor'
                  setSurface(next)
                  if (!editingTournamentId) {
                    setPeriods(next === 'indoor' ? 1 : 2)
                    setMinutesPerPeriod(next === 'indoor' ? '10' : '15')
                  }
                }}
                className="h-10 w-full min-w-0 rounded-lg border border-border bg-background px-3 text-sm font-semibold"
              >
                <option value="indoor">Salle · 5 sur le terrain</option>
                <option value="outdoor">Extérieur · 8 sur le terrain</option>
              </select>
            </label>

            <div className="grid min-w-0 gap-1 text-xs font-bold">
              <span>Date de début</span>
              <input
                required
                type="date"
                value={startDate}
                onChange={(event) => {
                  const nextStart = event.target.value
                  setStartDate(nextStart)
                  if (endDate < nextStart) setEndDate(nextStart)
                }}
                className="h-10 w-full min-w-0 rounded-lg border border-border bg-background px-3 text-sm font-normal"
              />
            </div>
            <div className="grid min-w-0 gap-1 text-xs font-bold">
              <div className="flex items-center justify-between">
                <span>Date de fin</span>
                <span className="flex gap-1">
                  <button
                    type="button"
                    onClick={() => setEndDate(startDate)}
                    className={`rounded px-1.5 py-0.5 text-[10px] font-black ${
                      endDate === startDate ? 'bg-[#172554] text-amber-300' : 'bg-muted text-muted-foreground'
                    }`}
                  >
                    1 jour
                  </button>
                  <button
                    type="button"
                    onClick={() => setEndDate(addDays(startDate, 1))}
                    className={`rounded px-1.5 py-0.5 text-[10px] font-black ${
                      endDate === addDays(startDate, 1) ? 'bg-[#172554] text-amber-300' : 'bg-muted text-muted-foreground'
                    }`}
                  >
                    2 jours
                  </button>
                </span>
              </div>
              <input
                required
                type="date"
                min={startDate}
                value={endDate}
                onChange={(event) => setEndDate(event.target.value)}
                className="h-10 w-full min-w-0 rounded-lg border border-border bg-background px-3 text-sm font-normal"
              />
            </div>

            <label className="grid min-w-0 gap-1 text-xs font-bold">
              Durée par défaut · Périodes
              <select
                value={periods}
                onChange={(event) => setPeriods(Number(event.target.value) as 1 | 2 | 3)}
                className="h-10 w-full min-w-0 rounded-lg border border-border bg-background px-3 text-sm font-semibold"
              >
                <option value={1}>1 période (ex. 1 × 10 min)</option>
                <option value={2}>2 périodes</option>
                <option value={3}>3 périodes</option>
              </select>
            </label>
            <label className="grid min-w-0 gap-1 text-xs font-bold">
              Minutes par période (défaut)
              <input
                required
                type="number"
                min={1}
                max={60}
                value={minutesPerPeriod}
                onChange={(event) => setMinutesPerPeriod(event.target.value)}
                className="h-10 w-full min-w-0 rounded-lg border border-border bg-background px-3 text-sm font-normal"
              />
            </label>
            <label className="grid min-w-0 gap-1 text-xs font-bold sm:col-span-2">
              Classement final (optionnel)
              <input
                maxLength={80}
                value={finalRanking}
                onChange={(event) => setFinalRanking(event.target.value)}
                placeholder="Ex. Vainqueur, Finaliste, 3e / 16…"
                className="h-10 w-full min-w-0 rounded-lg border border-border bg-background px-3 text-sm font-normal"
              />
            </label>
          </div>
          <p className="mt-2 text-[11px] text-muted-foreground">Durée modifiable pour chaque match.</p>

          {!editingTournamentId && <fieldset className="mt-4 rounded-xl border border-border p-3">
            <legend className="px-1 text-xs font-black">
              Joueurs convoqués pour ce tournoi ({convokedPlayers.length})
            </legend>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-2">
                {convocations.length > 0 && (
                  <button
                    type="button"
                    onClick={importConvocationsForDate}
                    className="rounded-lg border border-sky-600/30 bg-sky-500/10 px-2.5 py-1 text-[11px] font-bold text-sky-800 hover:bg-sky-500/20 dark:text-sky-200"
                  >
                    Importer convoqués du calendrier
                  </button>
                )}
                {convokedPlayers.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setConvokedPlayers([])}
                    className="text-[11px] font-bold text-muted-foreground underline hover:text-foreground"
                  >
                    Tout décocher
                  </button>
                )}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 md:grid-cols-4">
              {sortedPlayers.map((player) => {
                const selected = convokedPlayers.includes(player.number)
                return (
                  <button
                    key={player.number}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => toggleConvokedPlayer(player.number)}
                    className={`flex min-h-9 items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-left text-xs font-bold transition ${
                      selected
                        ? 'border-[#172554] bg-[#172554] text-amber-300 dark:border-amber-300 dark:bg-amber-300 dark:text-[#172554]'
                        : 'border-border bg-background text-foreground hover:bg-muted'
                    }`}
                  >
                    <span className="truncate">{player.firstName} {player.lastName[0]}.</span>
                    <span className="text-[10px] opacity-70">{player.position || ''}</span>
                  </button>
                )
              })}
            </div>
          </fieldset>}

          {!editingTournamentId && (
            <fieldset className="mt-4 rounded-xl border border-border p-3">
              <legend className="px-1 text-xs font-black">Agenda</legend>
              <label className="flex min-h-9 items-center gap-2 text-xs font-semibold">
                <input
                  type="checkbox"
                  checked={addToAgenda}
                  onChange={(event) => setAddToAgenda(event.target.checked)}
                  className="size-4 accent-[#1e3a8a]"
                />
                Ajouter aussi le tournoi à l’onglet Agenda
              </label>
              {addToAgenda && (
                <div className="mt-3 grid gap-3 sm:grid-cols-3">
                  <label className="grid gap-1 text-xs font-bold">
                    Rendez-vous
                    <input type="time" required value={meetingTime} onChange={(event) => setMeetingTime(event.target.value)} className="h-10 rounded-lg border border-border bg-background px-3 text-sm font-normal" />
                  </label>
                  <label className="grid gap-1 text-xs font-bold">
                    Début
                    <input type="time" required value={startTime} onChange={(event) => setStartTime(event.target.value)} className="h-10 rounded-lg border border-border bg-background px-3 text-sm font-normal" />
                  </label>
                  <label className="grid gap-1 text-xs font-bold">
                    Fin
                    <input type="time" required value={endTime} onChange={(event) => setEndTime(event.target.value)} className="h-10 rounded-lg border border-border bg-background px-3 text-sm font-normal" />
                  </label>
                </div>
              )}
            </fieldset>
          )}

          {editingTournamentId && (
            <fieldset className="mt-4 rounded-xl border border-border p-3">
              <legend className="px-1 text-xs font-black">Horaires</legend>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="grid gap-1 text-xs font-bold">
                  Heure de rendez-vous
                  <input type="time" value={meetingTime} onChange={(event) => setMeetingTime(event.target.value)} className="h-10 rounded-lg border border-border bg-background px-3 text-sm font-normal" />
                </label>
                {firstMatchId ? (
                  <label className="grid gap-1 text-xs font-bold">
                    Heure du 1er match
                    <input type="time" value={firstMatchTime} onChange={(event) => setFirstMatchTime(event.target.value)} className="h-10 rounded-lg border border-border bg-background px-3 text-sm font-normal" />
                  </label>
                ) : <p className="self-center text-xs text-muted-foreground">Ajoute un match pour renseigner son heure.</p>}
              </div>
            </fieldset>
          )}

          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-amber-300 px-4 text-sm font-black text-[#172554] hover:bg-amber-200 disabled:opacity-50"
            >
              {saving ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : <Plus aria-hidden="true" className="size-4" />}
              {editingTournamentId ? 'Enregistrer les modifications' : 'Créer le tournoi'}
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={resetForm}
              className="min-h-10 rounded-lg border border-border px-4 text-xs font-bold hover:bg-muted disabled:opacity-50"
            >
              Annuler
            </button>
          </div>
        </form>
        </div>
      )}

      {loading && !data ? (
        <p role="status" className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
          Chargement des tournois…
        </p>
      ) : data?.tournaments.length ? (
        <div className="space-y-4">
          {[...data.tournaments]
            .sort((a, b) => {
              const today = todayKey()
              const aUpcoming = a.endDate >= today
              const bUpcoming = b.endDate >= today
              if (aUpcoming !== bUpcoming) return aUpcoming ? -1 : 1
              return aUpcoming
                ? a.startDate.localeCompare(b.startDate)
                : b.endDate.localeCompare(a.endDate)
            })
            .map((tournament, tournamentIndex) => {
            const isOpen = openTournamentId === tournament.id
            const accentClasses = [
              'border-l-sky-400 bg-sky-500/[0.04]',
              'border-l-emerald-400 bg-emerald-500/[0.04]',
              'border-l-violet-400 bg-violet-500/[0.04]',
              'border-l-amber-400 bg-amber-500/[0.04]',
            ][tournamentIndex % 4]
            const linkedKeys = new Set(
              tournament.matches.filter((m) => m.slotColumn >= 2).map((match) => `${match.date}|${match.team}|${match.slotColumn}`),
            )
            const addableLegacy = data.availableMatches.filter(
              (match) =>
                (tournament.team === 'both' || match.team === tournament.team) &&
                match.date >= tournament.startDate &&
                match.date <= tournament.endDate &&
                !linkedKeys.has(`${match.date}|${match.team}|${match.slotColumn}`),
            )

            const wins = tournament.matches.filter((m) => m.resultLabel.startsWith('Victoire')).length
            const draws = tournament.matches.filter((m) => m.resultLabel === 'Nul').length
            const losses = tournament.matches.filter((m) => m.resultLabel.startsWith('Défaite')).length
            const totalFor = tournament.matches.reduce((sum, m) => sum + (m.goalsFor ?? 0), 0)
            const totalAgainst = tournament.matches.reduce((sum, m) => sum + (m.goalsAgainst ?? 0), 0)
            const hasPlayedMatch = tournament.matches.some((m) => m.goalsFor !== null)

            return (
              <article key={tournament.id} className={`overflow-hidden rounded-2xl border border-border border-l-4 bg-card shadow-sm transition-shadow hover:shadow-md ${accentClasses}`}>
                <header className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-lg font-black">{tournament.name}</h3>
                      {tournament.finalRanking && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-300 px-2.5 py-0.5 text-xs font-black text-[#172554]">
                          <Trophy aria-hidden="true" className="size-3" />
                          {tournament.finalRanking}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold text-muted-foreground">
                      <span className="font-black text-foreground">{teamLabel(tournament.team)}</span>
                      <span>{tournament.surface === 'indoor' ? 'Salle · 5 sur le terrain' : 'Extérieur · 8 sur le terrain'}</span>
                      <span className="inline-flex items-center gap-1">
                        <CalendarDays aria-hidden="true" className="size-3.5" />
                        {displayDate(tournament.startDate)}
                        {tournament.endDate !== tournament.startDate ? ` – ${displayDate(tournament.endDate)}` : ''}
                      </span>
                      {tournament.location && (() => {
                        const query = encodeURIComponent(tournament.location).replace(/%20/g, '+')
                        return (
                          <span className="inline-flex min-w-0 flex-wrap items-center gap-1.5 text-foreground">
                            <MapPin aria-hidden="true" className="size-3.5 shrink-0 text-amber-600 dark:text-amber-300" />
                            <span className="break-words">{tournament.location}</span>
                            <span className="ml-1 inline-flex shrink-0 items-center gap-1">
                              <a
                                href={`https://maps.google.com/?q=${query}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                aria-label={`Ouvrir ${tournament.location} dans Google Maps`}
                                title="Google Maps"
                                className="grid size-8 place-items-center rounded-lg bg-[#4285F4] text-white shadow-sm transition hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#172554]"
                              >
                                <GoogleMapIcon aria-hidden="true" className="size-4" />
                              </a>
                              <a
                                href={`https://waze.com/ul?q=${query}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                aria-label={`Ouvrir ${tournament.location} dans Waze`}
                                title="Waze"
                                className="grid size-8 place-items-center rounded-lg bg-[#33CCFF] text-[#10213f] shadow-sm transition hover:brightness-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#172554]"
                              >
                                <Navigation aria-hidden="true" className="size-4" />
                              </a>
                              <a
                                href={`https://maps.apple.com/?q=${query}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                aria-label={`Ouvrir ${tournament.location} dans Plans`}
                                title="Plans"
                                className="grid size-8 place-items-center rounded-lg bg-[#172554] text-white shadow-sm transition hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d4af37]"
                              >
                                <MapPin aria-hidden="true" className="size-4" />
                              </a>
                            </span>
                          </span>
                        )
                      })()}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-semibold text-muted-foreground">
                      <span>{tournament.matches.length} match{tournament.matches.length === 1 ? '' : 's'}</span>
                      <span>{tournament.convokedPlayers.length} joueur{tournament.convokedPlayers.length === 1 ? '' : 's'} convoqué{tournament.convokedPlayers.length === 1 ? '' : 's'}</span>
                      {hasPlayedMatch && <span className="font-bold text-foreground">Bilan {wins}V · {draws}N · {losses}D</span>}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => setOpenTournamentId(isOpen ? null : tournament.id)}
                      className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-[#172554] px-3 text-xs font-black text-amber-300 hover:bg-blue-900"
                    >
                      {isOpen ? 'Fermer' : 'Gérer'}
                      {isOpen ? <ChevronUp aria-hidden="true" className="size-4" /> : <ChevronDown aria-hidden="true" className="size-4" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => startEdit(tournament)}
                      disabled={saving}
                      className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-border bg-background px-2.5 text-xs font-bold hover:bg-muted disabled:opacity-50"
                    >
                      <Pencil aria-hidden="true" className="size-3.5" />
                      Modifier
                    </button>
                    <button
                      type="button"
                      onClick={() => void removeTournament(tournament)}
                      disabled={saving}
                      aria-label={`Supprimer ${tournament.name} · ${teamLabel(tournament.team)}`}
                      className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-destructive/30 px-2.5 text-xs font-bold text-destructive hover:bg-destructive/10 disabled:opacity-50"
                    >
                      <Trash2 aria-hidden="true" className="size-3.5" />
                      Supprimer
                    </button>
                  </div>
                </header>

                {isOpen && <div className="border-t border-border">
                <div className="border-b border-border bg-muted/15 px-4 py-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="inline-flex items-center gap-1.5 text-xs font-black">
                      <Users aria-hidden="true" className="size-3.5 text-sky-600 dark:text-sky-300" />
                      Joueurs convoqués ({tournament.convokedPlayers.length})
                    </p>
                    <button
                      type="button"
                      onClick={() => setConvocationDialogTournament(tournament)}
                      className="text-[11px] font-bold text-blue-700 underline dark:text-blue-300"
                    >
                      {tournament.convokedPlayers.length > 0 ? 'Modifier' : 'Choisir les joueurs'}
                    </button>
                  </div>
                  {tournament.convokedPlayers.length > 0 ? (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {tournament.convokedPlayers.map((number) => (
                        <span
                          key={number}
                          className="rounded-full border border-border bg-background px-2.5 py-0.5 text-[11px] font-bold"
                        >
                          {playerName(number)}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="mt-1 text-xs text-muted-foreground">Aucun joueur sélectionné.</p>
                  )}
                </div>

                <div className="grid gap-4 p-4 xl:grid-cols-[minmax(0,1.35fr)_minmax(280px,0.65fr)]">
                  <div>
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <h4 className="text-sm font-black">Matchs du tournoi</h4>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => setMatchDialogState({ tournament, match: null })}
                        className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-[#172554] px-3 text-xs font-black text-amber-300 hover:bg-blue-900 disabled:opacity-50"
                      >
                        <Plus aria-hidden="true" className="size-4" />
                        Ajouter un match
                      </button>
                    </div>

                    {tournament.matches.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-border bg-muted/20 p-4 text-center text-xs text-muted-foreground">
                        <p>Ajoute un match pour renseigner l’adversaire et la durée.</p>
                      </div>
                    ) : (
                      <ol className="space-y-2.5">
                        {tournament.matches.map((match) => {
                          const scorers = match.players.filter((p) => p.goals > 0)
                          const assisters = match.players.filter((p) => p.assists > 0)
                          const isStandalone = match.slotColumn === 0
                          const scoreDisplay =
                            match.goalsFor !== null && match.goalsAgainst !== null
                              ? `${match.goalsFor} – ${match.goalsAgainst}${match.shootout ? ` (TAB ${match.shootout.goalsFor}–${match.shootout.goalsAgainst})` : ''}`
                              : match.isLiveInProgress
                                ? 'En direct'
                                : 'À jouer'

                          return (
                            <li key={match.id} className="rounded-xl border border-border bg-background p-3">
                              <div className="flex flex-wrap items-start justify-between gap-2">
                                <div className="space-y-1">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="rounded-md bg-[#172554]/10 px-2 py-0.5 text-[10px] font-black uppercase text-[#172554] dark:bg-sky-400/15 dark:text-sky-200">
                                      {match.stage || `Match ${match.matchNumber}`}
                                    </span>
                                    {tournament.team === 'both' && (
                                      <span className="rounded-md bg-sky-500/10 px-2 py-0.5 text-[10px] font-black text-sky-800 dark:text-sky-200">
                                        {teamLabel(match.team)}
                                      </span>
                                    )}
                                    <span className="text-[11px] font-semibold text-muted-foreground">
                                      Match {match.matchNumber} · {displayShortDate(match.date)}
                                      {match.kickoffTime ? ` · ${match.kickoffTime}` : ''}
                                    </span>
                                    <span className="inline-flex items-center gap-1 rounded-md bg-muted px-2 py-0.5 text-[10px] font-bold text-muted-foreground">
                                      <Clock aria-hidden="true" className="size-3" />
                                      {match.periods} × {match.minutesPerPeriod} min
                                    </span>
                                  </div>
                                  <p className="text-sm font-black">
                                    ESG vs {match.opponent || 'Adversaire'}
                                  </p>
                                </div>

                                <div className="text-right">
                                  <span
                                    className={`inline-block rounded-lg px-2.5 py-1 text-sm font-black tabular-nums ${
                                      match.isLiveInProgress
                                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                        : match.resultLabel.startsWith('Victoire')
                                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                          : match.resultLabel.startsWith('Défaite')
                                            ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                                            : match.resultLabel === 'Nul'
                                              ? 'bg-amber-400/20 text-amber-800 dark:text-amber-200'
                                              : 'bg-muted text-muted-foreground'
                                    }`}
                                  >
                                    {scoreDisplay}
                                  </span>
                                  {match.mode === 'live' && !match.isLiveInProgress && (
                                    <p className="mt-0.5 text-[10px] font-bold text-sky-700 dark:text-sky-300">
                                      Validé en direct ({Math.round(match.elapsedSeconds / 60)}′)
                                    </p>
                                  )}
                                </div>
                              </div>

                              {(scorers.length > 0 || assisters.length > 0) && (
                                <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
                                  {scorers.length > 0 && (
                                    <span>
                                      <strong className="text-foreground">Buts :</strong>{' '}
                                      {scorers.map((p) => `${shortPlayerName(p.number)}${p.goals > 1 ? ` ×${p.goals}` : ''}`).join(', ')}
                                    </span>
                                  )}
                                  {assisters.length > 0 && (
                                    <span>
                                      <strong className="text-foreground">Passes :</strong>{' '}
                                      {assisters.map((p) => `${shortPlayerName(p.number)}${p.assists > 1 ? ` ×${p.assists}` : ''}`).join(', ')}
                                    </span>
                                  )}
                                </div>
                              )}

                              {(match.starters.length > 0 || match.substitutes.length > 0) && (
                                <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
                                  <p className="rounded-lg bg-sky-500/10 px-2.5 py-1.5 text-[11px] leading-relaxed">
                                    <strong className="text-sky-700 dark:text-sky-300">Titulaires :</strong>{' '}
                                    {match.starters.length ? match.starters.map(shortPlayerName).join(', ') : 'non renseignés'}
                                  </p>
                                  <p className="rounded-lg bg-amber-500/10 px-2.5 py-1.5 text-[11px] leading-relaxed">
                                    <strong className="text-amber-800 dark:text-amber-200">Remplaçants :</strong>{' '}
                                    {match.substitutes.length ? match.substitutes.map(shortPlayerName).join(', ') : 'aucun'}
                                  </p>
                                </div>
                              )}

                              {isStandalone && (
                                <div className="mt-2.5 flex flex-wrap items-center gap-2 border-t border-border/60 pt-2.5">
                                  {!(match.mode === 'live' && !match.isLiveInProgress && !match.isLiveAwaitingValidation) && (
                                    <button
                                      type="button"
                                      disabled={saving}
                                      onClick={() => openLiveForMatch(tournament, match)}
                                      className={`inline-flex min-h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-black transition disabled:opacity-50 ${
                                        match.isLiveAwaitingValidation
                                          ? 'bg-amber-300 text-[#172554]'
                                          : match.isLiveInProgress
                                            ? 'bg-emerald-500 text-emerald-950'
                                            : 'border border-emerald-600/35 bg-emerald-500/10 text-emerald-800 hover:bg-emerald-500/20 dark:text-emerald-200'
                                      }`}
                                    >
                                      <Radio aria-hidden="true" className="size-3.5" />
                                      {match.isLiveAwaitingValidation
                                        ? 'Valider le direct'
                                        : match.isLiveInProgress
                                          ? 'Reprendre le direct'
                                          : 'Mode Direct'}
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    disabled={saving}
                                    onClick={() => setMatchDialogState({ tournament, match })}
                                    className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-border bg-muted/50 px-3 text-xs font-bold hover:bg-muted disabled:opacity-50"
                                  >
                                    <Pencil aria-hidden="true" className="size-3.5" />
                                    Résultat / Modifier
                                  </button>
                                  <button
                                    type="button"
                                    disabled={saving}
                                    onClick={() => void removeMatch(tournament, match)}
                                    aria-label={`Supprimer le match ${match.matchNumber}`}
                                    className="ml-auto inline-flex min-h-8 items-center gap-1 rounded-lg px-2 text-xs font-bold text-destructive hover:bg-destructive/10 disabled:opacity-50"
                                  >
                                    <Trash2 aria-hidden="true" className="size-3.5" />
                                  </button>
                                </div>
                              )}
                            </li>
                          )
                        })}
                      </ol>
                    )}

                    {addableLegacy.length > 0 && (
                      <details className="mt-3 rounded-xl border border-border p-3 text-xs">
                        <summary className="cursor-pointer font-bold text-muted-foreground">
                          Rattacher un match du calendrier Matchs ({addableLegacy.length})
                        </summary>
                        <div className="mt-2 grid gap-2 sm:grid-cols-2">
                          {addableLegacy.map((match) => {
                            const key = `${match.date}|${match.team}|${match.slotColumn}`
                            const selected = selectedMatchesByTournament[tournament.id] ?? []
                            return (
                              <label key={key} className="flex min-h-9 items-center gap-2 rounded-lg bg-muted/50 px-2.5 text-[11px]">
                                <input
                                  type="checkbox"
                                  checked={selected.includes(key)}
                                  onChange={() => {
                                    const next = selected.includes(key)
                                      ? selected.filter((item) => item !== key)
                                      : [...selected, key]
                                    setSelectedMatchesByTournament((current) => ({ ...current, [tournament.id]: next }))
                                  }}
                                  className="size-4 accent-[#1e3a8a]"
                                />
                                <span>{displayDate(match.date)} · {match.opponent || 'Adversaire'}</span>
                              </label>
                            )
                          })}
                        </div>
                        <div className="mt-2 flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => void addLegacyMatches(tournament.id)}
                            disabled={saving || !(selectedMatchesByTournament[tournament.id]?.length)}
                            className="min-h-8 rounded-lg bg-[#172554] px-3 text-xs font-black text-white disabled:opacity-40"
                          >
                            Associer
                          </button>
                          <button type="button" onClick={onOpenMatches} className="text-[11px] font-bold underline">
                            Ouvrir Matchs
                          </button>
                        </div>
                      </details>
                    )}
                  </div>

                  <div>
                    <h4 className="mb-2 text-sm font-black">Temps de jeu & stats cumulées</h4>
                    {tournament.playerTotals.length === 0 ? (
                      <p className="rounded-lg bg-muted/40 p-3 text-xs text-muted-foreground">Les statistiques apparaîtront après les matchs.</p>
                    ) : (
                      <div className="overflow-hidden rounded-xl border border-border">
                        <div className="grid grid-cols-[minmax(0,1fr)_auto_auto_auto] gap-2 bg-muted/50 px-3 py-2 text-[9px] font-black uppercase text-muted-foreground">
                          <span>Joueur</span>
                          <span>Min</span>
                          <span>B</span>
                          <span>P</span>
                        </div>
                        <div className="divide-y divide-border">
                          {tournament.playerTotals.map((player) => {
                            const hasTarget = player.targetMinutes > 0
                            const difference = Math.round(player.minutes - player.targetMinutes)
                            return (
                              <div key={player.number} className="grid grid-cols-[minmax(0,1fr)_auto_auto_auto] items-center gap-2 px-3 py-2 text-xs">
                                <span className="min-w-0 truncate font-bold" title={playerName(player.number)}>
                                  {playerName(player.number)}
                                  {hasTarget && (
                                    <small
                                      className={`ml-1.5 font-bold ${
                                        difference < -1
                                          ? 'text-amber-700 dark:text-amber-300'
                                          : difference > 1
                                            ? 'text-sky-700 dark:text-sky-300'
                                            : 'text-emerald-700 dark:text-emerald-300'
                                      }`}
                                    >
                                      {difference > 0 ? '+' : ''}
                                      {difference}′
                                    </small>
                                  )}
                                </span>
                                <span className="font-mono font-black tabular-nums">
                                  {player.minutes}′
                                  {hasTarget && (
                                    <small className="ml-1 text-muted-foreground">/{Math.round(player.targetMinutes)}′</small>
                                  )}
                                </span>
                                <span className="w-4 text-center font-bold tabular-nums">{player.goals}</span>
                                <span className="w-4 text-center font-bold tabular-nums">{player.assists}</span>
                              </div>
                            )
                          })}
                        </div>
                        <p className="border-t border-border bg-muted/30 px-3 py-2 text-[10px] text-muted-foreground">
                          B = Buts · P = Passes · Min = minutes jouées en direct
                        </p>
                      </div>
                    )}
                  </div>
                </div>
                </div>}
              </article>
            )
            })}
        </div>
      ) : !loading ? (
        <div className="rounded-2xl border border-dashed border-border p-8 text-center">
          <Trophy aria-hidden="true" className="mx-auto size-8 text-amber-500" />
          <p className="mt-2 text-sm font-black">Aucun tournoi enregistré</p>
          <p className="mt-1 text-xs text-muted-foreground">Crée le tournoi, puis ajoute les matchs.</p>
        </div>
      ) : null}

      {matchDialogState && (
        <TournamentMatchFormDialog
          tournament={matchDialogState.tournament}
          match={matchDialogState.match}
          players={players}
          saving={saving}
          onClose={() => setMatchDialogState(null)}
          onSave={(payload) => saveTournamentMatch(matchDialogState.tournament.id, payload)}
        />
      )}

      {convocationDialogTournament && (
        <TournamentConvocationDialog
          tournament={convocationDialogTournament}
          players={players}
          saving={saving}
          onClose={() => setConvocationDialogTournament(null)}
          onSave={saveTournamentConvocations}
        />
      )}

      {lineupDialogState && (
        <TournamentLineupDialog
          tournament={lineupDialogState.tournament}
          match={lineupDialogState.match}
          players={players}
          previousLineup={(() => {
            const idx = lineupDialogState.tournament.matches.findIndex((m) => m.id === lineupDialogState.match.id)
            for (let i = idx - 1; i >= 0; i -= 1) {
              const candidate = lineupDialogState.tournament.matches[i]
              if (candidate.starters.length > 0) {
                return { starters: candidate.starters, substitutes: candidate.substitutes }
              }
            }
            return null
          })()}
          saving={saving}
          onClose={() => setLineupDialogState(null)}
          onConfirm={(starters, substitutes) =>
            confirmLineupAndLaunchLive(lineupDialogState.tournament, lineupDialogState.match, starters, substitutes)
          }
        />
      )}
    </section>
  )
}
