'use client'

import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { addDays, formatDate, toDateKey } from '@/lib/team-planning-display'
import type { PlanningEvent, PlanningEventFields } from '@/lib/team-planning-shared'

const EMPTY_DRAFT: PlanningEventFields = {
  date: '',
  endDate: '',
  type: 'training',
  tournamentFormat: '',
  team: 'both',
  title: '',
  meetingTime: '',
  startTime: '',
  endTime: '',
  location: '',
  notes: '',
  status: 'confirmed',
}

function eventFields(event: PlanningEvent): PlanningEventFields {
  return {
    date: event.date,
    endDate: event.endDate,
    type: event.type,
    tournamentFormat: event.tournamentFormat,
    team: event.team,
    title: event.title,
    meetingTime: event.meetingTime,
    startTime: event.startTime,
    endTime: event.endTime,
    location: event.location,
    notes: event.notes,
    status: event.status,
  }
}

/** Formulaire d'ajout ou de modification d'un événement (ou de toute une série). */
export function usePlanningEventForm({
  replaceEvents,
  setNotice,
  setActionError,
}: {
  replaceEvents: (events: PlanningEvent[]) => void
  setNotice: (notice: string) => void
  setActionError: (error: string) => void
}) {
  const [formOpen, setFormOpen] = useState(false)
  const [formMinimized, setFormMinimized] = useState(false)
  const [editingEvent, setEditingEvent] = useState<PlanningEvent | null>(null)
  const [editingSeries, setEditingSeries] = useState(false)
  const [draft, setDraft] = useState<PlanningEventFields>(EMPTY_DRAFT)
  const [repeatWeekly, setRepeatWeekly] = useState(false)
  const [repeatUntil, setRepeatUntil] = useState('')
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')

  const startNewDraft = useCallback(() => {
    const date = toDateKey(new Date())
    setDraft({ ...EMPTY_DRAFT, date, endDate: date })
    setEditingEvent(null)
    setEditingSeries(false)
    setRepeatWeekly(false)
    setRepeatUntil(addDays(date, 28))
  }, [])

  const close = useCallback(() => {
    startNewDraft()
    setFormOpen(false)
    setFormMinimized(false)
    setSaveError('')
    setActionError('')
  }, [setActionError, startNewDraft])

  useEffect(() => {
    if (!formOpen) return
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !saving) close()
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [formOpen, close, saving])

  const show = () => {
    setSaveError('')
    setActionError('')
    setNotice('')
    setFormMinimized(false)
    setFormOpen(true)
  }

  const openNew = () => {
    startNewDraft()
    show()
  }

  const openEdit = (event: PlanningEvent, series = false) => {
    setDraft(eventFields(event))
    setEditingEvent(event)
    setEditingSeries(series && Boolean(event.recurrenceGroupId))
    setRepeatWeekly(false)
    show()
  }

  /** Ferme le formulaire sans rien réinitialiser, pour laisser la place à un autre. */
  const hide = () => {
    setFormOpen(false)
    setFormMinimized(false)
  }

  const updateDraft = <K extends keyof PlanningEventFields>(key: K, value: PlanningEventFields[K]) => {
    setDraft((current) => ({ ...current, [key]: value }))
  }

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSaving(true)
    setSaveError('')
    setNotice('')
    try {
      const response = await fetch('/api/team-planning', {
        method: editingEvent ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(editingEvent
          ? editingSeries
            ? {
                ...draft,
                scope: 'series',
                seriesId: editingEvent.recurrenceGroupId,
              }
            : {
                ...draft,
                id: editingEvent.id,
                recurrenceGroupId: editingEvent.recurrenceGroupId ?? null,
                recurrenceEndDate: editingEvent.recurrenceEndDate ?? null,
              }
          : {
              ...draft,
              recurrence: repeatWeekly ? { frequency: 'weekly', endDate: repeatUntil } : null,
            }),
      })
      const result = await response.json() as { event?: PlanningEvent; events?: PlanningEvent[]; error?: string }
      const savedEvents = result.events ?? (result.event ? [result.event] : [])
      if (!response.ok || savedEvents.length === 0) {
        throw new Error(result.error ?? 'Impossible d’enregistrer cet événement.')
      }
      replaceEvents(savedEvents)
      setActionError('')
      setNotice(
        editingSeries
          ? 'Série modifiée.'
          : editingEvent
            ? 'Événement modifié.'
            : repeatWeekly
              ? `${savedEvents.length} événements hebdomadaires ajoutés jusqu’au ${formatDate(repeatUntil)}. Chaque occurrence reste modifiable séparément.`
              : 'Événement ajouté au planning.',
      )
      setFormOpen(false)
      setFormMinimized(false)
      setEditingEvent(null)
    } catch (cause) {
      setSaveError(cause instanceof Error ? cause.message : 'Impossible d’enregistrer cet événement.')
    } finally {
      setSaving(false)
    }
  }

  return {
    formOpen,
    formMinimized,
    setFormMinimized,
    editingEvent,
    editingSeries,
    draft,
    updateDraft,
    repeatWeekly,
    setRepeatWeekly,
    repeatUntil,
    setRepeatUntil,
    saving,
    saveError,
    openNew,
    openEdit,
    hide,
    close,
    submit,
  }
}

export type PlanningEventForm = ReturnType<typeof usePlanningEventForm>
