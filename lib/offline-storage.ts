'use client'

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { LiveMatchSession } from '@/lib/live-match-shared'

export type OfflinePendingLiveMatch = {
  key: string
  action: 'save' | 'finalize' | 'reset'
  session: LiveMatchSession
  queuedAt: number
}

export type OfflinePendingAttendance = {
  date: string
  entries: Array<{ number: number; status: string }>
  queuedAt: number
}

export type OfflinePendingLineup = {
  key: string
  date: string
  team: 'E1' | 'E2'
  slotColumn: number
  starters: number[]
  substitutes: number[]
  queuedAt: number
}

export type MatchLineupData = {
  date: string
  team: 'E1' | 'E2'
  slotColumn: number
  starters: number[]
  substitutes: number[]
}

const RETRY_INTERVAL_MS = 20_000
const STORAGE_PREFIX = 'esg_offline_'
const ACTIVE_ACCOUNT_KEY = `${STORAGE_PREFIX}active_account`
const UNASSIGNED_PREFIX = `${STORAGE_PREFIX}unassigned_`
const PENDING_LIVE_SUFFIX = 'pending_live_'
const PENDING_ATTENDANCE_SUFFIX = 'pending_att_'
const PENDING_LINEUP_SUFFIX = 'pending_lineup_'
const LIVE_SESSION_SUFFIX = 'live_session_'
const LIVE_BASE_SUFFIX = 'live_base_'
export const LIVE_SYNCED_EVENT = 'esg-live-synced'
const ATTENDANCE_SUFFIX = 'attendance_'
const LINEUPS_CACHE_SUFFIX = 'all_lineups'
const LEGACY_PENDING_PREFIXES = [
  `${STORAGE_PREFIX}pending_live_`,
  `${STORAGE_PREFIX}pending_att_`,
  `${STORAGE_PREFIX}pending_lineup_`,
]
const LEGACY_DATA_PREFIXES = [
  ...LEGACY_PENDING_PREFIXES,
  `${STORAGE_PREFIX}live_session_`,
  `${STORAGE_PREFIX}attendance_`,
  `${STORAGE_PREFIX}all_lineups`,
]

export function liveMatchKey(match: { date: string; team: string; slotColumn: number; tournamentMatchId?: string }) {
  if (match.tournamentMatchId) {
    return `tournament_${match.tournamentMatchId}`
  }
  const normalizedDate = match.date.replace(/[/. ]/g, '-')
  return `${normalizedDate}_${match.team}_${match.slotColumn}`
}

function safeGetItem(key: string): string | null {
  if (typeof window === 'undefined') return null
  try {
    return window.localStorage.getItem(key)
  } catch {
    return null
  }
}

function normalizeAccount(username: string) {
  return username.trim().toLocaleLowerCase('fr-FR')
}

export function getOfflineStorageAccount() {
  return safeGetItem(ACTIVE_ACCOUNT_KEY)
}

export function setOfflineStorageAccount(username: string | null) {
  const account = username ? normalizeAccount(username) : ''
  if (account) safeSetItem(ACTIVE_ACCOUNT_KEY, account)
  else safeRemoveItem(ACTIVE_ACCOUNT_KEY)
}

function getAccountStoragePrefix() {
  const account = getOfflineStorageAccount()
  return account
    ? `${STORAGE_PREFIX}account_${encodeURIComponent(account)}_`
    : UNASSIGNED_PREFIX
}

function scopedKey(suffix: string, key = '') {
  return `${getAccountStoragePrefix()}${suffix}${key}`
}

function safeSetItem(key: string, value: string): boolean {
  if (typeof window === 'undefined') return false
  try {
    window.localStorage.setItem(key, value)
    notifyListeners()
    return true
  } catch {
    return false
  }
}

function safeRemoveItem(key: string): boolean {
  if (typeof window === 'undefined') return false
  try {
    window.localStorage.removeItem(key)
    notifyListeners()
    return true
  } catch {
    return false
  }
}

// Système de notification d'événements pour mettre à jour les hooks React
const listeners = new Set<() => void>()
function notifyListeners() {
  for (const listener of listeners) {
    listener()
  }
}

function subscribe(callback: () => void) {
  listeners.add(callback)
  const onStorage = (event: StorageEvent) => {
    if (event.key?.startsWith(STORAGE_PREFIX) || event.key === null) callback()
  }
  if (typeof window !== 'undefined') window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(callback)
    if (typeof window !== 'undefined') window.removeEventListener('storage', onStorage)
  }
}

