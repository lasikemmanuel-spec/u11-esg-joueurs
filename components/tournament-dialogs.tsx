'use client'

import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Check, LoaderCircle, Minus, Plus, Radio, Save, Search, Users, X } from 'lucide-react'
import type { PublicPlayer } from '@/lib/players'
import {
  TOURNAMENT_STAGE_PRESETS,
  type TournamentDashboardData,
  type TournamentMatchProgress,
  type TournamentPlayerMatchStat,
} from '@/lib/tournaments-shared'

type TournamentItem = TournamentDashboardData['tournaments'][number]

function displayShortDay(isoDate: string) {
  const parts = isoDate.split('-').map(Number)
  if (parts.length !== 3 || parts.some(Number.isNaN)) return isoDate
  return new Date(parts[0], parts[1] - 1, parts[2], 12).toLocaleDateString('fr-FR', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  })
}

function listTournamentDays(startDate: string, endDate: string): string[] {
  const start = new Date(`${startDate}T12:00:00`)
  const end = new Date(`${endDate}T12:00:00`)
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) return [startDate]
  const days: string[] = []
  const cursor = new Date(start)
  while (cursor <= end && days.length < 14) {
    days.push(cursor.toISOString().slice(0, 10))
    cursor.setDate(cursor.getDate() + 1)
  }
  return days
}

function playerLabel(player: PublicPlayer | undefined, number: number) {
  return player ? `${player.firstName} ${player.lastName}` : `N° ${number}`
}

export function TournamentConvocationDialog({
  tournament,
  players,
  saving,
  onClose,
  onSave,
}: {
  tournament: TournamentDashboardData['tournaments'][number]
  players: PublicPlayer[]
  saving: boolean
  onClose: () => void
  onSave: (numbers: number[]) => Promise<void>
}) {
  const [selected, setSelected] = useState(() => new Set(tournament.convokedPlayers))
  const [query, setQuery] = useState('')
  const [saveError, setSaveError] = useState('')
  const filteredPlayers = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase('fr-FR')
    return [...players]
      .filter((player) => `${player.firstName} ${player.lastName}`.toLocaleLowerCase('fr-FR').includes(normalizedQuery))
      .sort((a, b) => a.firstName.localeCompare(b.firstName, 'fr-FR') || a.lastName.localeCompare(b.lastName, 'fr-FR'))
  }, [players, query])

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="tournament-convocations-title"
      onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) onClose() }}
      className="fixed inset-0 z-[110] flex items-end justify-center bg-[#07102a]/75 p-2 backdrop-blur-sm sm:items-center sm:p-4"
    >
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
          {filteredPlayers.map((player) => {
            const checked = selected.has(player.number)
            return (
              <label key={player.number} className="flex min-h-11 cursor-pointer items-center gap-3 border-b border-border/60 px-2 text-sm">
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => setSelected((current) => {
                    const next = new Set(current)
                    if (next.has(player.number)) next.delete(player.number)
                    else next.add(player.number)
                    return next
                  })}
                  className="size-5 accent-[#1e3a8a]"
                />
                <span className="flex-1 font-semibold">{player.firstName} {player.lastName}</span>
                <span className="text-xs text-muted-foreground">N° {player.number}</span>
              </label>
            )
          })}
          {filteredPlayers.length === 0 && <p className="p-4 text-center text-sm text-muted-foreground">Aucun joueur trouvé.</p>}
        </div>
        <footer className="flex justify-end gap-2 border-t border-border p-3">
          <button type="button" onClick={onClose} disabled={saving} className="min-h-10 rounded-xl border border-border px-4 text-sm font-bold">Annuler</button>
          <button type="button" onClick={() => {
            setSaveError('')
            void onSave([...selected]).catch((error: unknown) => setSaveError(error instanceof Error ? error.message : 'Impossible d’enregistrer la sélection.'))
          }} disabled={saving} className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-[#172554] px-4 text-sm font-black text-white disabled:opacity-50">
            {saving && <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />}
            Enregistrer
          </button>
        </footer>
        {saveError && <p role="alert" className="border-t border-destructive/30 bg-destructive/10 px-4 py-2 text-xs font-bold text-destructive">{saveError}</p>}
      </section>
    </div>
  )
}

