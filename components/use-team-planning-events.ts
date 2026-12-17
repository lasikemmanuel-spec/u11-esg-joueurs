'use client'

import { useCallback, useEffect, useState } from 'react'
import { formatDate, sortEvents } from '@/lib/team-planning-display'
import type { PlanningCardEvent } from '@/lib/team-planning-match-events'
import type { PlanningEvent } from '@/lib/team-planning-shared'

type PlanningSaveResult = { event?: PlanningEvent; events?: PlanningEvent[]; error?: string }

/** Événements de l'agenda : chargement, messages et actions rapides (suppression, annulation de série). */
export function useTeamPlanningEvents() {
  const [events, setEvents] = useState<PlanningEvent[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [notice, setNotice] = useState('')
  const [actionError, setActionError] = useState('')
  const [pendingSeriesId, setPendingSeriesId] = useState('')
  const [pendingDeleteId, setPendingDeleteId] = useState('')

  const loadEvents = useCallback(async () => {
    setLoading(true)
    setLoadError('')
    try {
      const response = await fetch('/api/team-planning', { cache: 'no-store' })
      const result = await response.json() as { events?: PlanningEvent[]; error?: string }
      if (!response.ok) throw new Error(result.error ?? 'Impossible de charger le planning.')
      setEvents(result.events ?? [])
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Impossible de charger le planning.'
      setLoadError(message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadEvents()
  }, [loadEvents])

  const replaceEvents = useCallback((savedEvents: PlanningEvent[]) => {
    const savedIds = new Set(savedEvents.map((event) => event.id))
    setEvents((current) => sortEvents([
      ...current.filter((item) => !savedIds.has(item.id)),
      ...savedEvents,
    ]))
  }, [])

  const cancelSeries = async (event: PlanningEvent) => {
    if (!event.recurrenceGroupId) return
    if (!window.confirm(`Annuler toutes les occurrences de « ${event.title} » ?`)) return

    setPendingSeriesId(event.recurrenceGroupId)
    setActionError('')
    setNotice('')
    try {
      const response = await fetch('/api/team-planning', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...event,
          scope: 'series',
          seriesId: event.recurrenceGroupId,
          status: 'cancelled',
        }),
      })
      const result = await response.json() as PlanningSaveResult
      const savedEvents = result.events ?? (result.event ? [result.event] : [])
      if (!response.ok || savedEvents.length === 0) {
        throw new Error(result.error ?? 'Impossible d’annuler cette série.')
      }
      replaceEvents(savedEvents)
      setNotice(`Série annulée : ${savedEvents.length} événement(s).`)
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : 'Impossible d’annuler cette série.')
    } finally {
      setPendingSeriesId('')
    }
  }

  /** Supprime un seul événement ; pour une série, les autres dates sont conservées. */
  const deleteEvent = async (event: PlanningCardEvent) => {
    const confirmation = event.recurrenceGroupId
      ? `Supprimer uniquement la séance « ${event.title} » du ${formatDate(event.date)} ? Les autres dates de la série seront conservées.`
      : `Supprimer « ${event.title} » du ${formatDate(event.date)} ?`
    if (!window.confirm(confirmation)) return

    setPendingDeleteId(event.id)
    setActionError('')
    setNotice('')
    try {
      const response = await fetch('/api/team-planning', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ scope: 'event', id: event.id }),
      })
      const result = await response.json() as { deletedEvent?: PlanningEvent; error?: string }
      if (!response.ok || !result.deletedEvent) {
        throw new Error(result.error ?? 'Impossible de supprimer les événements futurs.')
      }
      setEvents((current) => current.filter((item) => item.id !== result.deletedEvent?.id))
      setNotice('Événement supprimé du planning.')
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : 'Impossible de supprimer les événements futurs.')
    } finally {
      setPendingDeleteId('')
    }
  }

  return {
    events,
    loading,
    loadError,
    notice,
    setNotice,
    actionError,
    setActionError,
    pendingSeriesId,
    pendingDeleteId,
    loadEvents,
    replaceEvents,
    cancelSeries,
    deleteEvent,
  }
}
