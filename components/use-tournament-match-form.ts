'use client'

import { squadForTeam } from '@/lib/tournaments-shared'
import { useMemo, useState, type FormEvent } from 'react'
import type { PublicPlayer } from '@/lib/players'
import {
  listTournamentDays,
  sortNumbersByFirstName,
  type TournamentItem,
  type TournamentMatchFormPayload,
} from '@/lib/tournament-display'
import {
  applyLineupToEntries,
  buildInitialPlayerEntries,
  buildMatchPayload,
  countAttributedGoals,
  countStarters,
  defaultMatchTeam,
  isDrawScore,
  type PlayerMatchEntry,
} from '@/lib/tournament-match-form'
import type { TournamentMatchProgress } from '@/lib/tournaments-shared'

const NO_STATS: PlayerMatchEntry = { goals: 0, assists: 0, minutes: 0, played: false, starter: false }

/** État du formulaire d'un match de tournoi : infos, score, tirs au but, composition et statistiques des joueurs. */
export function useTournamentMatchForm({
  tournament,
  match,
  defaultDate,
  players,
  previousLineup,
  onSave,
}: {
  tournament: TournamentItem
  match: TournamentMatchProgress | null
  /** Jour proposé pour un nouveau match. */
  defaultDate?: string
  players: PublicPlayer[]
  previousLineup: { starters: number[]; substitutes: number[] } | null
  onSave: (payload: TournamentMatchFormPayload) => Promise<void>
}) {
  const days = useMemo(
    () => listTournamentDays(tournament.startDate, tournament.endDate),
    [tournament.endDate, tournament.startDate],
  )
  const playerMap = useMemo(() => new Map(players.map((p) => [p.number, p])), [players])

  const [stage, setStage] = useState(match?.stage || 'Poule')
  const [team, setTeamValue] = useState<'E1' | 'E2'>(defaultMatchTeam(tournament, match))
  const [date, setDate] = useState(match?.date || defaultDate || tournament.startDate)
  const [kickoffTime, setKickoffTime] = useState(match?.kickoffTime || '')
  const [opponent, setOpponent] = useState(match?.opponent || '')
  const [periods, setPeriods] = useState<1 | 2 | 3>(match?.periods ?? tournament.periods)
  const [minutesPerPeriod, setMinutesPerPeriod] = useState(String(match?.minutesPerPeriod ?? tournament.minutesPerPeriod))
  const [hasResult, setHasResult] = useState(match ? match.goalsFor !== null && match.goalsAgainst !== null : false)
  const [goalsFor, setGoalsFor] = useState(match?.goalsFor !== null && match?.goalsFor !== undefined ? String(match.goalsFor) : '0')
  const [goalsAgainst, setGoalsAgainst] = useState(match?.goalsAgainst !== null && match?.goalsAgainst !== undefined ? String(match.goalsAgainst) : '0')
  const [hasShootout, setHasShootout] = useState(Boolean(match?.shootout))
  const [shootoutFor, setShootoutFor] = useState(match?.shootout ? String(match.shootout.goalsFor) : '0')
  const [shootoutAgainst, setShootoutAgainst] = useState(match?.shootout ? String(match.shootout.goalsAgainst) : '0')
  const [editLiveStats, setEditLiveStats] = useState(false)
  const [showAllRoster, setShowAllRoster] = useState(false)
  const [formError, setFormError] = useState('')
  const [playerStats, setPlayerStats] = useState(() => buildInitialPlayerEntries(squadForTeam(tournament, team), match))

  /** Pour un nouveau match, changer d'équipe repart des convoqués de cette équipe. */
  const setTeam = (next: 'E1' | 'E2') => {
    setTeamValue(next)
    if (!match) setPlayerStats(buildInitialPlayerEntries(squadForTeam(tournament, next), null))
  }

  const visiblePlayerNumbers = useMemo(() => {
    const base = new Set<number>([...squadForTeam(tournament, team), ...playerStats.keys()])
    if (showAllRoster || base.size === 0) {
      for (const p of players) base.add(p.number)
    }
    return sortNumbersByFirstName(base, playerMap)
  }, [playerMap, playerStats, players, showAllRoster, team, tournament])

  const totalAttributedGoals = useMemo(() => countAttributedGoals(playerStats), [playerStats])
  const starterCount = useMemo(() => countStarters(playerStats), [playerStats])
  const playedCount = useMemo(() => [...playerStats.values()].filter((entry) => entry.played).length, [playerStats])
  const isDraw = isDrawScore({ hasResult, goalsFor, goalsAgainst })
  const isLiveRecorded = match?.mode === 'live' && !match.isLiveInProgress
  // Direct lancé (ou en attente de validation) : la composition se gère depuis le direct.
  const isLineupLocked = Boolean(match?.isLiveInProgress)

  const getPlayerStats = (number: number) => playerStats.get(number) ?? NO_STATS

  /** Ajoute ou retire un but ou une passe ; un but en plus relève le score ESG s'il devient trop bas. */
  const adjustPlayerStat = (number: number, field: 'goals' | 'assists', delta: number) => {
    setPlayerStats((current) => {
      const next = new Map(current)
      const prev = next.get(number) ?? { goals: 0, assists: 0, minutes: 0, played: true, starter: false }
      const updatedValue = Math.max(0, prev[field] + delta)
      next.set(number, { ...prev, [field]: updatedValue, played: updatedValue > 0 ? true : prev.played })

      if (field === 'goals' && delta > 0) {
        const newSum = countAttributedGoals(next)
        setHasResult(true)
        setGoalsFor((currGoals) => String(Math.max(Number(currGoals || 0), newSum)))
      }
      return next
    })
  }

  const togglePlayed = (number: number) => {
    setFormError('')
    setPlayerStats((current) => {
      const next = new Map(current)
      const prev = next.get(number) ?? NO_STATS
      // Décocher un joueur efface aussi son temps de jeu.
      next.set(number, prev.played
        ? { ...prev, played: false, starter: false, minutes: 0, seconds: undefined }
        : { ...prev, played: true })
      return next
    })
  }

  /** Temps de jeu saisi à la main, pour un match sans direct. */
  const setPlayerTime = (number: number, seconds: number) => {
    setPlayerStats((current) => {
      const next = new Map(current)
      const prev = next.get(number) ?? NO_STATS
      next.set(number, { ...prev, seconds, minutes: Math.round(seconds / 60), played: true })
      return next
    })
  }

  /** Passe un joueur titulaire ou remplaçant ; un titulaire a forcément joué. */
  const toggleStarter = (number: number) => {
    if (isLineupLocked) return
    setFormError('')
    const prev = playerStats.get(number) ?? NO_STATS
    const becomesStarter = !(prev.played && prev.starter)
    if (becomesStarter && starterCount >= tournament.playersOnPitch) {
      setFormError(`Maximum ${tournament.playersOnPitch} titulaires sur le terrain pour ce tournoi.`)
      return
    }
    setPlayerStats((current) => {
      const next = new Map(current)
      const entry = next.get(number) ?? NO_STATS
      next.set(number, { ...entry, played: true, starter: becomesStarter })
      return next
    })
  }

  const applyPreviousLineup = () => {
    if (!previousLineup || isLineupLocked) return
    setFormError('')
    setPlayerStats((current) => applyLineupToEntries(current, previousLineup))
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setFormError('')
    const result = buildMatchPayload({
      matchId: match?.id,
      team,
      date,
      stage,
      kickoffTime,
      opponent,
      periods,
      minutesPerPeriod,
      hasResult,
      goalsFor,
      goalsAgainst,
      hasShootout,
      shootoutFor,
      shootoutAgainst,
      isLiveRecorded,
      editLiveStats,
      playersOnPitch: tournament.playersOnPitch,
      lineupLocked: isLineupLocked,
      entries: playerStats,
    })
    if ('error' in result) {
      setFormError(result.error)
      return
    }
    try {
      await onSave(result.payload)
    } catch (submitError) {
      setFormError(submitError instanceof Error ? submitError.message : 'Impossible d’enregistrer le match.')
    }
  }

  return {
    days,
    playerMap,
    stage, setStage,
    team, setTeam,
    date, setDate,
    kickoffTime, setKickoffTime,
    opponent, setOpponent,
    periods, setPeriods,
    minutesPerPeriod, setMinutesPerPeriod,
    hasResult, setHasResult,
    goalsFor, setGoalsFor,
    goalsAgainst, setGoalsAgainst,
    hasShootout, setHasShootout,
    shootoutFor, setShootoutFor,
    shootoutAgainst, setShootoutAgainst,
    editLiveStats, setEditLiveStats,
    showAllRoster, setShowAllRoster,
    formError,
    visiblePlayerNumbers,
    totalAttributedGoals,
    starterCount,
    playedCount,
    playersOnPitch: tournament.playersOnPitch,
    hasPreviousLineup: !isLineupLocked && Boolean(previousLineup && previousLineup.starters.length > 0),
    isDraw,
    isLiveRecorded,
    isLineupLocked,
    getPlayerStats,
    adjustPlayerStat,
    togglePlayed,
    setPlayerTime,
    plannedSeconds: periods * (Number(minutesPerPeriod) || 0) * 60,
    toggleStarter,
    applyPreviousLineup,
    handleSubmit,
  }
}

export type TournamentMatchForm = ReturnType<typeof useTournamentMatchForm>
