'use client'

import { useEffect, useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { draftFromMatchEntry, getMatchDeletionConfirmation, matchKey } from '@/lib/match-calendar'
import {
  createMatchResultDraft,
  saveMatchResultDraft,
  validateMatchResultDraft,
  type MatchResultDraft,
} from '@/lib/match-result-draft'
import type { MatchSheetEntry } from '@/lib/match-results'

/** Ajout, modification et suppression des matchs du calendrier, avec les messages associés. */
export function useMatchResultEditor({
  onSaved,
  onDayDeleted,
}: {
  onSaved: (date: string) => void
  onDayDeleted: (date: string) => void
}) {
  const router = useRouter()
  const [draft, setDraft] = useState<MatchResultDraft>(createMatchResultDraft)
  const [editingSlot, setEditingSlot] = useState<number | null>(null)
  const [open, setOpen] = useState(false)
  const [formMinimized, setFormMinimized] = useState(false)
  const [pending, setPending] = useState(false)
  const [pendingDeletion, setPendingDeletion] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const closeForm = () => {
    setOpen(false)
    setEditingSlot(null)
    setFormMinimized(false)
  }

  useEffect(() => {
    if (!open) return
    const previousOverflow = document.body.style.overflow
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !pending) {
        setOpen(false)
        setEditingSlot(null)
        setFormMinimized(false)
      }
    }
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', closeOnEscape)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', closeOnEscape)
    }
  }, [open, pending])

  const startEdit = (entry: MatchSheetEntry) => {
    setEditingSlot(entry.slotColumn)
    setDraft(draftFromMatchEntry(entry))
    setError('')
    setNotice('')
    setFormMinimized(false)
    setOpen(true)
  }

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const validationError = validateMatchResultDraft(draft)
    if (validationError) {
      setError(validationError)
      return
    }

    setPending(true)
    setError('')
    setNotice('')
    try {
      const result = await saveMatchResultDraft(draft, editingSlot)
      setNotice(editingSlot === null
        ? 'Match ajouté à « ' + result.sheetTitle + ' ».'
        : 'Match mis à jour dans « ' + result.sheetTitle + ' ».')
      onSaved(draft.date)
      closeForm()
      router.refresh()
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Impossible d’enregistrer le match.')
    } finally {
      setPending(false)
    }
  }

  /** Supprime un match, ou toute la journée si aucun match n'est donné. */
  const removeMatch = async (date: string, entry: MatchSheetEntry | undefined, dayMatchCount: number) => {
    if (!window.confirm(getMatchDeletionConfirmation(date, entry, dayMatchCount))) return

    setPendingDeletion(entry ? matchKey(entry) : `day-${date}`)
    setError('')
    setNotice('')
    try {
      const response = await fetch('/api/match-results', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(entry
          ? { scope: 'match', date, team: entry.team, slotColumn: entry.slotColumn }
          : { scope: 'day', date }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error ?? 'Impossible de supprimer le match.')
      setNotice(entry ? 'Match supprimé du calendrier.' : 'Journée supprimée du calendrier.')
      if (!entry) onDayDeleted(date)
      router.refresh()
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'Impossible de supprimer le match.')
    } finally {
      setPendingDeletion(null)
    }
  }

  return {
    draft,
    setDraft,
    editingSlot,
    open,
    formMinimized,
    minimizeForm: () => setFormMinimized(true),
    restoreForm: () => setFormMinimized(false),
    closeForm,
    pending,
    pendingDeletion,
    busy: pending || pendingDeletion !== null,
    error,
    notice,
    startEdit,
    save,
    removeMatch,
  }
}
