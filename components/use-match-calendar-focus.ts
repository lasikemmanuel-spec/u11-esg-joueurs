'use client'

import { useEffect, useRef, useState } from 'react'
import type { MatchSheetEntry } from '@/lib/match-results'

type Team = 'E1' | 'E2'
export type MatchFocus = {
  date: string
  team: Team
  slotColumn: number
  requestId: number
}

/**
 * Calendrier détaillé des matchs : chargé seulement quand il arrive à l'écran
 * (ou quand on choisit un match), et match à mettre en avant pour chaque équipe.
 * L'état vit au-dessus de l'onglet pour survivre aux changements d'onglet.
 */
export function useMatchCalendarFocus(visible: boolean) {
  const [matchFocuses, setMatchFocuses] = useState<Partial<Record<Team, MatchFocus>>>({})
  const [activeMatchTeam, setActiveMatchTeam] = useState<Team | null>(null)
  const [loaded, setLoaded] = useState(false)
  const calendarRef = useRef<HTMLDivElement | null>(null)
  const focusSequence = useRef(0)

  useEffect(() => {
    if (!visible || loaded) return
    const target = calendarRef.current
    if (!target) return
    if (typeof IntersectionObserver === 'undefined') {
      setLoaded(true)
      return
    }

    const observer = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return
      setLoaded(true)
      observer.disconnect()
    })
    observer.observe(target)
    return () => observer.disconnect()
  }, [visible, loaded])

  const selectMatch = (entry: Pick<MatchSheetEntry, 'date' | 'team' | 'slotColumn'>) => {
    const focus = {
      date: entry.date,
      team: entry.team,
      slotColumn: entry.slotColumn,
      requestId: ++focusSequence.current,
    }
    setMatchFocuses((current) => ({ ...current, [entry.team]: focus }))
    setActiveMatchTeam(entry.team)
    setLoaded(true)
  }

  return {
    calendarRef,
    loaded,
    focusMatch: activeMatchTeam ? matchFocuses[activeMatchTeam] ?? null : null,
    selectMatch,
  }
}

export type MatchCalendarFocus = ReturnType<typeof useMatchCalendarFocus>