/* =========================================================================
 * 1. Live Match
 * ========================================================================= */

export function saveOfflineLiveMatch(session: LiveMatchSession): void {
  const key = scopedKey(LIVE_SESSION_SUFFIX, liveMatchKey(session))
  safeSetItem(key, JSON.stringify(session))
}

export function getOfflineLiveMatch(
  date: string,
  team: string,
  slotColumn: number,
  tournamentMatchId?: string,
): LiveMatchSession | null {
  const key = scopedKey(LIVE_SESSION_SUFFIX, liveMatchKey({ date, team, slotColumn, tournamentMatchId }))
  const data = safeGetItem(key)
  if (!data) return null
  try {
    return JSON.parse(data) as LiveMatchSession
  } catch {
    return null
  }
}

/** Dernière version du serveur dont part la session affichée : elle permet de fusionner deux saisies. */
export function saveLiveBase(session: LiveMatchSession): void {
  safeSetItem(scopedKey(LIVE_BASE_SUFFIX, liveMatchKey(session)), JSON.stringify(session))
}

export function getLiveBase(key: string): LiveMatchSession | undefined {
  const data = safeGetItem(scopedKey(LIVE_BASE_SUFFIX, key))
  if (!data) return undefined
  try {
    return JSON.parse(data) as LiveMatchSession
  } catch {
    return undefined
  }
}

export type LiveSyncedDetail = { key: string; session: LiveMatchSession; error: string }

export function queuePendingLiveMatch(
  session: LiveMatchSession,
  action: 'save' | 'finalize' | 'reset' = 'save',
): void {
  const matchKey = liveMatchKey(session)
  const item: OfflinePendingLiveMatch = {
    key: matchKey,
    action,
    session,
    queuedAt: Date.now(),
  }
  safeSetItem(scopedKey(PENDING_LIVE_SUFFIX, matchKey), JSON.stringify(item))
  saveOfflineLiveMatch(session)
}

export function getPendingLiveMatches(): OfflinePendingLiveMatch[] {
  if (typeof window === 'undefined') return []
  const items: OfflinePendingLiveMatch[] = []
  try {
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i)
      if (key?.startsWith(scopedKey(PENDING_LIVE_SUFFIX))) {
        const raw = window.localStorage.getItem(key)
        if (raw) {
          items.push(JSON.parse(raw) as OfflinePendingLiveMatch)
        }
      }
    }
  } catch {
    // Erreur silencieuse
  }
  return items.sort((a, b) => a.queuedAt - b.queuedAt)
}

export function getPendingLiveMatch(key: string): OfflinePendingLiveMatch | null {
  return getPendingLiveMatches().find((item) => item.key === key) ?? null
}

/**
 * Session à afficher tant qu'une saisie du match n'est pas partie : elle est plus à jour que le serveur.
 * Un match validé entre-temps l'emporte, sauf si c'est une réinitialisation qui attend.
 */
export function getUnsentLiveSession(key: string, remote?: LiveMatchSession | null): LiveMatchSession | null {
  const pending = getPendingLiveMatch(key)
  if (!pending || (remote?.completed && pending.action !== 'reset')) return null
  return pending.session
}

/** Abandonne les saisies en direct non envoyées : l'écran reprend alors la version du serveur. */
export function discardPendingLiveMatches(): void {
  for (const item of getPendingLiveMatches()) {
    safeRemoveItem(scopedKey(LIVE_SESSION_SUFFIX, item.key))
    safeRemoveItem(scopedKey(LIVE_BASE_SUFFIX, item.key))
    removePendingLiveMatch(item.key)
  }
}

/** Après un envoi, ne retire la saisie que si aucune plus récente ne l'a remplacée entre-temps. */
function removeIfUnchanged(storageKey: string, queuedAt: number) {
  const raw = safeGetItem(storageKey)
  if (!raw) return
  try {
    if ((JSON.parse(raw) as { queuedAt?: number }).queuedAt !== queuedAt) return
  } catch {
    return
  }
  safeRemoveItem(storageKey)
}

export function removePendingLiveMatch(key: string): void {
  safeRemoveItem(scopedKey(PENDING_LIVE_SUFFIX, key))
}

/* =========================================================================
 * 2. Training Attendance
 * ========================================================================= */

export function saveOfflineAttendance(
  date: string,
  entries: Array<{ number: number; status: string }>,
): void {
  safeSetItem(scopedKey(ATTENDANCE_SUFFIX, date), JSON.stringify(entries))
}