export function TournamentMatchFormDialog({
  tournament,
  match,
  players,
  saving,
  onClose,
  onSave,
}: {
  tournament: TournamentItem
  match: TournamentMatchProgress | null
  players: PublicPlayer[]
  saving: boolean
  onClose: () => void
  onSave: (payload: {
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
  }) => Promise<void>
}) {
  const isEdit = Boolean(match)
  const days = useMemo(
    () => listTournamentDays(tournament.startDate, tournament.endDate),
    [tournament.endDate, tournament.startDate],
  )
  const playerMap = useMemo(() => new Map(players.map((p) => [p.number, p])), [players])

  const [stage, setStage] = useState(match?.stage || 'Poule')
  const [team, setTeam] = useState<'E1' | 'E2'>(match?.team ?? (tournament.team === 'E2' ? 'E2' : 'E1'))
  const [date, setDate] = useState(match?.date || tournament.startDate)
  const [kickoffTime, setKickoffTime] = useState(match?.kickoffTime || '')
  const [opponent, setOpponent] = useState(match?.opponent || '')
  const [periods, setPeriods] = useState<1 | 2 | 3>(match?.periods ?? tournament.periods)
  const [minutesPerPeriod, setMinutesPerPeriod] = useState(String(match?.minutesPerPeriod ?? tournament.minutesPerPeriod))
  const [hasResult, setHasResult] = useState(
    match ? match.goalsFor !== null && match.goalsAgainst !== null : false,
  )
  const [goalsFor, setGoalsFor] = useState(match?.goalsFor !== null && match?.goalsFor !== undefined ? String(match.goalsFor) : '0')
  const [goalsAgainst, setGoalsAgainst] = useState(match?.goalsAgainst !== null && match?.goalsAgainst !== undefined ? String(match.goalsAgainst) : '0')
  const [hasShootout, setHasShootout] = useState(Boolean(match?.shootout))
  const [shootoutFor, setShootoutFor] = useState(match?.shootout ? String(match.shootout.goalsFor) : '0')
  const [shootoutAgainst, setShootoutAgainst] = useState(match?.shootout ? String(match.shootout.goalsAgainst) : '0')
  const [editLiveStats, setEditLiveStats] = useState(false)
  const [showAllRoster, setShowAllRoster] = useState(false)
  const [formError, setFormError] = useState('')

  const initialStatsMap = useMemo(() => {
    const map = new Map<number, { goals: number; assists: number; minutes: number; played: boolean }>()
    for (const number of tournament.convokedPlayers) {
      map.set(number, { goals: 0, assists: 0, minutes: 0, played: true })
    }
    if (match) {
      const playedSet = new Set([...match.playedPlayers, ...match.starters, ...match.substitutes])
      for (const number of playedSet) {
        if (!map.has(number)) map.set(number, { goals: 0, assists: 0, minutes: 0, played: true })
      }
      if (match.playedPlayers.length > 0 || match.starters.length > 0) {
        for (const [number, stat] of map.entries()) {
          stat.played = playedSet.has(number)
        }
      }
      for (const stat of match.players) {
        map.set(stat.number, {
          goals: stat.goals,
          assists: stat.assists,
          minutes: stat.minutes,
          played: true,
        })
      }
    }
    return map
  }, [match, tournament.convokedPlayers])

  const [playerStats, setPlayerStats] = useState(initialStatsMap)

  useEffect(() => {
    const onEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !saving) onClose()
    }
    window.addEventListener('keydown', onEscape)
    return () => window.removeEventListener('keydown', onEscape)
  }, [onClose, saving])

  const visiblePlayerNumbers = useMemo(() => {
    const base = new Set<number>([
      ...tournament.convokedPlayers,
      ...playerStats.keys(),
    ])
    if (showAllRoster || base.size === 0) {
      for (const p of players) base.add(p.number)
    }
    return [...base].sort((a, b) => {
      const pa = playerMap.get(a)
      const pb = playerMap.get(b)
      return (pa?.firstName ?? '').localeCompare(pb?.firstName ?? '', 'fr-FR') || a - b
    })
  }, [playerMap, playerStats, players, showAllRoster, tournament.convokedPlayers])

  const totalAttributedGoals = useMemo(() => {
    let total = 0
    for (const stat of playerStats.values()) total += stat.goals
    return total
  }, [playerStats])

  const isDraw = hasResult && goalsFor.trim() !== '' && goalsAgainst.trim() !== '' && Number(goalsFor) === Number(goalsAgainst)
  const isLiveRecorded = match?.mode === 'live' && !match.isLiveInProgress

  const adjustPlayerStat = (number: number, field: 'goals' | 'assists', delta: number) => {
    setPlayerStats((current) => {
      const next = new Map(current)
      const prev = next.get(number) ?? { goals: 0, assists: 0, minutes: 0, played: true }
      const updatedValue = Math.max(0, prev[field] + delta)
      const nextEntry = {
        ...prev,
        [field]: updatedValue,
        played: updatedValue > 0 ? true : prev.played,
      }
      next.set(number, nextEntry)

      if (field === 'goals' && delta > 0) {
        let newSum = 0
        for (const item of next.values()) newSum += item.goals
        setHasResult(true)
        setGoalsFor((currGoals) => {
          const parsed = Number(currGoals || 0)
          return String(Math.max(parsed, newSum))
        })
      }
      return next
    })
  }

  const togglePlayed = (number: number) => {
    setPlayerStats((current) => {
      const next = new Map(current)
      const prev = next.get(number) ?? { goals: 0, assists: 0, minutes: 0, played: false }
      next.set(number, { ...prev, played: !prev.played })
      return next
    })
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setFormError('')

    const parsedMinutes = Number(minutesPerPeriod)
    if (!opponent.trim()) {
      setFormError('Indique le nom de l’adversaire.')
      return
    }
    if (!Number.isSafeInteger(parsedMinutes) || parsedMinutes < 1 || parsedMinutes > 60) {
      setFormError('La durée par période doit être comprise entre 1 et 60 minutes.')
      return
    }

    const parsedGoalsFor = hasResult ? Number(goalsFor) : null
    const parsedGoalsAgainst = hasResult ? Number(goalsAgainst) : null
    if (
      hasResult &&
      (!Number.isSafeInteger(parsedGoalsFor) || (parsedGoalsFor ?? -1) < 0 ||
        !Number.isSafeInteger(parsedGoalsAgainst) || (parsedGoalsAgainst ?? -1) < 0)
    ) {
      setFormError('Le score doit être un nombre entier positif.')
      return
    }
    if (hasResult && parsedGoalsFor !== null && totalAttributedGoals > parsedGoalsFor) {
      setFormError(`Tu as attribué ${totalAttributedGoals} buts aux joueurs alors que le score ESG est ${parsedGoalsFor}.`)
      return
    }

    const shootout = isDraw && hasShootout
      ? { goalsFor: Math.max(0, Number(shootoutFor) || 0), goalsAgainst: Math.max(0, Number(shootoutAgainst) || 0) }
      : null

    const statsList: TournamentPlayerMatchStat[] = []
    const playedList: number[] = []
    for (const [number, stat] of playerStats.entries()) {
      if (stat.played || stat.goals > 0 || stat.assists > 0 || stat.minutes > 0) {
        playedList.push(number)
      }
      if (stat.goals > 0 || stat.assists > 0 || stat.minutes > 0) {
        statsList.push({ number, minutes: stat.minutes, goals: stat.goals, assists: stat.assists })
      }
    }

    try {
      await onSave({
        ...(match ? { matchId: match.id } : {}),
        team,
        date,
        stage: stage.trim() || 'Poule',
        kickoffTime: kickoffTime.trim(),
        opponent: opponent.trim(),
        periods,
        minutesPerPeriod: parsedMinutes,
        goalsFor: parsedGoalsFor,
        goalsAgainst: parsedGoalsAgainst,
        shootout,
        playedPlayers: playedList,
        players: statsList,
        editStats: isLiveRecorded ? editLiveStats : true,
      })
    } catch (submitError) {
      setFormError(submitError instanceof Error ? submitError.message : 'Impossible d’enregistrer le match.')
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="tournament-match-dialog-title"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !saving) onClose()
      }}
      className="fixed inset-0 z-[100] flex items-end justify-center bg-[#07102a]/75 p-2 backdrop-blur-sm sm:items-center sm:p-4"
    >
      <section className="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-border bg-card shadow-2xl">
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-border bg-muted/40 px-4 py-3 sm:px-5">
          <div>
            <p className="text-[10px] font-black uppercase tracking-[0.16em] text-amber-600 dark:text-amber-300">
              {tournament.name}
            </p>
            <h3 id="tournament-match-dialog-title" className="text-lg font-black">
              {isEdit ? `Match ${match?.matchNumber} · Modifier / Saisir le résultat` : 'Ajouter un match au tournoi'}
            </h3>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            aria-label="Fermer"
            className="grid size-10 shrink-0 place-items-center rounded-full border border-border bg-background hover:bg-muted disabled:opacity-50"
          >
            <X aria-hidden="true" className="size-4" />
          </button>
        </header>

        <form onSubmit={(event) => void handleSubmit(event)} className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
          <div>
            <p className="mb-1.5 text-xs font-black">Phase du tournoi</p>
            <div className="flex flex-wrap gap-1.5">
              {TOURNAMENT_STAGE_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setStage(preset)}
                  className={`min-h-8 rounded-full border px-3 text-xs font-bold transition ${
                    stage === preset
                      ? 'border-[#172554] bg-[#172554] text-amber-300 dark:border-amber-300 dark:bg-amber-300 dark:text-[#172554]'
                      : 'border-border bg-background text-muted-foreground hover:bg-muted'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
            <input
              type="text"
              maxLength={60}
              value={stage}
              onChange={(event) => setStage(event.target.value)}
              placeholder="Ou saisis une phase personnalisée (ex. Poule B)"
              className="mt-2 h-9 w-full rounded-lg border border-border bg-background px-3 text-xs"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {tournament.team === 'both' && (
              <label className="grid gap-1 text-xs font-bold">
                Équipe
                <select value={team} onChange={(event) => setTeam(event.target.value as 'E1' | 'E2')} className="h-10 rounded-lg border border-border bg-background px-3 text-sm font-semibold">
                  <option value="E1">Équipe 1</option>
                  <option value="E2">Équipe 2</option>
                </select>
              </label>
            )}
            <label className="grid gap-1 text-xs font-bold">
              Adversaire
              <input
                required
                maxLength={100}
                value={opponent}
                onChange={(event) => setOpponent(event.target.value)}
                placeholder="Ex. Cysoing, Orchies…"
                className="h-10 rounded-lg border border-border bg-background px-3 text-sm font-normal"
              />
            </label>
            <label className="grid gap-1 text-xs font-bold">
              Heure (optionnel)
              <input
                type="time"
                value={kickoffTime}
                onChange={(event) => setKickoffTime(event.target.value)}
                className="h-10 rounded-lg border border-border bg-background px-3 text-sm font-normal"
              />
            </label>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <p className="mb-1 text-xs font-bold">Jour du match</p>
              {days.length > 1 && days.length <= 4 && (
                <div className="mb-2 flex flex-wrap gap-1.5">
                  {days.map((day, index) => (
                    <button
                      key={day}
                      type="button"
                      onClick={() => setDate(day)}
                      className={`min-h-8 rounded-lg border px-2.5 text-xs font-bold ${
                        date === day
                          ? 'border-sky-600 bg-sky-600 text-white'
                          : 'border-border bg-background hover:bg-muted'
                      }`}
                    >
                      Jour {index + 1} · {displayShortDay(day)}
                    </button>
                  ))}
                </div>
              )}
              <input
                required
                type="date"
                min={tournament.startDate}
                max={tournament.endDate}
                value={date}
                onChange={(event) => setDate(event.target.value)}
                className="h-10 w-full rounded-lg border border-border bg-background px-3 text-sm"
              />
            </div>

            <div className="rounded-xl border border-border bg-muted/30 p-3">
              <p className="text-xs font-black">Durée de ce match</p>
              <p className="text-[11px] text-muted-foreground">Peut différer d’un match à l’autre</p>
              <div className="mt-2 flex items-center gap-2">
                <div className="grid grid-cols-3 gap-1 rounded-lg bg-background p-1 border border-border">
                  {([1, 2, 3] as const).map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setPeriods(p)}
                      className={`min-h-8 rounded-md px-2 text-xs font-black ${
                        periods === p ? 'bg-[#172554] text-amber-300' : 'text-muted-foreground hover:bg-muted'
                      }`}
                    >
                      {p}P
                    </button>
                  ))}
                </div>
                <span className="text-xs font-bold text-muted-foreground">×</span>
                <label className="flex items-center gap-1.5 text-xs font-bold">
                  <input
                    required
                    type="number"
                    min={1}
                    max={60}
                    value={minutesPerPeriod}
                    onChange={(event) => setMinutesPerPeriod(event.target.value)}
                    className="h-10 w-16 rounded-lg border border-border bg-background px-2 text-center font-mono text-sm font-black"
                  />
                  <span>min</span>
                </label>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-border bg-muted/25 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="flex min-h-8 cursor-pointer items-center gap-2 text-xs font-black">
                <input
                  type="checkbox"
                  checked={hasResult}
                  onChange={(event) => setHasResult(event.target.checked)}
                  className="size-4 accent-[#1e3a8a]"
                />
                Renseigner le résultat (buts & passes)
              </label>
              {hasResult && (
                <span className="text-[11px] font-bold text-muted-foreground">
                  {periods * (Number(minutesPerPeriod) || 0)} min prévues
                </span>
              )}
            </div>

            {hasResult && (
              <div className="mt-3 space-y-4">
                <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 rounded-xl border border-border bg-background p-3">
                  <div className="text-center">
                    <p className="text-[11px] font-black uppercase text-sky-700 dark:text-sky-300">ESG</p>
                    <div className="mt-1.5 flex items-center justify-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setGoalsFor(String(Math.max(0, (Number(goalsFor) || 0) - 1)))}
                        aria-label="Retirer un but ESG"
                        className="grid size-9 place-items-center rounded-lg border border-border bg-muted hover:bg-muted/80"
                      >
                        <Minus aria-hidden="true" className="size-4" />
                      </button>
                      <input
                        type="number"
                        min={0}
                        max={99}
                        value={goalsFor}
                        onChange={(event) => setGoalsFor(event.target.value)}
                        aria-label="Buts ESG"
                        className="h-10 w-14 rounded-lg border border-border bg-background text-center font-mono text-xl font-black"
                      />
                      <button
                        type="button"
                        onClick={() => setGoalsFor(String((Number(goalsFor) || 0) + 1))}
                        aria-label="Ajouter un but ESG"
                        className="grid size-9 place-items-center rounded-lg border border-border bg-muted hover:bg-muted/80"
                      >
                        <Plus aria-hidden="true" className="size-4" />
                      </button>
                    </div>
                  </div>
                  <span className="text-xl font-black text-muted-foreground">–</span>
                  <div className="text-center">
                    <p className="truncate text-[11px] font-black uppercase text-muted-foreground">{opponent || 'Adversaire'}</p>
                    <div className="mt-1.5 flex items-center justify-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setGoalsAgainst(String(Math.max(0, (Number(goalsAgainst) || 0) - 1)))}
                        aria-label="Retirer un but adverse"
                        className="grid size-9 place-items-center rounded-lg border border-border bg-muted hover:bg-muted/80"
                      >
                        <Minus aria-hidden="true" className="size-4" />
                      </button>
                      <input
                        type="number"
                        min={0}
                        max={99}
                        value={goalsAgainst}
                        onChange={(event) => setGoalsAgainst(event.target.value)}
                        aria-label="Buts adversaire"
                        className="h-10 w-14 rounded-lg border border-border bg-background text-center font-mono text-xl font-black"
                      />
                      <button
                        type="button"
                        onClick={() => setGoalsAgainst(String((Number(goalsAgainst) || 0) + 1))}
                        aria-label="Ajouter un but adverse"
                        className="grid size-9 place-items-center rounded-lg border border-border bg-muted hover:bg-muted/80"
                      >
                        <Plus aria-hidden="true" className="size-4" />
                      </button>
                    </div>
                  </div>
                </div>

                {isDraw && (
                  <div className="rounded-xl border border-amber-400/40 bg-amber-300/10 p-3">
                    <label className="flex cursor-pointer items-center gap-2 text-xs font-black">
                      <input
                        type="checkbox"
                        checked={hasShootout}
                        onChange={(event) => setHasShootout(event.target.checked)}
                        className="size-4 accent-[#1e3a8a]"
                      />
                      Départagé aux tirs au but (TAB)
                    </label>
                    {hasShootout && (
                      <div className="mt-2 flex items-center gap-3 text-xs font-bold">
                        <label className="flex items-center gap-1.5">
                          TAB ESG
                          <input
                            type="number"
                            min={0}
                            max={30}
                            value={shootoutFor}
                            onChange={(event) => setShootoutFor(event.target.value)}
                            className="h-9 w-14 rounded-lg border border-border bg-background text-center font-mono font-black"
                          />
                        </label>
                        <span>–</span>
                        <label className="flex items-center gap-1.5">
                          TAB Adv.
                          <input
                            type="number"
                            min={0}
                            max={30}
                            value={shootoutAgainst}
                            onChange={(event) => setShootoutAgainst(event.target.value)}
                            className="h-9 w-14 rounded-lg border border-border bg-background text-center font-mono font-black"
                          />
                        </label>
                      </div>
                    )}
                  </div>
                )}

                {isLiveRecorded && (
                  <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-sky-500/30 bg-sky-500/10 p-3 text-xs font-semibold text-sky-900 dark:text-sky-200">
                    <input
                      type="checkbox"
                      checked={editLiveStats}
                      onChange={(event) => setEditLiveStats(event.target.checked)}
                      className="size-4 accent-[#1e3a8a]"
                    />
                    Ce match vient du mode Direct (minutes enregistrées). Coche ici seulement si tu veux remplacer manuellement les buts/passes.
                  </label>
                )}

                {(!isLiveRecorded || editLiveStats) && (
                  <div>
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-black">Buteurs & passeurs</p>
                        <p className="text-[11px] text-muted-foreground">
                          {totalAttributedGoals} / {Number(goalsFor) || 0} but(s) attribué(s)
                        </p>
                      </div>
                      {tournament.convokedPlayers.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setShowAllRoster((v) => !v)}
                          className="text-xs font-bold text-blue-700 underline dark:text-blue-300"
                        >
                          {showAllRoster ? 'Voir seulement les convoqués' : 'Afficher tout l’effectif'}
                        </button>
                      )}
                    </div>

                    <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-background">
                      {visiblePlayerNumbers.map((number) => {
                        const stat = playerStats.get(number) ?? { goals: 0, assists: 0, minutes: 0, played: false }
                        const player = playerMap.get(number)
                        return (
                          <div key={number} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs">
                            <label className="flex min-w-36 flex-1 cursor-pointer items-center gap-2 font-bold">
                              <input
                                type="checkbox"
                                checked={stat.played}
                                onChange={() => togglePlayed(number)}
                                className="size-4 accent-[#1e3a8a]"
                              />
                              <span className="truncate">{playerLabel(player, number)}</span>
                            </label>
                            <div className="flex items-center gap-3">
                              <div className="flex items-center gap-1">
                                <span className="text-[10px] font-bold text-muted-foreground">Buts</span>
                                <button
                                  type="button"
                                  disabled={stat.goals <= 0}
                                  onClick={() => adjustPlayerStat(number, 'goals', -1)}
                                  className="grid size-7 place-items-center rounded border border-border bg-muted disabled:opacity-30"
                                  aria-label={`Retirer un but à ${playerLabel(player, number)}`}
                                >
                                  <Minus aria-hidden="true" className="size-3" />
                                </button>
                                <span className="w-5 text-center font-mono font-black tabular-nums">{stat.goals}</span>
                                <button
                                  type="button"
                                  onClick={() => adjustPlayerStat(number, 'goals', 1)}
                                  className="grid size-7 place-items-center rounded border border-border bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                                  aria-label={`Ajouter un but à ${playerLabel(player, number)}`}
                                >
                                  <Plus aria-hidden="true" className="size-3" />
                                </button>
                              </div>
                              <div className="flex items-center gap-1">
                                <span className="text-[10px] font-bold text-muted-foreground">Passes</span>
                                <button
                                  type="button"
                                  disabled={stat.assists <= 0}
                                  onClick={() => adjustPlayerStat(number, 'assists', -1)}
                                  className="grid size-7 place-items-center rounded border border-border bg-muted disabled:opacity-30"
                                  aria-label={`Retirer une passe à ${playerLabel(player, number)}`}
                                >
                                  <Minus aria-hidden="true" className="size-3" />
                                </button>
                                <span className="w-5 text-center font-mono font-black tabular-nums">{stat.assists}</span>
                                <button
                                  type="button"
                                  onClick={() => adjustPlayerStat(number, 'assists', 1)}
                                  className="grid size-7 place-items-center rounded border border-border bg-sky-500/15 text-sky-700 dark:text-sky-300"
                                  aria-label={`Ajouter une passe à ${playerLabel(player, number)}`}
                                >
                                  <Plus aria-hidden="true" className="size-3" />
                                </button>
                              </div>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {formError && (
            <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs font-bold text-destructive">
              {formError}
            </p>
          )}

          <div className="flex flex-wrap justify-end gap-2 pt-1">
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="min-h-10 rounded-xl border border-border px-4 text-xs font-bold hover:bg-muted disabled:opacity-50"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-amber-300 px-4 text-sm font-black text-[#172554] hover:bg-amber-200 disabled:opacity-50"
            >
              {saving ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : <Save aria-hidden="true" className="size-4" />}
              {isEdit ? 'Enregistrer le match' : 'Ajouter le match'}
            </button>
          </div>
        </form>
      </section>
    </div>
  )
}

export function TournamentLineupDialog({
  tournament,
  match,
  players,
  previousLineup,
  saving,
  onClose,
  onConfirm,
}: {
  tournament: TournamentItem
  match: TournamentMatchProgress
  players: PublicPlayer[]
  previousLineup: { starters: number[]; substitutes: number[] } | null
  saving: boolean
  onClose: () => void
  onConfirm: (starters: number[], substitutes: number[]) => Promise<void>
}) {
  const playerMap = useMemo(() => new Map(players.map((p) => [p.number, p])), [players])
  const [showAllRoster, setShowAllRoster] = useState(tournament.convokedPlayers.length === 0)
  const [selectedStarters, setSelectedStarters] = useState<number[]>(() => {
    if (match.starters.length > 0) return match.starters
    return tournament.convokedPlayers.slice(0, tournament.playersOnPitch)
  })
  const [selectedExtras, setSelectedExtras] = useState<number[]>(() => {
    const convokedSet = new Set(tournament.convokedPlayers)
    return [...match.starters, ...match.substitutes].filter((n) => !convokedSet.has(n))
  })
  const [error, setError] = useState('')

  useEffect(() => {
    const onEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !saving) onClose()
    }
    window.addEventListener('keydown', onEscape)
    return () => window.removeEventListener('keydown', onEscape)
  }, [onClose, saving])

  const squadNumbers = useMemo(() => {
    const base = new Set<number>([
      ...tournament.convokedPlayers,
      ...selectedStarters,
      ...selectedExtras,
    ])
    if (showAllRoster) {
      for (const p of players) base.add(p.number)
    }
    return [...base].sort((a, b) => {
      const pa = playerMap.get(a)
      const pb = playerMap.get(b)
      return (pa?.firstName ?? '').localeCompare(pb?.firstName ?? '', 'fr-FR') || a - b
    })
  }, [playerMap, players, selectedExtras, selectedStarters, showAllRoster, tournament.convokedPlayers])

  const availablePool = useMemo(() => {
    if (tournament.convokedPlayers.length > 0 && !showAllRoster) {
      return [...new Set([...tournament.convokedPlayers, ...selectedExtras, ...selectedStarters])]
    }
    if (tournament.convokedPlayers.length === 0) {
      return [...new Set([...selectedStarters, ...selectedExtras])]
    }
    return [...new Set([...tournament.convokedPlayers, ...selectedExtras, ...selectedStarters])]
  }, [selectedExtras, selectedStarters, showAllRoster, tournament.convokedPlayers])

  const substitutes = useMemo(
    () => availablePool.filter((n) => !selectedStarters.includes(n)),
    [availablePool, selectedStarters],
  )

  const toggleStarter = (number: number) => {
    setError('')
    if (selectedStarters.includes(number)) {
      setSelectedStarters((curr) => curr.filter((n) => n !== number))
      return
    }
    if (selectedStarters.length >= tournament.playersOnPitch) {
      setError(`Maximum ${tournament.playersOnPitch} titulaires sur le terrain pour ce tournoi.`)
      return
    }
    if (!tournament.convokedPlayers.includes(number) && !selectedExtras.includes(number)) {
      setSelectedExtras((curr) => [...curr, number])
    }
    setSelectedStarters((curr) => [...curr, number])
  }

  const toggleExtraSub = (number: number) => {
    if (tournament.convokedPlayers.includes(number)) return
    setSelectedExtras((curr) =>
      curr.includes(number)
        ? curr.filter((n) => n !== number)
        : [...curr, number],
    )
    setSelectedStarters((curr) => curr.filter((n) => n !== number))
  }

  const applyPrevious = () => {
    if (!previousLineup) return
    setError('')
    setSelectedStarters(previousLineup.starters.slice(0, tournament.playersOnPitch))
    const convokedSet = new Set(tournament.convokedPlayers)
    setSelectedExtras(
      [...previousLineup.starters, ...previousLineup.substitutes].filter((n) => !convokedSet.has(n)),
    )
  }

  const launch = async () => {
    if (selectedStarters.length === 0) {
      setError('Sélectionne au moins 1 titulaire avant de lancer le direct.')
      return
    }
    try {
      await onConfirm(selectedStarters, substitutes)
    } catch (confirmError) {
      setError(confirmError instanceof Error ? confirmError.message : 'Impossible de lancer le direct.')
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="tournament-lineup-dialog-title"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !saving) onClose()
      }}
      className="fixed inset-0 z-[100] flex items-end justify-center bg-[#07102a]/75 p-2 backdrop-blur-sm sm:items-center sm:p-4"
    >
      <section className="flex max-h-[92dvh] w-full max-w-xl flex-col overflow-hidden rounded-3xl border border-border bg-card shadow-2xl">
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-border bg-[#172554] px-4 py-3 text-white sm:px-5">
          <div>
            <p className="text-[10px] font-black uppercase tracking-[0.16em] text-amber-300">
              Direct · {match.stage || `Match ${match.matchNumber}`} · {match.periods} × {match.minutesPerPeriod} min
            </p>
            <h3 id="tournament-lineup-dialog-title" className="text-lg font-black">
              Composition vs {match.opponent || 'Adversaire'}
            </h3>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            aria-label="Fermer"
            className="grid size-10 shrink-0 place-items-center rounded-full border border-white/20 bg-white/10 text-white hover:bg-white/20 disabled:opacity-50"
          >
            <X aria-hidden="true" className="size-4" />
          </button>
        </header>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-muted/50 p-3 text-xs">
            <div className="flex items-center gap-2 font-bold">
              <Users aria-hidden="true" className="size-4 text-sky-600 dark:text-sky-300" />
              <span>
                Titulaires : <strong>{selectedStarters.length}</strong> / {tournament.playersOnPitch} · Remplaçants : <strong>{substitutes.length}</strong>
              </span>
            </div>
            {previousLineup && previousLineup.starters.length > 0 && (
              <button
                type="button"
                onClick={applyPrevious}
                className="rounded-lg border border-sky-600/30 bg-sky-500/10 px-2.5 py-1 text-xs font-black text-sky-800 hover:bg-sky-500/20 dark:text-sky-200"
              >
                Reprendre la compo précédente
              </button>
            )}
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between gap-2">
              <p className="text-xs font-black">
                Clique pour choisir les titulaires ({tournament.playersOnPitch} max)
              </p>
              {tournament.convokedPlayers.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowAllRoster((v) => !v)}
                  className="text-xs font-bold text-blue-700 underline dark:text-blue-300"
                >
                  {showAllRoster ? 'Seulement les convoqués' : '+ Ajouter un joueur'}
                </button>
              )}
            </div>
            <p className="mb-2 text-[11px] text-muted-foreground">
              Les autres joueurs convoqués passent automatiquement sur le banc (remplaçants).
            </p>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {squadNumbers.map((number) => {
                const isStarter = selectedStarters.includes(number)
                const isConvoked = tournament.convokedPlayers.includes(number)
                const isExtra = selectedExtras.includes(number)
                const isSub = !isStarter && (isConvoked || isExtra)
                const player = playerMap.get(number)
                return (
                  <div key={number} className="flex flex-col gap-1">
                    <button
                      type="button"
                      onClick={() => toggleStarter(number)}
                      className={`flex min-h-11 items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-xs font-bold transition ${
                        isStarter
                          ? 'border-emerald-500 bg-emerald-500/15 text-emerald-900 ring-1 ring-emerald-500 dark:text-emerald-200'
                          : isSub
                            ? 'border-amber-400/50 bg-amber-400/10 text-foreground'
                            : 'border-border bg-background text-muted-foreground hover:bg-muted'
                      }`}
                    >
                      <span className="truncate">{playerLabel(player, number)}</span>
                      <span className="shrink-0 text-[10px] font-black uppercase">
                        {isStarter ? <Check aria-hidden="true" className="size-4 text-emerald-600 dark:text-emerald-300" /> : isSub ? 'Banc' : ''}
                      </span>
                    </button>
                    {!isConvoked && showAllRoster && !isStarter && (
                      <button
                        type="button"
                        onClick={() => toggleExtraSub(number)}
                        className="text-[10px] font-bold text-muted-foreground underline"
                      >
                        {isExtra ? 'Retirer du banc' : '+ Mettre sur le banc'}
                      </button>
                    )}
                  </div>
                )
              })}
            </div>
          </div>

          {error && (
            <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs font-bold text-destructive">
              {error}
            </p>
          )}
        </div>

        <footer className="flex shrink-0 justify-end gap-2 border-t border-border bg-muted/30 p-4">
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="min-h-10 rounded-xl border border-border px-4 text-xs font-bold hover:bg-muted disabled:opacity-50"
          >
            Annuler
          </button>
          <button
            type="button"
            disabled={saving || selectedStarters.length === 0}
            onClick={() => void launch()}
            className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-emerald-500 px-4 text-sm font-black text-emerald-950 hover:bg-emerald-400 disabled:opacity-50"
          >
            {saving ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : <Radio aria-hidden="true" className="size-4" />}
            Lancer le direct
          </button>
        </footer>
      </section>
    </div>
  )
}
