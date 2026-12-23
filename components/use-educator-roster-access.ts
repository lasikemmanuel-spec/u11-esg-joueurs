'use client'

import { useCallback, useEffect, useState, type FormEvent } from 'react'
import type { ParentKey, PhoneEditor } from '@/components/educator-roster-dialogs'
import {
  phonesByPlayerNumber,
  type EducatorIdentity,
  type EducatorPlayer,
  type EducatorSessionStatus,
  type PlayerPhones,
} from '@/lib/educator-roster'

/**
 * Connexion à l'espace éducateurs et données privées : joueurs, téléphones des parents
 * (chargement, migration vers le chiffrement, modification) et messages d'erreur ou de réussite.
 */
export function useEducatorRosterAccess({
  initialEducator,
  onSessionStatusChange,
  onEducatorChange,
  onLoginSuccess,
}: {
  initialEducator: EducatorIdentity | null
  onSessionStatusChange?: (status: EducatorSessionStatus) => void
  onEducatorChange?: (educator: EducatorIdentity | null) => void
  onLoginSuccess?: () => void
}) {
  const [players, setPlayers] = useState<EducatorPlayer[]>([])
  const [educator, setEducator] = useState<EducatorIdentity | null>(initialEducator)
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [phones, setPhones] = useState<Record<number, PlayerPhones>>({})
  const [phoneEditor, setPhoneEditor] = useState<PhoneEditor | null>(null)
  const [migrationRequired, setMigrationRequired] = useState(false)
  const [migrationBackupConfirmed, setMigrationBackupConfirmed] = useState(false)
  const [sessionChecked, setSessionChecked] = useState(Boolean(initialEducator))
  const [requestPending, setRequestPending] = useState(false)
  const [authError, setAuthError] = useState('')
  const [notice, setNotice] = useState('')

  const loadPrivatePlayers = useCallback(async () => {
    const response = await fetch('/api/educators/players', { cache: 'no-store' })
    const result = await response.json()
    if (response.status === 401) {
      onSessionStatusChange?.('unauthenticated')
      setEducator(null)
      onEducatorChange?.(null)
      setPlayers([])
      setPhones({})
      setPhoneEditor(null)
      return
    }
    if (!response.ok) throw new Error(result.error ?? 'Impossible de charger les joueurs.')
    setPlayers(result.players as EducatorPlayer[])
  }, [onEducatorChange, onSessionStatusChange])

  const loadPhoneContacts = useCallback(async () => {
    setRequestPending(true)
    setAuthError('')
    try {
      const response = await fetch('/api/educators/contacts', { cache: 'no-store' })
      const result = await response.json()
      if (response.status === 401) {
        onSessionStatusChange?.('unauthenticated')
        setEducator(null)
        onEducatorChange?.(null)
        setPhones({})
        setPhoneEditor(null)
        setPlayers([])
        return
      }
      if (response.status === 409 && result.migrationRequired) {
        onSessionStatusChange?.('authenticated')
        setEducator(result.educator)
        onEducatorChange?.(result.educator)
        setPhones({})
        setPhoneEditor(null)
        setMigrationRequired(true)
        return
      }
      if (!response.ok) throw new Error(result.error ?? 'Impossible de charger les coordonnées.')

      onSessionStatusChange?.('authenticated')
      setEducator(result.educator)
      onEducatorChange?.(result.educator)
      setPhones(phonesByPlayerNumber(result.phones))
      setMigrationRequired(false)
    } catch (error) {
      onSessionStatusChange?.(initialEducator ? 'authenticated' : 'unavailable')
      const message = error instanceof Error ? error.message : 'Impossible de charger les coordonnées.'
      setAuthError(initialEducator
        ? `Votre session reste active, mais les téléphones ne sont pas disponibles. Les données des joueurs sont chargées séparément. (${message})`
        : message)
    } finally {
      setRequestPending(false)
      setSessionChecked(true)
    }
  }, [initialEducator, onEducatorChange, onSessionStatusChange])

  useEffect(() => {
    if (initialEducator) {
      setEducator(initialEducator)
      setSessionChecked(true)
    }
    void loadPhoneContacts()
    void loadPrivatePlayers().catch((error) => {
      const message = error instanceof Error ? error.message : 'Impossible de charger les données des joueurs.'
      setAuthError(message)
    })
  }, [initialEducator, loadPhoneContacts, loadPrivatePlayers])

  const login = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setRequestPending(true)
    setAuthError('')
    try {
      const response = await fetch('/api/educators/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password, rememberMe: true }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error ?? 'Connexion impossible.')
      setEducator(result.educator)
      onEducatorChange?.(result.educator)
      setPassword('')
      window.dispatchEvent(new Event('educator-session-changed'))
      await loadPhoneContacts()
      void loadPrivatePlayers().catch((error) => {
        setAuthError(error instanceof Error ? error.message : 'Impossible de charger les données des joueurs.')
      })
      onLoginSuccess?.()
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : 'Connexion impossible.')
    } finally {
      setRequestPending(false)
    }
  }

  const migratePhones = async () => {
    setRequestPending(true)
    setAuthError('')
    try {
      const response = await fetch('/api/educators/contacts/migrate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ backupConfirmed: migrationBackupConfirmed }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error ?? 'Migration impossible.')
      setNotice(`Téléphones chiffrés et synchronisés dans les deux onglets. ${result.migratedCount} nouveau(x) numéro(s) importé(s).`)
      await loadPhoneContacts()
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : 'Migration impossible.')
    } finally {
      setRequestPending(false)
    }
  }

  const openPhoneEditor = (player: EducatorPlayer) => {
    setPhoneEditor({ number: player.number, name: player.firstName, parent: null, value: '' })
    setAuthError('')
  }

  const selectPhoneParent = (parent: ParentKey) => {
    if (!phoneEditor) return
    const contacts = phones[phoneEditor.number]
    setPhoneEditor({
      ...phoneEditor,
      parent,
      value: parent === 'father' ? contacts?.fatherPhone ?? '' : contacts?.motherPhone ?? '',
    })
  }

  const setPhoneValue = (value: string) => {
    setPhoneEditor((current) => current ? { ...current, value } : current)
  }

  const resetPhoneParent = () => {
    setPhoneEditor((current) => current ? { ...current, parent: null, value: '' } : current)
  }

  const savePhone = async () => {
    if (!phoneEditor?.parent) return
    setRequestPending(true)
    setAuthError('')
    setNotice('')
    try {
      const response = await fetch('/api/educators/contacts', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          number: phoneEditor.number,
          parent: phoneEditor.parent,
          phone: phoneEditor.value,
        }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error ?? 'Enregistrement impossible.')
      await loadPhoneContacts()
      setPhoneEditor(null)
      setNotice('Téléphone chiffré et synchronisé dans les deux onglets.')
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : 'Enregistrement impossible.')
    } finally {
      setRequestPending(false)
    }
  }

  return {
    players,
    educator,
    phones,
    sessionChecked,
    requestPending,
    authError,
    notice,
    loadPhoneContacts,
    loginForm: { username, setUsername, password, setPassword, submit: login },
    migration: {
      required: migrationRequired,
      backupConfirmed: migrationBackupConfirmed,
      setBackupConfirmed: setMigrationBackupConfirmed,
      run: migratePhones,
    },
    phoneEditing: {
      editor: phoneEditor,
      open: openPhoneEditor,
      close: () => setPhoneEditor(null),
      selectParent: selectPhoneParent,
      setValue: setPhoneValue,
      resetParent: resetPhoneParent,
      save: savePhone,
    },
  }
}