export function getOfflineAttendance(
  date: string,
): Array<{ number: number; status: string }> | null {
  const raw = safeGetItem(scopedKey(ATTENDANCE_SUFFIX, date))
  if (!raw) return null
  try {
    return JSON.parse(raw) as Array<{ number: number; status: string }>
  } catch {
    return null
  }
}

export function queuePendingAttendance(
  date: string,
  entries: Array<{ number: number; status: string }>,
): void {
  const item: OfflinePendingAttendance = {
    date,
    entries,
    queuedAt: Date.now(),
  }
  safeSetItem(scopedKey(PENDING_ATTENDANCE_SUFFIX, date), JSON.stringify(item))
  saveOfflineAttendance(date, entries)
}

export function getPendingAttendances(): OfflinePendingAttendance[] {
  if (typeof window === 'undefined') return []
  const items: OfflinePendingAttendance[] = []
  try {
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i)
      if (key?.startsWith(scopedKey(PENDING_ATTENDANCE_SUFFIX))) {
        const raw = window.localStorage.getItem(key)
        if (raw) {
          items.push(JSON.parse(raw) as OfflinePendingAttendance)
        }
      }
    }
  } catch {
    // Erreur silencieuse
  }
  return items.sort((a, b) => a.queuedAt - b.queuedAt)
}

export function removePendingAttendance(date: string): void {
  safeRemoveItem(scopedKey(PENDING_ATTENDANCE_SUFFIX, date))
}

/* =========================================================================
 * 3. Match Lineups
 * ========================================================================= */

export function saveOfflineLineups(lineups: MatchLineupData[]): void {
  safeSetItem(scopedKey(LINEUPS_CACHE_SUFFIX), JSON.stringify(lineups))
}

export function getOfflineLineups(): MatchLineupData[] | null {
  const raw = safeGetItem(scopedKey(LINEUPS_CACHE_SUFFIX))
  if (!raw) return null
  try {
    return JSON.parse(raw) as MatchLineupData[]
  } catch {
    return null
  }
}

export function queuePendingLineup(lineup: MatchLineupData): void {
  const key = `${lineup.date}_${lineup.team}_${lineup.slotColumn}`
  const item: OfflinePendingLineup = {
    key,
    ...lineup,
    queuedAt: Date.now(),
  }
  safeSetItem(scopedKey(PENDING_LINEUP_SUFFIX, key), JSON.stringify(item))

  // Mettre à jour aussi le cache complet des compositions
  const existing = getOfflineLineups() ?? []
  const next = [
    ...existing.filter((item) => !(item.date === lineup.date && item.team === lineup.team && item.slotColumn === lineup.slotColumn)),
    lineup,
  ]
  saveOfflineLineups(next)
}

export function getPendingLineups(): OfflinePendingLineup[] {
  if (typeof window === 'undefined') return []
  const items: OfflinePendingLineup[] = []
  try {
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i)
      if (key?.startsWith(scopedKey(PENDING_LINEUP_SUFFIX))) {
        const raw = window.localStorage.getItem(key)
        if (raw) {
          items.push(JSON.parse(raw) as OfflinePendingLineup)
        }
      }
    }
  } catch {
    // Erreur silencieuse
  }
  return items.sort((a, b) => a.queuedAt - b.queuedAt)
}

export function removePendingLineup(key: string): void {
  safeRemoveItem(scopedKey(PENDING_LINEUP_SUFFIX, key))
}

/* =========================================================================
 * 4. Compteurs & Synchronisation globale
 * ========================================================================= */

export function getTotalPendingOfflineCount(): number {
  if (typeof window === 'undefined') return 0
  return (
    getPendingLiveMatches().length +
    getPendingAttendances().length +
    getPendingLineups().length +
    getLegacyPendingOfflineCount()
  )
}

export function getLegacyPendingOfflineCount() {
  if (typeof window === 'undefined') return 0
  let count = 0
  try {
    for (let index = 0; index < window.localStorage.length; index += 1) {
      const key = window.localStorage.key(index)
      if (key && LEGACY_PENDING_PREFIXES.some((prefix) => key.startsWith(prefix))) count += 1
    }
  } catch {
    return 0
  }
  return count
}

