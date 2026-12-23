'use client'

import { useCallback, useState } from 'react'
import type { DirectoryView, EducatorRole } from '@/lib/educator-roster'

/** Onglet de l'annuaire, recherche et demandes d'ajout d'un éducateur ou d'un compte. */
export function useDirectoryNavigation(role: EducatorRole | undefined) {
  const [query, setQuery] = useState('')
  const [view, setView] = useState<DirectoryView>('players')
  const [addProfileChooserOpen, setAddProfileChooserOpen] = useState(false)
  const [educatorAddRequest, setEducatorAddRequest] = useState(0)
  const [accountAddRequest, setAccountAddRequest] = useState(0)

  const showView = (next: DirectoryView) => {
    setEducatorAddRequest(0)
    setAccountAddRequest(0)
    setView(next)
  }

  /** Un administrateur choisit quoi ajouter ; un éducateur ajoute directement un éducateur. */
  const requestAddProfile = () => {
    if (role === 'admin') {
      setAddProfileChooserOpen(true)
      return
    }
    if (role === 'educator') {
      setQuery('')
      setView('educators')
      setEducatorAddRequest((request) => request + 1)
    }
  }

  const chooseAddProfile = (type: 'educators' | 'accounts') => {
    setAddProfileChooserOpen(false)
    setQuery('')
    setView(type)
    if (type === 'educators') setEducatorAddRequest((request) => request + 1)
    else setAccountAddRequest((request) => request + 1)
  }

  const acknowledgeEducatorAddRequest = useCallback(() => setEducatorAddRequest(0), [])
  const acknowledgeAccountAddRequest = useCallback(() => setAccountAddRequest(0), [])

  return {
    query,
    setQuery,
    searching: Boolean(query.trim()),
    view,
    showView,
    addProfileChooserOpen,
    closeAddProfileChooser: () => setAddProfileChooserOpen(false),
    requestAddProfile,
    chooseAddProfile,
    educatorAddRequest,
    acknowledgeEducatorAddRequest,
    accountAddRequest,
    acknowledgeAccountAddRequest,
  }
}
