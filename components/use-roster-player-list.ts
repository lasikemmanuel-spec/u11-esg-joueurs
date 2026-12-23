'use client'

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { countMissingLicenses, groupPlayersByPosition, setPlayerExpanded, type EducatorPlayer } from '@/lib/educator-roster'

/**
 * Liste des joueurs de l'annuaire : regroupement par poste, filtre de poste,
 * fiches dépliées et indice de défilement des filtres.
 */
export function useRosterPlayerList(players: EducatorPlayer[], query: string) {
  const [expandedPlayers, setExpandedPlayers] = useState<Set<number>>(() => new Set())
  const [selectedPosition, setSelectedPosition] = useState<string | null>(null)
  const positionFiltersRef = useRef<HTMLElement | null>(null)
  const [hasMorePositions, setHasMorePositions] = useState(false)
  const shouldScrollToTopAfterCollapse = useRef(false)

  const groups = useMemo(() => groupPlayersByPosition(players, query), [players, query])

  useEffect(() => {
    const nav = positionFiltersRef.current
    if (!nav) return

    const updateScrollCue = () => {
      setHasMorePositions(nav.scrollLeft + nav.clientWidth < nav.scrollWidth - 1)
    }

    updateScrollCue()
    nav.addEventListener('scroll', updateScrollCue, { passive: true })
    window.addEventListener('resize', updateScrollCue, { passive: true })

    return () => {
      nav.removeEventListener('scroll', updateScrollCue)
      window.removeEventListener('resize', updateScrollCue)
    }
  }, [groups])

  useLayoutEffect(() => {
    if (!shouldScrollToTopAfterCollapse.current) return
    shouldScrollToTopAfterCollapse.current = false
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [expandedPlayers])

  const matchingPlayers = groups.flatMap(([, list]) => list)
  const visiblePlayers = selectedPosition
    ? groups.find(([position]) => position === selectedPosition)?.[1] ?? []
    : matchingPlayers

  const collapseAll = () => {
    shouldScrollToTopAfterCollapse.current = true
    setExpandedPlayers(new Set())
  }

  return {
    groups,
    matchingPlayers,
    visiblePlayers,
    missingLicenseCount: countMissingLicenses(players),
    selectedPosition,
    selectPosition: setSelectedPosition,
    positionFiltersRef,
    hasMorePositions,
    isExpanded: (number: number) => expandedPlayers.has(number),
    allVisibleExpanded: visiblePlayers.length > 0 && visiblePlayers.every((player) => expandedPlayers.has(player.number)),
    hasExpandedVisible: visiblePlayers.some((player) => expandedPlayers.has(player.number)),
    expandAllVisible: () => setExpandedPlayers(new Set(visiblePlayers.map((player) => player.number))),
    collapseAll,
    setExpanded: (number: number, open: boolean) => {
      setExpandedPlayers((current) => setPlayerExpanded(current, number, open))
    },
  }
}

export type RosterPlayerList = ReturnType<typeof useRosterPlayerList>