export function claimLegacyOfflineData() {
  if (typeof window === 'undefined' || !getOfflineStorageAccount()) return 0
  const accountPrefix = getAccountStoragePrefix()
  let claimed = 0
  try {
    for (let index = window.localStorage.length - 1; index >= 0; index -= 1) {
      const key = window.localStorage.key(index)
      if (!key || !LEGACY_DATA_PREFIXES.some((prefix) => key.startsWith(prefix))) continue
      const value = window.localStorage.getItem(key)
      if (value === null) continue
      const scopedKey = `${accountPrefix}${key.slice(STORAGE_PREFIX.length)}`
      if (window.localStorage.getItem(scopedKey) !== null) continue
      window.localStorage.setItem(scopedKey, value)
      claimed += 1
      window.localStorage.removeItem(key)
    }
  } catch {
    // Garde les saisies restantes pour une nouvelle tentative.
  }
  notifyListeners()
  return claimed
}

export async function syncAllPendingData(): Promise<{
  synced: number
  failed: number
  errors: string[]
}> {
  if (typeof window === 'undefined' || !navigator.onLine) {
    return { synced: 0, failed: 0, errors: ['Appareil hors ligne.'] }
  }

  const pendingCount = getTotalPendingOfflineCount()
  try {
    const sessionResponse = await fetch('/api/educators/session', { cache: 'no-store' })
    if (sessionResponse.status === 401) {
      return { synced: 0, failed: pendingCount, errors: ['Reconnecte-toi à ton compte éducateur pour envoyer ces saisies.'] }
    }
    if (!sessionResponse.ok) {
      return { synced: 0, failed: pendingCount, errors: ['Impossible de vérifier la session éducateur. Réessaie plus tard.'] }
    }
    const session = await sessionResponse.json() as { educator?: { role?: string; username?: string } }
    if (session.educator?.role === 'reader') {
      return { synced: 0, failed: pendingCount, errors: ['Un compte en lecture seule ne peut pas synchroniser les saisies.'] }
    }
    const activeAccount = getOfflineStorageAccount()
    if (
      !session.educator?.username ||
      !activeAccount ||
      normalizeAccount(session.educator.username) !== activeAccount
    ) {
      return { synced: 0, failed: pendingCount, errors: ['Ces saisies appartiennent à un autre compte. Reconnecte-toi avec le compte qui les a enregistrées.'] }
    }
    if (getLegacyPendingOfflineCount() > 0) {
      return { synced: 0, failed: pendingCount, errors: ['Des saisies d’une ancienne version ne sont pas encore associées à un compte. Associe-les au compte qui les a enregistrées avant de les envoyer.'] }
    }
  } catch {
    return { synced: 0, failed: pendingCount, errors: ['Impossible de joindre le serveur. Les saisies restent sur cet appareil.'] }
  }

  let synced = 0
  let failed = 0
  const errors: string[] = []

  // 1. Sync Live Matches
  const pendingLive = getPendingLiveMatches()
  for (const item of pendingLive) {
    try {
      const base = getLiveBase(item.key)
      const isTournament = Boolean(item.session.tournamentId && item.session.tournamentMatchId)
      const response = await fetch(
        isTournament ? '/api/educators/tournaments/live' : '/api/educators/live-match',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(
            isTournament
              ? {
                  action: item.action,
                  tournamentId: item.session.tournamentId,
                  matchId: item.session.tournamentMatchId,
                  session: item.session,
                  base,
                }
              : { action: item.action, session: item.session, base },
          ),
        },
      )
      const body = (await response.json().catch(() => ({}))) as { error?: string; session?: LiveMatchSession }
      // Un refus accompagné d'une session signifie que les saisies sont fusionnées sur le serveur.
      const mergedRefusal = response.status === 409 && Boolean(body.session)
      if (!response.ok && !mergedRefusal) throw new Error(body.error ?? `Erreur serveur (${response.status})`)
      removeIfUnchanged(scopedKey(PENDING_LIVE_SUFFIX, item.key), item.queuedAt)
      if (body.session && !getPendingLiveMatch(item.key)) {
        saveLiveBase(body.session)
        saveOfflineLiveMatch(body.session)
        window.dispatchEvent?.(new CustomEvent<LiveSyncedDetail>(LIVE_SYNCED_EVENT, {
          detail: { key: item.key, session: body.session, error: mergedRefusal ? body.error ?? '' : '' },
        }))
      }
      if (mergedRefusal) throw new Error(body.error)
      synced += 1
    } catch (cause) {
      failed += 1
      errors.push(`Match direct (${item.key}) : ${cause instanceof Error ? cause.message : 'Échec'}`)
    }
  }

  // 2. Sync Training Attendances
  const pendingAttendance = getPendingAttendances()
  for (const item of pendingAttendance) {
    try {
      const response = await fetch('/api/educators/training-attendance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ date: item.date, entries: item.entries }),
      })
      if (!response.ok) {
        const body = (await response.json().catch(() => ({}))) as { error?: string }
        throw new Error(body.error ?? `Erreur serveur (${response.status})`)
      }
      removeIfUnchanged(scopedKey(PENDING_ATTENDANCE_SUFFIX, item.date), item.queuedAt)
      synced += 1
    } catch (cause) {
      failed += 1
      errors.push(`Présences (${item.date}) : ${cause instanceof Error ? cause.message : 'Échec'}`)
    }
  }

  // 3. Sync Lineups
  const pendingLineups = getPendingLineups()
  for (const item of pendingLineups) {
    try {
      const response = await fetch('/api/educators/match-lineups', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          date: item.date,
          team: item.team,
          slotColumn: item.slotColumn,
          starters: item.starters,
          substitutes: item.substitutes,
        }),
      })
      if (!response.ok) {
        const body = (await response.json().catch(() => ({}))) as { error?: string }
        throw new Error(body.error ?? `Erreur serveur (${response.status})`)
      }
      removeIfUnchanged(scopedKey(PENDING_LINEUP_SUFFIX, item.key), item.queuedAt)
      synced += 1
    } catch (cause) {
      failed += 1
      errors.push(`Feuille de match (${item.key}) : ${cause instanceof Error ? cause.message : 'Échec'}`)
    }
  }

  notifyListeners()
  return { synced, failed, errors }
}

