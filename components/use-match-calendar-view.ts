'use client'

import { useEffect, useMemo, useState } from 'react'
import { clampToMatchSeason } from '@/lib/match-season'
import { dateInputValue, groupMatchDays, localToday, matchCardId, matchKey, matchSheetKey } from '@/lib/match-calendar'
import type { MatchSheetEntry } from '@/lib/match-results'

export type MatchCalendarFocus = {
  date: string
  team: 'E1' | 'E2'
  slotColumn: number
  requestId: number
} | null

export type CallupsFocus = { date: string; requestId: number } | null

export type MatchSheetOpenRequest = { key: string; requestId: number } | null

/**
 * Ce qui est affiché dans le calendrier : mois, recherche, journées et matchs dépliés,
 * panneau de convocations ouvert, et défilement vers un match ou des convocations demandés ailleurs.
 */
export function useMatchCalendarView({
  entries,
  ready,
  focusMatch,
  focusCallups,
}: {
  entries: MatchSheetEntry[]
  ready: boolean
  focusMatch: MatchCalendarFocus
  focusCallups: CallupsFocus
}) {
  const [month, setMonth] = useState(clampToMatchSeason(localToday()).slice(0, 7))
  const [opponentSearch, setOpponentSearch] = useState('')
  const [openCallupDate, setOpenCallupDate] = useState('')
  const [expandedDayDate, setExpandedDayDate] = useState<string | null>(null)
  const [expandedMatchKeys, setExpandedMatchKeys] = useState<Set<string>>(() => new Set())
  const [matchSheetOpenRequest, setMatchSheetOpenRequest] = useState<MatchSheetOpenRequest>(null)

  const dayEntries = useMemo(
    () => groupMatchDays(entries, month, opponentSearch),
    [entries, month, opponentSearch],
  )

  const expandMatch = (match: Pick<MatchSheetEntry, 'team' | 'slotColumn'>) => {
    setExpandedMatchKeys((current) => {
      const next = new Set(current)
      next.add(matchKey(match))
      return next
    })
  }

  useEffect(() => {
    if (!focusMatch) return
    const date = dateInputValue(focusMatch.date)
    if (!date) return
    setOpponentSearch('')
    setMonth(date.slice(0, 7))
    setExpandedDayDate(date)
    setExpandedMatchKeys((current) => {
      const next = new Set(current)
      next.add(matchKey(focusMatch))
      return next
    })
  }, [focusMatch])

  useEffect(() => {
    if (!ready || !focusMatch) return
    const date = dateInputValue(focusMatch.date)
    if (
      !date ||
      month !== date.slice(0, 7) ||
      expandedDayDate !== date ||
      !dayEntries.some((day) => day.date === date)
    ) return

    const frame = window.requestAnimationFrame(() => {
      document.getElementById(matchCardId(date, focusMatch))?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    })
    return () => window.cancelAnimationFrame(frame)
  }, [dayEntries, expandedDayDate, focusMatch, month, ready])

  useEffect(() => {
    if (!focusCallups) return
    const date = dateInputValue(focusCallups.date)
    if (!date) return
    setOpponentSearch('')
    setMonth(date.slice(0, 7))
    setExpandedDayDate(date)
    setOpenCallupDate(date)
  }, [focusCallups])

  useEffect(() => {
    if (!focusCallups) return
    const date = dateInputValue(focusCallups.date)
    if (!date || month !== date.slice(0, 7) || expandedDayDate !== date || openCallupDate !== date || !dayEntries.some((day) => day.date === date)) return
    const frame = window.requestAnimationFrame(() => {
      document.getElementById(`callup-panel-${date}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    })
    return () => window.cancelAnimationFrame(frame)
  }, [dayEntries, expandedDayDate, focusCallups, month, openCallupDate])

  const changeMonth = (value: string) => {
    setMonth(value)
    setExpandedDayDate(null)
  }

  const toggleDay = (date: string) => {
    setExpandedDayDate((current) => current === date ? null : date)
  }

  const toggleMatch = (key: string) => {
    setExpandedMatchKeys((current) => {
      const next = new Set(current)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  const toggleCallup = (date: string) => {
    setOpenCallupDate((current) => current === date ? '' : date)
  }

  const closeCallup = () => setOpenCallupDate('')

  /** Ferme le panneau de convocations s'il concerne cette date (journée supprimée). */
  const closeCallupFor = (date: string) => {
    setOpenCallupDate((current) => current === date ? '' : current)
  }

  const requestMatchSheet = (date: string, match: Pick<MatchSheetEntry, 'team' | 'slotColumn'>) => {
    setMatchSheetOpenRequest({ key: matchSheetKey(date, match), requestId: Date.now() })
  }

  /** Depuis les convocations : ferme le panneau, déplie le match et ouvre sa feuille. */
  const openMatchSheetFromCallup = (match: Pick<MatchSheetEntry, 'date' | 'team' | 'slotColumn'>) => {
    const isoDate = dateInputValue(match.date)
    if (!isoDate) return
    setOpenCallupDate('')
    setExpandedDayDate(isoDate)
    expandMatch(match)
    requestMatchSheet(isoDate, match)
  }

  return {
    month,
    changeMonth,
    showMonth: setMonth,
    opponentSearch,
    setOpponentSearch,
    dayEntries,
    expandedDayDate,
    toggleDay,
    expandedMatchKeys,
    toggleMatch,
    openCallupDate,
    toggleCallup,
    closeCallup,
    closeCallupFor,
    matchSheetOpenRequest,
    requestMatchSheet,
    openMatchSheetFromCallup,
  }
}
