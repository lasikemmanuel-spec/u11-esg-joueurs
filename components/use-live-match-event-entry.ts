'use client'

import { useMemo, useState } from 'react'
import type { useLiveMatchSession } from '@/components/use-live-match-session'
import { editLiveEvent } from '@/lib/live-match-controls'
import {
  calculateLiveMatchSummary,
  correctLivePlayingTime,
  getLiveElapsedSeconds,
  getLiveMinute,
  getLiveMinuteAtSecond,
  getLivePlayersAtMinute,
  getLivePlayersOnPitch,
  insertLiveMatchEvent,
  type LiveMatchEvent,
  type LiveMatchSession,
} from '@/lib/live-match-shared'
import type { PublicPlayer } from '@/lib/players'

type LiveSessionState = ReturnType<typeof useLiveMatchSession>

/**
 * Saisie des buts et des remplacements (minute, buteur, passeur, entrant, sortant)
 * et correction d'un événement déjà saisi. Chaque changement est refusé s'il casse
 * la chronologie du match.
 */
export function useLiveMatchEventEntry({
  live,
  players,
  currentMatchMinute,
}: {
  live: LiveSessionState
  players: PublicPlayer[]
  currentMatchMinute: number
}) {
  const { session, now, saving, setError, persistSession } = live
  const [eventMinuteOverride, setEventMinuteOverride] = useState<string | null>(null)
  const [scorerNumber, setScorerNumber] = useState('')
  const [assistNumber, setAssistNumber] = useState('')
  const [playerOut, setPlayerOut] = useState('')
  const [playerIn, setPlayerIn] = useState('')
  const [frozenSecond, setFrozenSecond] = useState<number | null>(null)
  const [editingEventId, setEditingEventId] = useState<string | null>(null)
  const [editingEventMinute, setEditingEventMinute] = useState('')
  const [editingEventScorerNumber, setEditingEventScorerNumber] = useState('')
  const [editingEventAssistNumber, setEditingEventAssistNumber] = useState('')
  /** Changement en cours de correction : heure, sortant, entrant ; et si l'heure a été touchée. */
  const [editingSubstitution, setEditingSubstitution] = useState<{ atSecond: number; playerOut: number; playerIn: number; changed: boolean } | null>(null)

  const eventMinute = session
    ? eventMinuteOverride === null ? currentMatchMinute : Number(eventMinuteOverride)
    : 1
  const elapsedSeconds = session ? getLiveElapsedSeconds(session, now) : 0
  const substitutionSecond = frozenSecond ?? elapsedSeconds
  const substitutionMinute = session ? getLiveMinuteAtSecond(session, substitutionSecond) : 1
  const onPitch = useMemo(
    () => session ? getLivePlayersOnPitch(session) : new Set<number>(),
    [session],
  )
  const activePlayerOptions = useMemo(
    () => players
      .filter((player) => onPitch.has(player.number))
      .map((player) => ({
        value: String(player.number),
        label: player.firstName,
        secondary: player.position,
      })),
    [onPitch, players],
  )
  const assistPlayerOptions = useMemo(
    () => activePlayerOptions.filter((option) => option.value !== scorerNumber),
    [activePlayerOptions, scorerNumber],
  )
  const playersAtSubstitution = useMemo(
    () => session ? getLivePlayersAtMinute(session, substitutionMinute) : new Set<number>(),
    [substitutionMinute, session],
  )
  const benchPlayers = useMemo(
    () => players.filter((player) => session &&
      [...session.starters, ...session.substitutes].includes(player.number) &&
      !playersAtSubstitution.has(player.number),
    ),
    [playersAtSubstitution, players, session],
  )
  const substitutionPitchPlayers = useMemo(
    () => players.filter((player) => playersAtSubstitution.has(player.number)),
    [playersAtSubstitution, players],
  )

  /** Enregistre la session si sa chronologie reste valide ; sinon affiche l'erreur et renvoie false. */
  const persistIfValid = async (nextSession: LiveMatchSession, fallbackError: string) => {
    try {
      calculateLiveMatchSummary(nextSession, now)
    } catch (eventError) {
      setError(eventError instanceof Error ? eventError.message : fallbackError)
      return false
    }
    await persistSession(nextSession)
    return true
  }

  const saveEvent = async (event: LiveMatchEvent) => {
    if (!session) return
    const nextSession = insertLiveMatchEvent(session, event)
    try {
      calculateLiveMatchSummary(nextSession, now)
    } catch (eventError) {
      setError(eventError instanceof Error ? eventError.message : 'Ce changement ne correspond pas à la chronologie du match.')
      throw eventError
    }
    await persistSession(nextSession)
    setEventMinuteOverride(null)
  }

  const isValidEventMinute = () => {
    if (Number.isSafeInteger(eventMinute) && eventMinute >= 1 && eventMinute <= currentMatchMinute) return true
    setError(`Saisis une minute entre 1 et ${currentMatchMinute}.`)
    return false
  }

  const addGoal = async (side: 'for' | 'against') => {
    if (!session) return false
    if (!isValidEventMinute()) return false
    const minute = eventMinute
    const event: LiveMatchEvent = side === 'against'
      ? { id: crypto.randomUUID(), kind: 'goal', side, minute }
      : {
          id: crypto.randomUUID(),
          kind: 'goal',
          side,
          minute,
          ...(scorerNumber ? { scorerNumber: Number(scorerNumber) } : {}),
          ...(assistNumber ? { assistNumber: Number(assistNumber) } : {}),
        }
    await saveEvent(event)
    setScorerNumber('')
    setAssistNumber('')
    return true
  }

  const addSubstitution = async () => {
    if (!session || !playerOut || !playerIn) return false
    await saveEvent({
      id: crypto.randomUUID(),
      kind: 'substitution',
      minute: substitutionMinute,
      atSecond: substitutionSecond,
      playerOut: Number(playerOut),
      playerIn: Number(playerIn),
    })
    setPlayerOut('')
    setPlayerIn('')
    return true
  }

  const changeScorer = (nextScorer: string) => {
    setScorerNumber(nextScorer)
    if (nextScorer && nextScorer === assistNumber) setAssistNumber('')
  }

  // Les joueurs choisis restent sélectionnés s'ils sont encore valides à la nouvelle heure.
  const changeSubstitutionSecond = (second: number) => {
    if (!session) return
    const next = Math.min(elapsedSeconds, Math.max(0, second))
    setFrozenSecond(next)
    const lineup = getLivePlayersAtMinute(session, getLiveMinuteAtSecond(session, next))
    if (playerOut && !lineup.has(Number(playerOut))) setPlayerOut('')
    if (playerIn && lineup.has(Number(playerIn))) setPlayerIn('')
  }

  const cancelEdit = () => {
    setEditingEventId(null)
    setEditingEventMinute('')
    setEditingEventScorerNumber('')
    setEditingEventAssistNumber('')
    setEditingSubstitution(null)
  }

  const startEdit = (event: LiveMatchEvent) => {
    const isGoalFor = event.kind === 'goal' && event.side === 'for'
    setEditingEventId(event.id)
    // Une ancienne saisie à la minute près est proposée à la fin de sa minute, comme elle est comptée.
    setEditingSubstitution(event.kind === 'substitution'
      ? { atSecond: event.atSecond ?? Math.min(elapsedSeconds, event.minute * 60), playerOut: event.playerOut, playerIn: event.playerIn, changed: false }
      : null)
    setEditingEventMinute(String(event.minute))
    setEditingEventScorerNumber(isGoalFor && event.scorerNumber ? String(event.scorerNumber) : '')
    setEditingEventAssistNumber(isGoalFor && event.assistNumber ? String(event.assistNumber) : '')
    setError('')
  }

  const saveEventEdit = async (eventId: string) => {
    if (!session) return
    const substitution = editingSubstitution?.changed
      ? {
          atSecond: Math.min(getLiveElapsedSeconds(session, now), editingSubstitution.atSecond),
          playerOut: editingSubstitution.playerOut,
          playerIn: editingSubstitution.playerIn,
        }
      : undefined
    const minute = substitution ? getLiveMinuteAtSecond(session, substitution.atSecond) : Number(editingEventMinute)
    if (!Number.isSafeInteger(minute) || minute < 1 || minute > getLiveMinute(session, now)) {
      setError(`Saisis une minute entre 1 et ${getLiveMinute(session, now)}.`)
      return
    }
    if (editingEventScorerNumber && editingEventAssistNumber && editingEventScorerNumber === editingEventAssistNumber) {
      setError('Le buteur et le passeur doivent être deux joueurs différents.')
      return
    }
    const nextSession = editLiveEvent(session, eventId, {
      minute,
      scorerNumber: editingEventScorerNumber,
      assistNumber: editingEventAssistNumber,
      substitution,
    })
    if (await persistIfValid(nextSession, 'Cette modification rend la chronologie du match invalide.')) cancelEdit()
  }

  const removeEvent = async (eventId: string) => {
    if (!session) return
    const nextSession = { ...session, events: session.events.filter((event) => event.id !== eventId) }
    await persistIfValid(nextSession, 'Cette suppression rend la chronologie du match invalide.')
  }

  /** Corrige à la main le temps d'un joueur avant validation (null : retour au calcul). */
  const correctPlayingTime = async (number: number, seconds: number | null) => {
    if (!session || session.completed) return
    await persistSession(correctLivePlayingTime(session, number, seconds))
  }

  /** Vide les saisies en cours, par exemple après une réinitialisation du match. */
  const resetEntry = () => {
    setEventMinuteOverride(null)
    setScorerNumber('')
    setAssistNumber('')
    setPlayerOut('')
    setPlayerIn('')
    setFrozenSecond(null)
  }

  const minuteValue = eventMinuteOverride ?? currentMatchMinute

  return {
    onPitch,
    goalEntryProps: {
      currentMatchMinute,
      minuteValue,
      saving,
      scorerNumber,
      assistNumber,
      activePlayerOptions,
      assistPlayerOptions,
      onMinuteChange: setEventMinuteOverride,
      onScorerChange: changeScorer,
      onAssistChange: setAssistNumber,
    },
    substitutionFormProps: {
      elapsedSeconds,
      second: substitutionSecond,
      saving,
      playerOut,
      playerIn,
      pitchPlayers: substitutionPitchPlayers,
      benchPlayers,
      onSecondChange: changeSubstitutionSecond,
      onPlayerOutChange: setPlayerOut,
      onPlayerInChange: setPlayerIn,
      onOpen: () => setFrozenSecond(elapsedSeconds),
      onClose: () => setFrozenSecond(null),
    },
    eventEditing: {
      editingEventId,
      editingEventMinute,
      editingEventScorerNumber,
      editingEventAssistNumber,
      editingSubstitution,
      onEditingSubstitutionChange: (change: Partial<{ atSecond: number; playerOut: number; playerIn: number }>) => {
        setEditingSubstitution((current) => current ? { ...current, ...change, changed: true } : current)
      },
      onEditingMinuteChange: setEditingEventMinute,
      onEditingScorerChange: (number: string) => {
        setEditingEventScorerNumber(number)
        if (number === editingEventAssistNumber) setEditingEventAssistNumber('')
      },
      onEditingAssistChange: setEditingEventAssistNumber,
      onEdit: startEdit,
      onCancelEdit: cancelEdit,
      onSaveMinute: (eventId: string) => void saveEventEdit(eventId).catch(() => undefined),
      onRemove: (eventId: string) => void removeEvent(eventId).catch(() => undefined),
    },
    addGoal,
    addSubstitution,
    correctPlayingTime,
    resetEntry,
  }
}
