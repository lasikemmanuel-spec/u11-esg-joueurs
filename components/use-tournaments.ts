'use client'

import type { TournamentGuest } from '@/lib/tournaments-shared'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { TournamentItem, TournamentMatchFormPayload } from '@/lib/tournament-display'
import { tournamentMatchKey, type TournamentDashboardData } from '@/lib/tournaments-shared'

const TOURNAMENTS_API = '/api/educators/tournaments'

/** Envoie une action à l'API et renvoie sa réponse, ou lève une erreur avec le message du serveur. */
export async function postJson<T extends { error?: string }>(url: string, body: unknown, fallbackError: string) {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const result = (await response.json()) as T
  if (!response.ok) throw new Error(result.error ?? fallbackError)
  return result
}

function errorMessage(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback
}

/**
 * Tournois de l'écran : chargement, état d'enregistrement, message d'erreur et actions
 * sur les tournois et leurs matchs. Chaque action recharge la liste après coup.
 */
export function useTournaments({ refreshToken, onLoadedEmpty }: { refreshToken: number; onLoadedEmpty: () => void }) {
  const [data, setData] = useState<TournamentDashboardData | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const onLoadedEmptyRef = useRef(onLoadedEmpty)
  useEffect(() => {
    onLoadedEmptyRef.current = onLoadedEmpty
  })

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const response = await fetch(TOURNAMENTS_API, { cache: 'no-store' })
      const result = (await response.json()) as TournamentDashboardData & { error?: string }
      if (!response.ok) throw new Error(result.error ?? 'Impossible de charger les tournois.')
      setData(result)
      if (result.tournaments.length === 0) onLoadedEmptyRef.current()
    } catch (loadError) {
      setError(errorMessage(loadError, 'Impossible de charger les tournois.'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load, refreshToken])

  /**
   * Lance une action d'écriture. Avec `showError`, l'erreur s'affiche en haut de l'écran ;
   * sans, elle est relancée pour que la fenêtre ouverte l'affiche.
   */
  const mutate = async (task: () => Promise<void>, showError?: string) => {
    setSaving(true)
    setError('')
    try {
      await task()
    } catch (taskError) {
      if (!showError) throw taskError
      setError(errorMessage(taskError, showError))
    } finally {
      setSaving(false)
    }
  }

  /** Ajoute le match si besoin, puis enregistre ses infos et son résultat. */
  const saveMatch = (tournamentId: string, payload: TournamentMatchFormPayload, onSaved: () => void) => mutate(async () => {
    let matchId = payload.matchId
    if (!matchId) {
      const added = await postJson<{ error?: string; match?: { id: string } }>(TOURNAMENTS_API, {
        action: 'addMatch',
        tournamentId,
        team: payload.team,
        date: payload.date,
        stage: payload.stage,
        kickoffTime: payload.kickoffTime,
        opponent: payload.opponent,
        periods: payload.periods,
        minutesPerPeriod: payload.minutesPerPeriod,
      }, 'Impossible d’ajouter le match.')
      if (!added.match) throw new Error(added.error ?? 'Impossible d’ajouter le match.')
      matchId = added.match.id
    }

    if (payload.matchId || (payload.goalsFor !== null && payload.goalsAgainst !== null) || (payload.starters?.length ?? 0) > 0) {
      await postJson(TOURNAMENTS_API, {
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
        starters: payload.starters,
        substitutes: payload.substitutes,
        players: payload.players,
        editStats: payload.editStats,
      }, 'Impossible d’enregistrer le résultat du match.')
    }

    onSaved()
    await load()
  })

  const saveConvocations = (tournamentId: string, numbers: number[], guests: TournamentGuest[], onSaved: () => void) => mutate(async () => {
    try {
      await postJson(TOURNAMENTS_API, {
        action: 'updateConvocations',
        tournamentId,
        convokedPlayers: numbers,
        guests,
      }, 'Impossible d’enregistrer la sélection.')
      onSaved()
      await load()
    } catch (saveError) {
      throw new Error(errorMessage(saveError, 'Impossible d’enregistrer la sélection.'))
    }
  })

  const removeMatch = (tournamentId: string, matchId: string) => mutate(async () => {
    await postJson(TOURNAMENTS_API, { action: 'deleteMatch', tournamentId, matchId }, 'Impossible de supprimer le match.')
    await load()
  }, 'Impossible de supprimer le match.')

  const removeTournament = (tournamentId: string, onRemoved: () => void) => mutate(async () => {
    await postJson(TOURNAMENTS_API, { action: 'delete', tournamentId }, 'Impossible de supprimer ce tournoi.')
    onRemoved()
    await load()
  }, 'Impossible de supprimer ce tournoi.')

  const setFinished = (tournamentId: string, finished: boolean) => mutate(async () => {
    await postJson(TOURNAMENTS_API, { action: 'setFinished', tournamentId, finished }, 'Impossible de mettre à jour ce tournoi.')
    await load()
  }, 'Impossible de mettre à jour ce tournoi.')

  /** Rattache au tournoi les matchs du calendrier choisis (clés date|équipe|colonne). */
  const attachCalendarMatches = (tournamentId: string, selectedKeys: string[], onAttached: () => void) => {
    if (!selectedKeys.length || !data) return Promise.resolve()
    return mutate(async () => {
      const matches = data.availableMatches.filter((match) => selectedKeys.includes(tournamentMatchKey(match)))
      await postJson(TOURNAMENTS_API, { action: 'addMatches', tournamentId, matches }, 'Impossible d’ajouter ces matchs.')
      onAttached()
      await load()
    }, 'Impossible d’ajouter ces matchs.')
  }

  /** Enregistre la composition du match avant de passer en direct. Sans effacer l'erreur affichée. */
  const saveLineup = async (tournament: TournamentItem, matchId: string, starters: number[], substitutes: number[]) => {
    setSaving(true)
    try {
      await postJson('/api/educators/tournaments/live', {
        action: 'setLineup',
        tournamentId: tournament.id,
        matchId,
        starters,
        substitutes,
      }, 'Impossible d’enregistrer la composition.')
    } finally {
      setSaving(false)
    }
  }

  return {
    data,
    loading,
    saving,
    setSaving,
    error,
    setError,
    load,
    saveMatch,
    saveConvocations,
    removeMatch,
    removeTournament,
    setFinished,
    attachCalendarMatches,
    saveLineup,
  }
}