/* =========================================================================
 * 5. React Hook useOnlineStatus
 * ========================================================================= */

function getOnlineSnapshot() {
  return typeof navigator !== 'undefined' ? navigator.onLine : true
}

function getPendingCountSnapshot() {
  return getTotalPendingOfflineCount()
}

export function useOnlineStatus() {
  const isOnline = useSyncExternalStore(
    (callback) => {
      window.addEventListener('online', callback)
      window.addEventListener('offline', callback)
      return () => {
        window.removeEventListener('online', callback)
        window.removeEventListener('offline', callback)
      }
    },
    getOnlineSnapshot,
    () => true,
  )

  const pendingCount = useSyncExternalStore(
    subscribe,
    getPendingCountSnapshot,
    () => 0,
  )
  const activeAccount = useSyncExternalStore(
    subscribe,
    getOfflineStorageAccount,
    () => null,
  )
  const legacyPendingCount = useSyncExternalStore(
    subscribe,
    getLegacyPendingOfflineCount,
    () => 0,
  )

  const [syncing, setSyncing] = useState(false)
  const [syncResult, setSyncResult] = useState<{
    synced: number
    failed: number
    errors: string[]
  } | null>(null)
  const [sessionRevision, setSessionRevision] = useState(0)
  const syncingRef = useRef(false)

  useEffect(() => {
    const onSessionChange = () => setSessionRevision((revision) => revision + 1)
    window.addEventListener('educator-session-changed', onSessionChange)
    return () => window.removeEventListener('educator-session-changed', onSessionChange)
  }, [])

  const runSync = useCallback(async () => {
    if (syncingRef.current || !isOnline) return undefined
    syncingRef.current = true
    setSyncing(true)
    try {
      const result = await syncAllPendingData()
      setSyncResult(result)
      return result
    } finally {
      syncingRef.current = false
      setSyncing(false)
    }
  }, [isOnline])

  // Auto-sync quand la connexion revient et qu'il y a des données en attente
  useEffect(() => {
    if (isOnline && pendingCount > 0) void runSync()
  }, [isOnline, pendingCount, activeAccount, sessionRevision, runSync])

  // Un réseau faible ne fait pas passer le téléphone « hors ligne » : sans nouvel essai
  // régulier, l'envoi ne repartirait jamais tout seul.
  useEffect(() => {
    if (!isOnline || pendingCount === 0) return
    const timer = window.setInterval(() => { void runSync() }, RETRY_INTERVAL_MS)
    return () => window.clearInterval(timer)
  }, [isOnline, pendingCount, runSync])

  const triggerSync = async () => {
    return runSync()
  }

  return {
    isOnline,
    pendingCount,
    activeAccount,
    legacyPendingCount,
    syncing,
    syncResult,
    triggerSync,
  }
}
